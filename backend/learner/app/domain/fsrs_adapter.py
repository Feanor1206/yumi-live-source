from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import cast

import numpy as np
from fsrs import Card, Rating, Scheduler, State
from fsrs.card import CardDict

CardData = dict[str, object]


@dataclass(frozen=True, slots=True)
class ReviewedCard:
    data: CardData
    state: int
    due: datetime
    stability: float
    difficulty: float
    last_review: datetime
    lapse: bool


class Fsrs:
    def __init__(
        self, retention: float, fuzz: bool, parameters: Sequence[float] | None = None
    ) -> None:
        self._scheduler = (
            Scheduler(desired_retention=retention, enable_fuzzing=fuzz)
            if parameters is None
            else Scheduler(parameters=parameters, desired_retention=retention, enable_fuzzing=fuzz)
        )

    def review(
        self, card_id: int, data: CardData | None, grade: int, now: datetime
    ) -> ReviewedCard:
        card = self._load(data) if data is not None else Card(card_id=card_id, due=now)
        rating = Rating(grade)
        lapse = card.state == State.Review and rating == Rating.Again
        updated, _ = self._scheduler.review_card(card, rating, now.astimezone(UTC))
        assert updated.stability is not None and updated.difficulty is not None
        assert updated.last_review is not None
        return ReviewedCard(
            dict(updated.to_dict()),
            updated.state.value,
            updated.due,
            updated.stability,
            updated.difficulty,
            updated.last_review,
            lapse,
        )

    def score(self, data: CardData, now: datetime) -> float:
        return self._scheduler.get_card_retrievability(self._load(data), now.astimezone(UTC))

    def scores(
        self, strengths: Sequence[tuple[float | None, datetime | None]], now: datetime
    ) -> list[float]:
        # FSRS 6 measures elapsed time in whole days and uses this decay parameter.
        decay = -self._scheduler.parameters[20]
        factor = 0.9 ** (1 / decay) - 1
        days = np.array([max(0, (now - last).days) if last else 0 for _, last in strengths])
        stability = np.array([value or 1.0 for value, _ in strengths], dtype=float)
        valid = np.array([bool(value and last) for value, last in strengths], dtype=bool)
        scores = np.where(valid, (1 + factor * days / stability) ** decay, 0.0)
        return cast(list[float], scores.tolist())

    @staticmethod
    def _load(data: CardData) -> Card:
        return Card.from_dict(cast(CardDict, data))
