import json
from collections.abc import Collection, Sequence
from datetime import UTC, datetime
from hashlib import blake2b
from typing import cast
from uuid import UUID, uuid5

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from app.core.settings import Settings
from app.domain.fsrs_adapter import CardData, Fsrs
from app.domain.memory import CardRecord, Key, Prediction, ReviewEvent, Skill, predictions

DURABLE = "learner-model--answer-graded"


def _record(row: RowMapping) -> CardRecord:
    return CardRecord(
        Key(row["concept_id"], cast(Skill, row["skill"])),
        row["due"],
        row["last_review"],
        row["stability"],
        row["reps"],
        row["lapses"],
        row.get("fsrs_card"),
    )


class MemoryStore:
    def __init__(self, engine: AsyncEngine, settings: Settings) -> None:
        self.engine = engine
        self.settings = settings
        self.default_model = Fsrs(settings.fsrs_desired_retention, settings.fsrs_enable_fuzz)

    async def model(self, db: AsyncConnection, user_id: UUID) -> Fsrs:
        row = (
            (
                await db.execute(
                    text("""
            SELECT parameters, desired_retention FROM user_params WHERE user_id = :user_id
        """),
                    {"user_id": user_id},
                )
            )
            .mappings()
            .one_or_none()
        )
        if row is None:
            return self.default_model
        return Fsrs(
            float(row["desired_retention"]), self.settings.fsrs_enable_fuzz, row["parameters"]
        )

    @staticmethod
    async def cards_by_keys(
        db: AsyncConnection, user_id: UUID, keys: Collection[Key], *, lock: bool = False
    ) -> dict[Key, CardRecord]:
        if not keys:
            return {}
        lock_clause = " FOR UPDATE OF c" if lock else ""
        rows = await db.execute(
            text(
                """
            SELECT c.concept_id, c.skill, c.due, c.last_review, c.stability, c.reps, c.lapses, c.fsrs_card
            FROM unnest(CAST(:ids AS uuid[]), CAST(:skills AS text[])) AS keys(concept_id, skill)
            JOIN card AS c USING (concept_id, skill)
            WHERE c.user_id = :user_id
        """
                + lock_clause
            ),
            {
                "user_id": user_id,
                "ids": [key.concept_id for key in keys],
                "skills": [key.skill for key in keys],
            },
        )
        return {card.key: card for card in map(_record, rows.mappings())}

    @staticmethod
    async def course_cards(
        db: AsyncConnection,
        user_id: UUID,
        course_id: UUID,
        *,
        due: datetime | None = None,
        excluded: Sequence[UUID] = (),
        limit: int | None = None,
        page: tuple[datetime, UUID] | None = None,
    ) -> list[CardRecord]:
        params = {"user_id": user_id, "course_id": course_id}
        if page is not None or (limit is not None and due is None):
            anchor = (
                "HAVING max(last_review) < :last_review OR (max(last_review) = :last_review AND concept_id > :last_id)"
                if page is not None
                else ""
            )
            rows = await db.execute(
                text(f"""
                WITH chosen AS (
                    SELECT concept_id, max(last_review) AS last_seen FROM card
                    WHERE user_id = :user_id AND course_id = :course_id AND last_review IS NOT NULL
                    GROUP BY concept_id {anchor}
                    ORDER BY last_seen DESC, concept_id LIMIT :limit
                )
                SELECT c.concept_id, c.skill, c.due, c.last_review, c.stability, c.reps, c.lapses
                FROM chosen JOIN card AS c USING (concept_id)
                WHERE c.user_id = :user_id AND c.course_id = :course_id AND c.last_review IS NOT NULL
                ORDER BY chosen.last_seen DESC, c.concept_id, c.skill
            """),
                {
                    **params,
                    "limit": limit,
                    **({"last_review": page[0], "last_id": page[1]} if page else {}),
                },
            )
        else:
            filter_due = "AND due <= :due" if due is not None else ""
            filter_excluded = "AND concept_id <> ALL(CAST(:excluded AS uuid[]))" if excluded else ""
            order_limit = (
                "ORDER BY due, concept_id, skill LIMIT :limit"
                if limit is not None
                else "ORDER BY concept_id, skill"
            )
            bindings: dict[str, object] = dict(params)
            if due is not None:
                bindings["due"] = due
            if excluded:
                bindings["excluded"] = list(excluded)
            if limit is not None:
                bindings["limit"] = limit
            rows = await db.execute(
                text(f"""
                SELECT concept_id, skill, due, last_review, stability, reps, lapses FROM card
                WHERE user_id = :user_id AND course_id = :course_id AND last_review IS NOT NULL
                    {filter_due} {filter_excluded}
                {order_limit}
            """),
                bindings,
            )
        return list(map(_record, rows.mappings()))

    async def predict(self, user_id: UUID, items: list[Key], now: datetime) -> list[Prediction]:
        if not items:
            return []
        async with self.engine.connect() as db:
            cards = await self.cards_by_keys(db, user_id, list(dict.fromkeys(items)))
            model = await self.model(db, user_id)
        return predictions(items, cards, model, now)

    async def apply(self, event: ReviewEvent) -> None:
        keys = {item.key for item in event.items}
        ids = {key: uuid5(event.id, f"{key.concept_id}{key.skill}") for key in keys}
        answered = event.answered_at.astimezone(UTC)
        async with self.engine.begin() as db:
            marker = await db.scalar(
                text("""
                INSERT INTO processed_events (event_id, consumer) VALUES (:id, :consumer)
                ON CONFLICT DO NOTHING RETURNING event_id
            """),
                {"id": event.id, "consumer": DURABLE},
            )
            if marker is None:
                return

            # On a first review there is no card row yet, so lock the learner instead.
            await db.execute(
                text("SELECT pg_advisory_xact_lock(hashtextextended(CAST(:user_id AS text), 0))"),
                {
                    "user_id": str(event.user_id),
                },
            )
            seen = await db.scalar(
                text("SELECT true FROM review_log WHERE id = ANY(CAST(:ids AS uuid[])) LIMIT 1"),
                {
                    "ids": list(ids.values()),
                },
            )
            if seen:
                return
            cards = await self.cards_by_keys(db, event.user_id, keys, lock=True)
            model = await self.model(db, event.user_id)
            for item in event.items:
                previous = cards.get(item.key)
                before = previous.data if previous else None
                applied = previous is None or answered > previous.last_review
                after: CardData | None = None
                scope = {
                    "user_id": event.user_id,
                    "course_id": event.course_id,
                    "concept_id": item.concept_id,
                    "skill": item.skill,
                }
                if applied:
                    card_id = int.from_bytes(
                        blake2b(
                            f"{event.user_id}:{item.concept_id}:{item.skill}".encode(),
                            digest_size=8,
                        ).digest()
                    )
                    update = model.review(card_id, before, item.grade, answered)
                    after = update.data
                    await db.execute(
                        text("""
                        INSERT INTO card (user_id, concept_id, skill, course_id, state, due, stability,
                                          difficulty, reps, lapses, last_review, fsrs_card, updated_at)
                        VALUES (:user_id, :concept_id, :skill, :course_id, :state, :due, :stability,
                                :difficulty, 1, 0, :last_review, CAST(:fsrs_card AS jsonb), now())
                        ON CONFLICT (user_id, concept_id, skill) DO UPDATE SET
                            course_id = EXCLUDED.course_id, state = EXCLUDED.state, due = EXCLUDED.due,
                            stability = EXCLUDED.stability, difficulty = EXCLUDED.difficulty,
                            reps = card.reps + 1, lapses = card.lapses + :lapse,
                            last_review = EXCLUDED.last_review, fsrs_card = EXCLUDED.fsrs_card,
                            updated_at = EXCLUDED.updated_at
                    """),
                        {
                            **scope,
                            "state": update.state,
                            "due": update.due,
                            "stability": update.stability,
                            "difficulty": update.difficulty,
                            "last_review": update.last_review,
                            "fsrs_card": json.dumps(after),
                            "lapse": int(update.lapse),
                        },
                    )
                await db.execute(
                    text("""
                    INSERT INTO review_log (id, user_id, concept_id, skill, course_id, grade, verdict,
                                            exercise_type, response_ms, hints_used, requeued, reviewed_at,
                                            applied, card_before, card_after)
                    VALUES (:id, :user_id, :concept_id, :skill, :course_id, :grade, :verdict,
                            :exercise_type, :response_ms, :hints_used, :requeued, :reviewed_at,
                            :applied, CAST(:before AS jsonb), CAST(:after AS jsonb))
                """),
                    {
                        **scope,
                        "id": ids[item.key],
                        "grade": item.grade,
                        "verdict": event.verdict,
                        "exercise_type": event.exercise_type,
                        "response_ms": event.response_ms,
                        "hints_used": event.hints_used,
                        "requeued": event.requeued,
                        "reviewed_at": answered,
                        "applied": applied,
                        "before": json.dumps(before) if before is not None else None,
                        "after": json.dumps(after) if after is not None else None,
                    },
                )

    async def prune_events(self) -> None:
        async with self.engine.begin() as db:
            await db.execute(
                text("DELETE FROM processed_events WHERE processed_at < now() - interval '14 days'")
            )
