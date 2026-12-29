import asyncio
from base64 import urlsafe_b64decode, urlsafe_b64encode
from binascii import Error as EncodingError
from datetime import UTC, datetime, time, timedelta
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, FastAPI, Query, Request
from pydantic import AwareDatetime, BaseModel, Field, ValidationError
from sqlalchemy import text

from app.core.http import Learner, Problem, internal, learner
from app.domain.memory import (
    Item,
    Key,
    Prediction,
    ReviewItem,
    SessionKind,
    Skills,
    WordSort,
    WordStrength,
    predictions,
    select_reviews,
    word_strengths,
)
from app.infra.store import MemoryStore


class SelectRequest(BaseModel):
    user_id: UUID
    course_id: UUID
    kind: SessionKind
    new_concept_ids: list[UUID] = Field(default_factory=list, max_length=50)
    max_reviews: Annotated[int, Field(ge=0, le=50, strict=True)] = 5
    include_predictions: bool = Field(True, strict=True)
    now: AwareDatetime = Field(default_factory=lambda: datetime.now(UTC))

    @property
    def review_limit(self) -> int:
        if self.kind == "review" and "max_reviews" not in self.model_fields_set:
            return 15
        return self.max_reviews


class SelectResponse(BaseModel):
    reviews: list[ReviewItem]
    predictions: list[Prediction]


class PredictRequest(BaseModel):
    user_id: UUID
    items: list[Item] = Field(max_length=200)
    now: AwareDatetime = Field(default_factory=lambda: datetime.now(UTC))


class PredictResponse(BaseModel):
    items: list[Prediction]


class Stats(BaseModel):
    due_now: int
    due_today: int
    learned: int
    mature: int
    reviews_7d: int
    retention_7d: float | None


class WordPage(BaseModel):
    items: list[WordStrength]
    next_cursor: str | None


class Cursor(BaseModel):
    course: UUID
    sort: WordSort
    seen_at: AwareDatetime
    last_id: UUID
    last_review: AwareDatetime
    score: float = Field(ge=0, le=1)


def _cursor(value: str | None, course: UUID, sort: WordSort) -> Cursor | None:
    if value is None:
        return None
    try:
        if not value or len(value) > 512:
            raise ValueError
        cursor = Cursor.model_validate_json(urlsafe_b64decode(value))
        if cursor.course != course or cursor.sort != sort:
            raise ValueError
        return cursor
    except (ValueError, ValidationError, EncodingError) as exc:
        # CR-005 is still open. Until then, all invalid cursors return 422.
        raise Problem(422, "VALIDATION_FAILED", "Invalid cursor") from exc


def _store(request: Request) -> MemoryStore:
    store: MemoryStore = request.app.state.store
    return store


Store = Annotated[MemoryStore, Depends(_store)]
CurrentLearner = Annotated[Learner, Depends(learner)]


def _now(value: datetime | None = None) -> datetime:
    return value.astimezone(UTC) if value is not None else datetime.now(UTC)


async def predict(body: PredictRequest, store: Store) -> PredictResponse:
    return PredictResponse(
        items=await store.predict(body.user_id, [item.key for item in body.items], _now(body.now))
    )


async def select(body: SelectRequest, store: Store) -> SelectResponse:
    now = _now(body.now)
    new_concepts = list(dict.fromkeys(body.new_concept_ids)) if body.kind == "lesson" else []
    items = (
        [Key(concept, skill) for concept in new_concepts for skill in Skills]
        if body.include_predictions
        else []
    )
    limit = body.review_limit
    if not limit and not items:
        return SelectResponse(reviews=[], predictions=[])
    async with store.engine.connect() as db:
        model = await store.model(db, body.user_id)
        cards = await store.cards_by_keys(db, body.user_id, items)
        if limit == 0:
            candidates = []
        elif body.kind == "practice":
            candidates = await store.course_cards(db, body.user_id, body.course_id)
        else:
            candidates = await store.course_cards(
                db,
                body.user_id,
                body.course_id,
                due=now,
                excluded=new_concepts,
                limit=limit * len(Skills),
            )
    reviews = await asyncio.to_thread(select_reviews, candidates, model, now, limit)
    return SelectResponse(reviews=reviews, predictions=predictions(items, cards, model, now))


