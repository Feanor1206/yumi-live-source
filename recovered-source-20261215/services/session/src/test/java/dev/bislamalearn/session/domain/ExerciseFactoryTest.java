package dev.bislamalearn.session.domain;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static dev.bislamalearn.session.domain.LearningContent.*;
import static org.assertj.core.api.Assertions.assertThat;

class ExerciseFactoryTest {
    private final ExerciseFactory factory = new ExerciseFactory(12, 15, 0.3, new Random(4));

    @Test
    void buildsAnAlternatingLessonFromTheContentFixture() {
        Bundle bundle = SampleBundle.read();
        var plans = factory.build(bundle, Selection.EMPTY, "lesson", true, false);
        assertThat(plans).hasSizeBetween(12, 15);
        for (Item item : bundle.items()) {
            if ("new".equals(item.role())) {
                assertThat(plans.stream().filter(plan -> plan.exercise().conceptIds().contains(item.conceptId())).count())
                        .isGreaterThanOrEqualTo(2);
            }
        }
        for (int index = 1; index < plans.size(); index++) {
            var previous = new HashSet<>(plans.get(index - 1).exercise().conceptIds());
            previous.retainAll(plans.get(index).exercise().conceptIds());
            assertThat(previous).isEmpty();
        }
        var choice = plans.stream().filter(plan -> "multiple_choice".equals(plan.exercise().type())).findFirst().orElseThrow();
        assertThat(choice.exercise().choices()).extracting(SessionModels.Choice::choiceId).contains(choice.answerKey().choiceId());
        assertThat(choice.exercise().exerciseId()).matches("[A-Za-z0-9]{12}");
        assertThat(new JsonMapper().writeValueAsString(choice.exercise())).doesNotContain("answerKey", "answer_key");
        assertThat(plans).noneMatch(plan -> List.of("listen_type", "speak").contains(plan.exercise().type()));
    }

    @Test
    void makesOneRetryEasierWithoutPreservingTheExerciseId() {
        var plans = factory.build(SampleBundle.read(), Selection.EMPTY, "lesson", true, false);
        var typing = plans.stream().filter(plan -> "translate_typing".equals(plan.exercise().type())).findFirst().orElseThrow();
        var retry = typing.retry();
        assertThat(retry.exercise().type()).isIn("word_bank", "multiple_choice");
        assertThat(retry.exercise().exerciseId()).isNotEqualTo(typing.exercise().exerciseId());
        assertThat(retry.exercise().requeued()).isTrue();
        assertThat(retry.retry()).isNull();
    }

    @Test
    void retriesTheMissedConceptFromAnIncorrectMatch() {
        var sample = SampleBundle.read();
        var all = Stream.concat(sample.concepts().stream(), sample.distractorPool().stream()).toList();
        var words = all.stream().filter(concept -> "word".equals(concept.kind())).limit(4).toList();
        var lessonConcepts = Stream.concat(words.stream(), all.stream().filter(concept -> !"word".equals(concept.kind())).limit(1)).toList();
        var items = IntStream.range(0, lessonConcepts.size())
                .mapToObj(index -> new Item(lessonConcepts.get(index).conceptId(), "new", index)).toList();
        var bundle = new Bundle(sample.lessonId(), sample.lessonVersion(), sample.course(), items,
                lessonConcepts, sample.distractorPool(), sample.orthographyVariants());
        var plan = factory.build(bundle, Selection.EMPTY, "lesson", false, false).stream()
                .filter(item -> "match_pairs".equals(item.exercise().type())).findFirst().orElseThrow();
        var correctPairs = plan.answerKey().pairs().subList(0, 3);
        var response = new SessionModels.Answer(null, null, null, correctPairs, null);

        var result = ExerciseGrader.grade(plan, response, 900, 0, Map.of(), null);

        assertThat(result.items()).extracting(SessionModels.GradeItem::grade).containsExactly(3, 3, 3, 1);
        assertThat(plan.retryFor(result.items()).exercise().conceptIds()).containsExactly(words.getLast().conceptId());
    }
}
