package dev.bislamalearn.session.domain;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static dev.bislamalearn.session.domain.SessionModels.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SessionRulesTest {
    private static final Instant NOW = Instant.parse("2026-12-02T06:30:00Z");

    @Test
    void perfectLessonAwardsFifteenAndRequiresAtLeastEightyPercentOfOriginals() {
        assertThatThrownBy(() -> SessionRules.summarize(state(9, false), NOW))
                .isInstanceOfSatisfying(SessionFault.class, problem -> assertThat(problem.code()).isEqualTo("NOT_ENOUGH_ANSWERS"));

        var result = SessionRules.summarize(state(10, false), NOW);
        assertThat(result.xpPreview()).isEqualTo(15);
        assertThat(result.perfect()).isTrue();
        assertThat(result.accuracy()).isEqualTo(1);
    }

    @Test
    void takesOriginalMistakesIntoAccountEvenWhenRetryIsCorrect() {
        var result = SessionRules.summarize(state(12, true), NOW);
        assertThat(result.xpPreview()).isEqualTo(10);
        assertThat(result.perfect()).isFalse();
        assertThat(result.totalAnswered()).isEqualTo(12);
    }

    private static State state(int count, boolean wrong) {
        var bundle = SampleBundle.read();
        var plans = new ExerciseFactory(12, 15, 0.3, new Random(4))
                .build(bundle, LearningContent.Selection.EMPTY, "lesson", false, false);
        var answers = new LinkedHashMap<String, AnswerResult>();
        plans.stream().limit(count).forEach(plan -> {
            String verdict = wrong && answers.isEmpty() ? "incorrect" : "correct";
            String id = plan.exercise().exerciseId();
            answers.put(id, new AnswerResult(id, verdict, Objects.equals(verdict, "correct") ? 3 : 1, null,
                    null, null, null, null, new Progress(answers.size() + 1, plans.size())));
        });
        return new State(UUID.randomUUID(), UUID.randomUUID(), bundle.course().id(), bundle.lessonId(), "lesson",
                "Asia/Ho_Chi_Minh", NOW.minusSeconds(5).toString(), NOW.plusSeconds(7200).toString(),
                plans, Map.copyOf(answers), Map.of(), null);
    }
}