async def stats(course_id: UUID, current: CurrentLearner, store: Store) -> Stats:
    now = _now()
    try:
        zone = ZoneInfo(current.timezone or store.settings.default_timezone)
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo(store.settings.default_timezone)
    tomorrow = datetime.combine(now.astimezone(zone).date() + timedelta(days=1), time.min, zone)
    params = {
        "user_id": current.id,
        "course_id": course_id,
        "now": now,
        "tomorrow": tomorrow.astimezone(UTC),
        "window": now - timedelta(days=7),
    }
    async with store.engine.connect() as db:
        row = (
            (
                await db.execute(
                    text("""
            SELECT count(DISTINCT concept_id) FILTER (WHERE due <= :now) AS due_now,
                   count(DISTINCT concept_id) FILTER (WHERE due < :tomorrow) AS due_today,
                   count(DISTINCT concept_id) AS learned,
                   count(DISTINCT concept_id) FILTER (WHERE skill = 'produce' AND stability >= 21) AS mature,
                   (SELECT count(*) FROM review_log WHERE user_id = :user_id AND course_id = :course_id
                    AND reviewed_at BETWEEN :window AND :now) AS reviews_7d,
                   (SELECT avg((grade >= 2)::int) FROM review_log WHERE user_id = :user_id AND course_id = :course_id
                    AND reviewed_at BETWEEN :window AND :now) AS retained
            FROM card WHERE user_id = :user_id AND course_id = :course_id AND last_review IS NOT NULL
        """),
                    params,
                )
            )
            .mappings()
            .one()
        )
    return Stats(
        due_now=row["due_now"],
        due_today=row["due_today"],
        learned=row["learned"],
        mature=row["mature"],
        reviews_7d=row["reviews_7d"],
        retention_7d=float(row["retained"]) if row["reviews_7d"] >= 20 else None,
    )


async def words(
    course_id: UUID,
    current: CurrentLearner,
    store: Store,
    sort: WordSort = "weakest",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    cursor: str | None = None,
) -> WordPage:
    anchor = _cursor(cursor, course_id, sort)
    now = anchor.seen_at if anchor else _now()
    async with store.engine.connect() as db:
        model = await store.model(db, current.id)
        if sort == "recent":
            page = (anchor.last_review, anchor.last_id) if anchor else None
            cards = await store.course_cards(db, current.id, course_id, limit=limit + 1, page=page)
        else:
            cards = await store.course_cards(db, current.id, course_id)
    items = await asyncio.to_thread(
        word_strengths,
        cards,
        model,
        now,
        weakest_limit=limit + 1 if sort == "weakest" else None,
        after=(anchor.score, anchor.last_id) if anchor and sort == "weakest" else None,
    )
    next_cursor = None
    if len(items) > limit:
        last = items[limit - 1]
        next_cursor = urlsafe_b64encode(
            Cursor(
                course=course_id,
                sort=sort,
                seen_at=now,
                last_id=last.concept_id,
                last_review=last.last_review,
                score=last.weakest,
            )
            .model_dump_json()
            .encode()
        ).decode("ascii")
    return WordPage(items=items[:limit], next_cursor=next_cursor)


def register_routes(app: FastAPI) -> None:
    # The Prometheus instrumentator matches concrete FastAPI routes by path.
    app.add_api_route("/v1/me/stats", stats, methods=["GET"], operation_id="getMyStats")
    app.add_api_route("/v1/me/words", words, methods=["GET"], operation_id="listMyWords")
    app.add_api_route(
        "/internal/v1/predict",
        predict,
        methods=["POST"],
        dependencies=[Depends(internal)],
        operation_id="internalPredict",
    )
    app.add_api_route(
        "/internal/v1/select",
        select,
        methods=["POST"],
        dependencies=[Depends(internal)],
        operation_id="internalSelect",
    )
