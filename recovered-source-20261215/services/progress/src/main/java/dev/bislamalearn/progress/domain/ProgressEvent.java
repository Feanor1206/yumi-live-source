package dev.bislamalearn.progress.domain;

import java.time.Instant;
import java.util.UUID;

public sealed interface ProgressEvent permits ProgressEvent.Profile, ProgressEvent.Session, ProgressEvent.Contribution, ProgressEvent.Vote {
    UUID id();
    UUID userId();

    record Profile(UUID id, UUID userId, String name, String timezone, int dailyGoalXp, Instant at) implements ProgressEvent {}

    record Session(UUID id, UUID userId, UUID sessionId, UUID courseId, UUID lessonId, String kind, int correct,
                   boolean perfect, double accuracy, String timezone, Instant at) implements ProgressEvent {}

    record Contribution(UUID id, UUID userId, UUID contributionId, String type, boolean accepted, Instant at) implements ProgressEvent {}

    record Vote(UUID id, UUID userId, UUID voteId, Instant at) implements ProgressEvent {}
}
