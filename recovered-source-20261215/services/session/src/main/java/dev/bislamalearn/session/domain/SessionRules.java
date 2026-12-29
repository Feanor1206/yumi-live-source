package dev.bislamalearn.session.domain;

import java.time.Duration;
import java.time.Instant;

import static dev.bislamalearn.session.domain.SessionModels.*;

public final class SessionRules {
    private SessionRules() {}

    public static SessionSummary summarize(State state, Instant now) {
        var originals = state.queue().stream().filter(plan -> !plan.exercise().requeued()).toList();
        long answeredOriginals = originals.stream()
                .filter(exercise -> state.results().containsKey(exercise.exercise().exerciseId())).count();
        if (originals.isEmpty() || answeredOriginals * 5 < 4L * originals.size()) {
            throw new SessionFault(409, "NOT_ENOUGH_ANSWERS", "Answer at least 80% of the original exercises.");
        }
        int correct = 0;
        int almost = 0;
        int incorrect = 0;
        int skipped = 0;
        for (var answer : state.results().values()) {
            switch (answer.verdict()) {
                case "correct" -> correct++;
                case "almost" -> almost++;
                case "incorrect" -> incorrect++;
                case "skipped" -> skipped++;
                default -> throw new IllegalStateException("Unrecognized stored verdict");
            }
        }
        boolean perfect = originals.stream().map(plan -> state.results().get(plan.exercise().exerciseId()))
                .noneMatch(answer -> answer != null && "incorrect".equals(answer.verdict()));
        int checked = correct + almost + incorrect;
        double accuracy = checked == 0 ? 0 : (double) (correct + almost) / checked;
        long millis = Duration.between(Instant.parse(state.createdAt()), now).toMillis();
        int xp = "lesson".equals(state.kind()) ? (perfect ? 15 : 10) : Math.min(10, 5 + correct / 3);
        return new SessionSummary(state.sessionId(), state.kind(), state.courseId(), state.lessonId(), correct, almost,
                incorrect, skipped, checked + skipped, accuracy, perfect,
                (int) Math.clamp(millis, 0, Integer.MAX_VALUE), xp, now.toString());
    }
}
