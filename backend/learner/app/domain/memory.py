from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from heapq import nsmallest
from typing import Literal, NamedTuple, Protocol
from uuid import UUID

from pydantic import BaseModel, Field
from pydantic.aliases import AliasPath

from app.domain.fsrs_adapter import CardData, Fsrs

type Skill = Literal["recognize", "produce", "listen"]
type SessionKind = Literal["lesson", "review", "practice"]
type WordSort = Literal["weakest", "recent"]
Skills: tuple[Skill, ...] = ("recognize", "produce", "listen")


class Key(NamedTuple):
    concept_id: UUID
    skill: Skill


class Item(BaseModel):
    concept_id: UUID
    skill: Skill

    @property
    def key(self) -> Key:
        return Key(self.concept_id, self.skill)


class GradedItem(Item):
    grade: Literal[1, 2, 3, 4]


class ReviewEvent(BaseModel):
    id: UUID
    user_id: UUID = Field(validation_alias=AliasPath("data", "user_id"))
    course_id: UUID = Field(validation_alias=AliasPath("data", "course_id"))
    answered_at: datetime = Field(validation_alias=AliasPath("data", "answered_at"))
    verdict: str = Field(validation_alias=AliasPath("data", "verdict"))
    exercise_type: str = Field(validation_alias=AliasPath("data", "exercise_type"))
    response_ms: int = Field(validation_alias=AliasPath("data", "response_ms"))
    hints_used: int = Field(validation_alias=AliasPath("data", "hints_used"))
    requeued: bool = Field(validation_alias=AliasPath("data", "requeued"))
    items: list[GradedItem] = Field(validation_alias=AliasPath("data", "items"))


@dataclass(frozen=True, slots=True)
class CardRecord:
    key: Key
    due: datetime
    last_review: datetime
    stability: float
    reps: int
    lapses: int
    data: CardData | None = None


class Prediction(Item):
    p_correct: float
    model: Literal["prior", "fsrs_r", "learned"]


class ReviewItem(Item):
    due: datetime
    retrievability: float
    p_correct: float


class SkillStrength(BaseModel):
    skill: Skill
    retrievability: float
    stability_days: float
    due: datetime
    reps: int
    lapses: int


class WordStrength(BaseModel):
    concept_id: UUID
    skills: list[SkillStrength]
    last_review: datetime

    @property
    def weakest(self) -> float:
        return min(skill.retrievability for skill in self.skills)


class Predictor(Protocol):
    async def predict(self, user_id: UUID, items: list[Key], now: datetime) -> list[Prediction]: ...


def predictions(
    items: Sequence[Key], cards: dict[Key, CardRecord], model: Fsrs, now: datetime
) -> list[Prediction]:
    result = []
    for key in items:
        card = cards.get(key)
        if card is None or card.data is None:
            result.append(
                Prediction(concept_id=key.concept_id, skill=key.skill, p_correct=0.5, model="prior")
            )
        else:
            result.append(
                Prediction(
                    concept_id=key.concept_id,
                    skill=key.skill,
                    p_correct=model.score(card.data, now),
                    model="fsrs_r",
                )
            )
    return result


def select_reviews(
    cards: Sequence[CardRecord], model: Fsrs, now: datetime, limit: int
) -> list[ReviewItem]:
    if not cards or limit <= 0:
        return []
    scores = model.scores([(card.stability, card.last_review) for card in cards], now)
    weakest: dict[UUID, tuple[float, CardRecord]] = {}
    for card, score in zip(cards, scores, strict=True):
        key = card.key
        previous = weakest.get(key.concept_id)
        if previous is None or (score, key.skill) < (previous[0], previous[1].key.skill):
            weakest[key.concept_id] = score, card
    return [
        ReviewItem(
            concept_id=card.key.concept_id,
            skill=card.key.skill,
            due=card.due,
            retrievability=score,
            p_correct=score,
        )
        for score, card in nsmallest(
            limit, weakest.values(), key=lambda pair: (pair[0], pair[1].key.concept_id)
        )
    ]


def word_strengths(
    cards: Sequence[CardRecord],
    model: Fsrs,
    now: datetime,
    *,
    weakest_limit: int | None = None,
    after: tuple[float, UUID] | None = None,
) -> list[WordStrength]:
    scores = model.scores([(card.stability, card.last_review) for card in cards], now)
    # To find the weakest words, score every concept and build responses only
    # for this page. SQL already limits the list of recent words.
    page: dict[UUID, None] | None = None
    if weakest_limit is not None:
        minima: dict[UUID, float] = {}
        for card, score in zip(cards, scores, strict=True):
            concept = card.key.concept_id
            previous = minima.get(concept)
            if previous is None or score < previous:
                minima[concept] = score
        ranks = ((score, concept) for concept, score in minima.items())
        page = dict.fromkeys(
            concept
            for _, concept in nsmallest(
                weakest_limit, (rank for rank in ranks if after is None or rank > after)
            )
        )

    grouped: dict[UUID, WordStrength] = {}
    for card, score in zip(cards, scores, strict=True):
        key = card.key
        if page is not None and key.concept_id not in page:
            continue
        if key.concept_id not in grouped:
            grouped[key.concept_id] = WordStrength(
                concept_id=key.concept_id, skills=[], last_review=card.last_review
            )
        word = grouped[key.concept_id]
        word.skills.append(
            SkillStrength(
                skill=key.skill,
                retrievability=score,
                stability_days=card.stability,
                due=card.due,
                reps=card.reps,
                lapses=card.lapses,
            )
        )
        word.last_review = max(word.last_review, card.last_review)
    if page is not None:
        return [grouped[concept] for concept in page]
    return list(grouped.values())
