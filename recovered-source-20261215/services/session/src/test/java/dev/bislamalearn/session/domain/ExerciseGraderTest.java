package dev.bislamalearn.session.domain;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static dev.bislamalearn.session.domain.SessionModels.*;
import static org.assertj.core.api.Assertions.assertThat;

class ExerciseGraderTest {
    @Test
    void treatsFastCorrectProductionAsEasyButDoesNotPromoteTypos() {
        var exercise = make("translate_typing", "produce");
        var plan = new PlannedExercise(exercise, new AnswerKey(List.of("tankyu"), null, null), null);

        var correct = ExerciseGrader.grade(plan, new Answer("tankyu", null, null, null, null), 1000, 0, Map.of(), null);
        var almost = ExerciseGrader.grade(plan, new Answer("tankya", null, null, null, null), 1000, 0, Map.of(), null);
        var hinted = ExerciseGrader.grade(plan, new Answer("tankyu", null, null, null, null), 1000, 1, Map.of(), null);

        assertThat(correct.grade()).isEqualTo(4);
        assertThat(almost.grade()).isEqualTo(3);
        assertThat(almost.diff()).contains(new Diff("delete", "a"), new Diff("insert", "u"));
        assertThat(hinted.grade()).isEqualTo(2);
    }

    @Test
    void speechUnavailableSkipsAndDoesNotProduceGradeItems() {
        var plan = new PlannedExercise(make("speak", "produce"), new AnswerKey(List.of("halo"), null, null), null);
        var judged = ExerciseGrader.grade(plan, new Answer(null, null, null, null, "audio"), 900, 0, Map.of(), null);

        assertThat(judged.verdict()).isEqualTo("skipped");
        assertThat(judged.grade()).isNull();
        assertThat(judged.items()).isEmpty();
        assertThat(judged.feedback().code()).isEqualTo("SPEECH_UNAVAILABLE");
    }

    private static Exercise make(String type, String skill) {
        return new Exercise("exercise", type, skill, List.of(UUID.randomUUID()), "vi", "bi",
                null, null, null, null, null, null, null, false);
    }
}
