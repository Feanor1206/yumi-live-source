package dev.bislamalearn.progress.domain;

import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;

public final class ProgressRules {
    public static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final int DEFAULT_GOAL = 20;

    private ProgressRules() {}

    public static int sessionXp(String kind, boolean perfect, int correct) {
        return switch (kind) {
            case "lesson" -> perfect ? 15 : 10;
            case "review", "practice" -> Math.min(10, 5 + correct / 3);
            default -> throw new IllegalArgumentException("Unknown session kind");
        };
    }

    public static int contributionXp(String type) {
        return switch (type) {
            case "translate" -> 3;
            case "record" -> 5;
            default -> throw new IllegalArgumentException("Unknown contribution type");
        };
    }

    public static int capContribution(int amount, int contributedToday) {
        return Math.min(amount, Math.max(0, 50 - contributedToday));
    }

    public static ZoneId zone(String value, ZoneId fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        try {
            return ZoneId.of(value);
        } catch (DateTimeException invalid) {
            return fallback;
        }
    }

    public static LocalDate localDay(Instant at, String eventZone, String profileZone) {
        return LocalDate.ofInstant(at, zone(eventZone, zone(profileZone, DEFAULT_ZONE)));
    }

    public static LocalDate weekOf(Instant at) {
        return LocalDate.ofInstant(at, ZoneOffset.UTC).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    public static String formatWeek(LocalDate start) {
        return String.format(Locale.ROOT, "%04d-W%02d", start.get(IsoFields.WEEK_BASED_YEAR), start.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
    }

    public static LocalDate parseWeek(String label) {
        if (!label.matches("[0-9]{4}-W[0-9]{2}") || label.startsWith("0000")) {
            throw new IllegalArgumentException("Invalid ISO week");
        }
        int year = Integer.parseInt(label.substring(0, 4));
        int week = Integer.parseInt(label.substring(6));
        var start = LocalDate.of(year, 1, 4).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).plusWeeks(week - 1L);
        if (!label.equals(formatWeek(start))) {
            throw new IllegalArgumentException("Invalid ISO week");
        }
        return start;
    }

    public record Streak(int current, int longest, LocalDate lastDay) {
        public static Streak empty() {
            return new Streak(0, 0, null);
        }

        public StreakUpdate learn(LocalDate day) {
            if (lastDay == null) {
                return new StreakUpdate(new Streak(1, 1, day), "started");
            }
            if (!day.isAfter(lastDay)) {
                return new StreakUpdate(this, null);
            }
            boolean consecutive = day.equals(lastDay.plusDays(1));
            int next = consecutive ? current + 1 : 1;
            return new StreakUpdate(new Streak(next, Math.max(next, longest), day), consecutive ? "extended" : "reset");
        }

        public int currentOn(LocalDate today) {
            return lastDay == null || lastDay.isBefore(today.minusDays(1)) ? 0 : current;
        }
    }

    public record StreakUpdate(Streak streak, String change) {}
}
