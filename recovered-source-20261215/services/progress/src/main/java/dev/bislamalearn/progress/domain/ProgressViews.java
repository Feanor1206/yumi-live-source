package dev.bislamalearn.progress.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ProgressViews {
    private ProgressViews() {}

    public record Summary(int xpTotal, int xpToday, int xpWeek, int dailyGoalXp, boolean dailyGoalMet,
                          int streakCurrent, int streakLongest, boolean streakExtendedToday, LocalDate today, String timezone) {}

    public record HistoryDay(LocalDate day, int xp, boolean goalMet) {}

    public record Completion(UUID lessonId, int timesCompleted, double bestAccuracy, Instant lastCompletedAt) {}

    public record Items<T>(List<T> items) {}

    public record Board(String week, List<Entry> items, Entry me) {}

    public record Entry(long rank, UUID userId, String displayName, int xp) {}
}
