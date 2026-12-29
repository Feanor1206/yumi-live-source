package dev.bislamalearn.session.domain;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

public final class LearningContent {
    private LearningContent() {}

    public record Course(UUID id, String learnerLang, String targetLang) {}
    public record Audio(UUID audioId, String url, int durationMs) {}
    public record Expression(UUID expressionId, String lang, String text, boolean isPrimary,
                             List<String> acceptedVariants, List<String> tokens, List<Audio> audio) {
        public String firstAudioUrl() {
            return audio == null || audio.isEmpty() ? null : audio.getFirst().url();
        }

        public List<String> wordTokens() {
            return tokens == null || tokens.isEmpty() ? List.of(text.strip().split("(?U)\\s+")) : tokens;
        }
    }

    public record Concept(UUID conceptId, String kind, String pos, int level, String imageUrl,
                          List<UUID> linkedConceptIds, List<Expression> expressions) {
        public Expression primary(String lang) {
            return expressions.stream().filter(expression -> expression.isPrimary() && lang.equals(expression.lang()))
                    .findFirst().orElse(null);
        }

        public List<String> accepted(String lang) {
            return expressions.stream().filter(expression -> lang.equals(expression.lang()))
                    .flatMap(expression -> java.util.stream.Stream.concat(
                            java.util.stream.Stream.of(expression.text()), expression.acceptedVariants().stream()))
                    .distinct().toList();
        }
    }

    public record Item(UUID conceptId, String role, int position) {}
    public record Variant(String variant, String canonical) {}
    public record Bundle(UUID lessonId, Integer lessonVersion, Course course, List<Item> items,
                         List<Concept> concepts, List<Concept> distractorPool, List<Variant> orthographyVariants) {
        public Map<String, String> variants() {
            return orthographyVariants.stream()
                    .collect(Collectors.toUnmodifiableMap(Variant::variant, Variant::canonical, (first, ignored) -> first));
        }
    }

    public record Review(UUID conceptId, String skill, double pCorrect) {}
    public record Prediction(UUID conceptId, String skill, double pCorrect) {}
    public record Selection(List<Review> reviews, List<Prediction> predictions) {
        public static final Selection EMPTY = new Selection(List.of(), List.of());
    }
}
