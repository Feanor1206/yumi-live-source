package dev.bislamalearn.session.domain;

import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Stream;
import tools.jackson.databind.json.JsonMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import static org.assertj.core.api.Assertions.assertThat;

class TextGraderTest {
    @ParameterizedTest(name = "{0}")
    @MethodSource("referenceCases")
    void agreesWithReference(String id, GradeCase test, Map<String, String> variants) {
        var result = TextGrader.grade(test.answer(), test.accepted(), test.lang(), test.exercise_type(), variants);

        assertThat(result.verdict()).isEqualTo(test.expected().verdict());
        assertThat(result.code()).isEqualTo(test.expected().code());
        assertThat(result.grade()).isEqualTo(test.expected().grade());
    }

    @Test
    void usesUnicodeCodePointsAndPythonWhitespace() {
        assertThat(TextGrader.normalize("  A\u00a0\u0085  B\u2028C ", "bi", Map.of())).isEqualTo("a b c");
        assertThat(TextGrader.withinEditBudget("A😀B", "A😉B", 1)).isTrue();
        assertThat(TextGrader.withinEditBudget("😀", "", 1)).isTrue();
        assertThat(TextGrader.withinEditBudget("😀", "", 0)).isFalse();
    }

    @Test
    void boundedDistanceAgreesWithTheFullMatrixForSubstitutionsInsertionsAndDeletions() {
        var random = new Random(386657);
        var alphabet = new int[]{'a', 'b', 'c', 0x1F600};
        for (int iteration = 0; iteration < 5000; iteration++) {
            int[] left = random.ints(random.nextInt(14), 0, alphabet.length).map(i -> alphabet[i]).toArray();
            int[] right = random.ints(random.nextInt(14), 0, alphabet.length).map(i -> alphabet[i]).toArray();
            String a = new String(left, 0, left.length), b = new String(right, 0, right.length);
            int[][] full = new int[left.length + 1][right.length + 1];
            for (int i = 0; i <= left.length; i++) {
                full[i][0] = i;
            }
            for (int j = 0; j <= right.length; j++) {
                full[0][j] = j;
            }
            for (int i = 1; i <= left.length; i++) {
                for (int j = 1; j <= right.length; j++) {
                    full[i][j] = Math.min(Math.min(full[i - 1][j], full[i][j - 1]) + 1,
                            full[i - 1][j - 1] + (left[i - 1] == right[j - 1] ? 0 : 1));
                }
            }
            for (int budget = 0; budget <= 2; budget++) {
                assertThat(TextGrader.withinEditBudget(a, b, budget))
                        .as("%s versus %s with budget %s", a, b, budget)
                        .isEqualTo(full[left.length][right.length] <= budget);
            }
        }
    }

    private static Stream<Arguments> referenceCases() {
        var path = Path.of("..", "..", "contracts", "fixtures", "grading-cases.json");
        var fixture = new JsonMapper().readerFor(Fixture.class).without(
                tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .<Fixture>readValue(path.toFile());
        var variants = new HashMap<String, String>();
        fixture.orthography_variants().forEach(variant -> variants.put(variant.variant(), variant.canonical()));
        return fixture.cases().stream().map(test -> Arguments.of(test.id(), test, variants));
    }

    record Fixture(List<Variant> orthography_variants, List<GradeCase> cases) {}
    record Variant(String variant, String canonical) {}
    record Expected(String verdict, String code, int grade) {}
    record GradeCase(String id, String lang, String exercise_type, String answer, List<String> accepted, Expected expected) {}
}
