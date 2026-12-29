package dev.bislamalearn.progress.app;

import dev.bislamalearn.progress.domain.ProgressRules;
import dev.bislamalearn.progress.domain.ProgressRules.Streak;
import dev.bislamalearn.progress.domain.ProgressViews.Completion;
import dev.bislamalearn.progress.domain.ProgressViews.HistoryDay;
import dev.bislamalearn.progress.domain.ProgressViews.Items;
import dev.bislamalearn.progress.domain.ProgressViews.Summary;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProgressQueries {
    private final JdbcClient db;
    private final Clock clock;

    public ProgressQueries(JdbcClient db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Summary summary(UUID userId) {
        Profile profile = profile(userId);
        LocalDate today = LocalDate.now(clock.withZone(profile.zone()));
        return db.sql("""
                SELECT coalesce(sum(xp) FILTER (WHERE day = :today), 0) AS xp_today,
                    coalesce(sum(xp), 0) AS xp_week,
                    coalesce(sum(xp_learning) FILTER (WHERE day = :today), 0) > 0 AS learned_today
                FROM daily_xp WHERE user_id = :id AND day BETWEEN :start AND :today
                """).param("id", userId).param("today", today).param("start", today.minusDays(6))
                .query((row, index) -> new Summary(profile.total(), row.getInt("xp_today"), row.getInt("xp_week"),
                        profile.goal(), row.getInt("xp_today") >= profile.goal(), profile.streak().currentOn(today),
                        profile.streak().longest(), row.getBoolean("learned_today"), today, profile.zone().getId())).single();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Items<HistoryDay> history(UUID userId, int days) {
        Profile profile = profile(userId);
        LocalDate today = LocalDate.now(clock.withZone(profile.zone()));
        LocalDate start = today.minusDays(days - 1L);
        var observed = new LinkedHashMap<LocalDate, Integer>();
        db.sql("SELECT day, xp FROM daily_xp WHERE user_id = :id AND day BETWEEN :start AND :end")
                .param("id", userId).param("start", start).param("end", today)
                .query(row -> { observed.put(row.getObject("day", LocalDate.class), row.getInt("xp")); });
        return new Items<>(start.datesUntil(today.plusDays(1)).map(day -> {
            int xp = observed.getOrDefault(day, 0);
            return new HistoryDay(day, xp, xp >= profile.goal());
        }).toList());
    }

    public Items<Completion> completions(UUID userId, UUID courseId) {
        return new Items<>(db.sql("""
                SELECT lesson_id, times_completed, best_accuracy, last_completed_at
                FROM lesson_completion WHERE user_id = :id AND course_id = :course
                ORDER BY last_completed_at DESC, lesson_id
                """).param("id", userId).param("course", courseId)
                .query((row, index) -> new Completion(row.getObject("lesson_id", UUID.class), row.getInt("times_completed"),
                        row.getDouble("best_accuracy"), row.getObject("last_completed_at", OffsetDateTime.class).toInstant())).list());
    }

    private Profile profile(UUID userId) {
        return db.sql("SELECT timezone, daily_goal_xp, xp_total, streak_current, streak_longest, streak_last_day FROM learner WHERE user_id = :id")
                .param("id", userId).query((row, index) -> new Profile(
                        ProgressRules.zone(row.getString("timezone"), ProgressRules.DEFAULT_ZONE), row.getInt("daily_goal_xp"),
                        row.getInt("xp_total"), new Streak(row.getInt("streak_current"), row.getInt("streak_longest"),
                                row.getObject("streak_last_day", LocalDate.class))))
                .optional().orElse(new Profile(ProgressRules.DEFAULT_ZONE, ProgressRules.DEFAULT_GOAL, 0, Streak.empty()));
    }

    private record Profile(ZoneId zone, int goal, int total, Streak streak) {}
}
