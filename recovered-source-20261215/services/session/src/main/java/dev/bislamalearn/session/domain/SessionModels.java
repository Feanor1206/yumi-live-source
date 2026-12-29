package dev.bislamalearn.session.domain;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class SessionModels {
    private SessionModels() {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Prompt(String text, String audioUrl, String imageUrl) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Choice(String choiceId, String text, String audioUrl, String imageUrl) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PairItem(String itemId, String text, String audioUrl) {}

    public record Pair(String leftId, String rightId) {}
    public record Tile(String tileId, String text) {}
    public record Hint(String token, String gloss) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Exercise(String exerciseId, String type, String skill, List<UUID> conceptIds,
                           String promptLang, String answerLang, String instructionCode, Prompt prompt,
                           List<Choice> choices, List<PairItem> leftItems, List<PairItem> rightItems,
                           List<Tile> tiles, List<Hint> hints, boolean requeued) {}

    public record AnswerKey(List<String> accepted, String choiceId, List<Pair> pairs) {}
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record PlannedExercise(Exercise exercise, AnswerKey answerKey, PlannedExercise retry,
                                  Map<UUID, PlannedExercise> pairRetries) {
        public PlannedExercise(Exercise exercise, AnswerKey answerKey, PlannedExercise retry) {
            this(exercise, answerKey, retry, Map.of());
        }

        public PlannedExercise {
            pairRetries = pairRetries == null ? Map.of() : pairRetries;
        }

        public PlannedExercise retryFor(List<GradeItem> items) {
            if (pairRetries.isEmpty()) {
                return retry;
            }
            return items.stream().filter(item -> item.grade() == 1)
                    .map(item -> pairRetries.get(item.conceptId())).filter(java.util.Objects::nonNull)
                    .findFirst().orElse(null);
        }
    }
    public record Answer(String text, String choiceId, List<String> tileIds, List<Pair> pairs, String audioKey) {}
    public record Feedback(String code, String messageVi, String messageEn) {}
    public record Diff(String op, String text) {}
    public record Pronunciation(double score, String transcript) {}
    public record Progress(int answered, int total) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CorrectAnswer(String text, String choiceId, List<Pair> pairs) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record AnswerResult(String exerciseId, String verdict,
                               @JsonInclude(JsonInclude.Include.ALWAYS) Integer grade,
                               Feedback feedback, CorrectAnswer correctAnswer, List<Diff> diff,
                               Pronunciation pronunciation, Exercise requeuedExercise, Progress progress) {}

    public record SessionSummary(UUID sessionId, String kind, UUID courseId, UUID lessonId, int correct,
                                 int almost, int incorrect, int skipped, int totalAnswered, double accuracy,
                                 boolean perfect, int durationMs, int xpPreview, String completedAt) {}

    public record Session(UUID sessionId, String kind, UUID courseId, UUID lessonId, String status,
                          String createdAt, String expiresAt, List<Exercise> exercises, List<AnswerResult> results) {}

    public record Page(List<SessionSummary> items, String nextCursor) {}

    public record GradeItem(UUID conceptId, String skill, int grade) {}

    public record State(UUID sessionId, UUID userId, UUID courseId, UUID lessonId, String kind, String clientTz,
                        String createdAt, String expiresAt, List<PlannedExercise> queue,
                        Map<String, AnswerResult> results, Map<String, String> variants,
                        SessionSummary summary) {
        public Session publicView() {
            return new Session(sessionId, kind, courseId, lessonId, summary == null ? "active" : "completed",
                    createdAt, expiresAt, queue.stream().map(PlannedExercise::exercise).toList(),
                    queue.stream().map(item -> results.get(item.exercise().exerciseId()))
                            .filter(java.util.Objects::nonNull).toList());
        }
    }
}
