package dev.bislamalearn.progress.app;

import dev.bislamalearn.progress.domain.ProgressEvent;
import dev.bislamalearn.progress.domain.ProgressRules;
import dev.bislamalearn.progress.domain.ProgressRules.Streak;
import dev.bislamalearn.progress.infra.ProgressEvents;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProgressProjection {
    private final JdbcClient db;
    private final ProgressEvents events;

    public ProgressProjection(JdbcClient db, ProgressEvents events) {
        this.db = db;
        this.events = events;
    }

    @Transactional
    public void apply(ProgressEvent event, String consumer) {
        if (db.sql("INSERT INTO processed_events (event_id, consumer) VALUES (:id, :consumer) ON CONFLICT DO NOTHING")
                .param("id", event.id()).param("consumer", consumer).update() == 0) {
            return;
        }
        switch (event) {
            case ProgressEvent.Profile profile -> updateProfile(profile);
            case ProgressEvent.Session session -> projectSession(session);
            case ProgressEvent.Contribution contribution -> {
                if (contribution.accepted()) {
                    projectContribution(contribution.userId(), "contribution", contribution.contributionId(),
                            ProgressRules.contributionXp(contribution.type()), contribution.at());
                }
            }
            case ProgressEvent.Vote vote -> projectContribution(vote.userId(), "vote", vote.voteId(), 1, vote.at());
        }
    }

    private void updateProfile(ProgressEvent.Profile profile) {
        db.sql("""
                INSERT INTO learner (user_id, display_name, timezone, daily_goal_xp, updated_at, profile_updated_at)
                VALUES (:id, :name, :zone, :goal, :at, :at)
                ON CONFLICT (user_id) DO UPDATE SET display_name = excluded.display_name,
                    timezone = excluded.timezone, daily_goal_xp = excluded.daily_goal_xp,
                    updated_at = greatest(learner.updated_at, excluded.updated_at),
                    profile_updated_at = excluded.profile_updated_at
                WHERE learner.profile_updated_at IS NULL OR learner.profile_updated_at < excluded.profile_updated_at
                """)
                .param("id", profile.userId()).param("name", profile.name()).param("goal", profile.dailyGoalXp())
                .param("zone", ProgressRules.zone(profile.timezone(), ProgressRules.DEFAULT_ZONE).getId())
                .param("at", profile.at().atOffset(ZoneOffset.UTC)).update();
    }

    private void projectSession(ProgressEvent.Session session) {
        var learner = lockLearner(session.userId(), session.timezone(), session.at());
        LocalDate day = ProgressRules.localDay(session.at(), session.timezone(), learner.timezone());
        int intended = ProgressRules.sessionXp(session.kind(), session.perfect(), session.correct());
        if (!award(session.userId(), day, intended, "session", session.sessionId(), session.at())) {
            return;
        }
        var change = learner.streak().learn(day);
        if (change.change() != null) {
            var streak = change.streak();
            db.sql("""
                    UPDATE learner SET streak_current = :current, streak_longest = :longest, streak_last_day = :day
                    WHERE user_id = :id
                    """).param("current", streak.current()).param("longest", streak.longest())
                    .param("day", streak.lastDay()).param("id", session.userId()).update();
            events.streakChanged(session.userId(), day, learner.streak().current(), change);
        }
        if ("lesson".equals(session.kind()) && session.lessonId() != null) {
            db.sql("""
                    INSERT INTO lesson_completion (user_id, lesson_id, course_id, times_completed, best_accuracy, last_completed_at)
                    VALUES (:id, :lesson, :course, 1, :accuracy, :completed)
                    ON CONFLICT (user_id, lesson_id) DO UPDATE SET
                        times_completed = lesson_completion.times_completed + 1,
                        best_accuracy = greatest(lesson_completion.best_accuracy, excluded.best_accuracy),
                        last_completed_at = greatest(lesson_completion.last_completed_at, excluded.last_completed_at)
                    """).param("id", session.userId()).param("lesson", session.lessonId())
                    .param("course", session.courseId()).param("accuracy", session.accuracy())
                    .param("completed", session.at().atOffset(ZoneOffset.UTC)).update();
        }
    }

    private void projectContribution(UUID userId, String source, UUID sourceId, int intended, Instant at) {
        var learner = lockLearner(userId, null, at);
        LocalDate day = ProgressRules.localDay(at, null, learner.timezone());
        int already = db.sql("SELECT xp_contribution FROM daily_xp WHERE user_id = :id AND day = :day")
                .param("id", userId).param("day", day).query(Integer.class).optional().orElse(0);
        int allowed = ProgressRules.capContribution(intended, already);
        if (allowed > 0) {
            award(userId, day, allowed, source, sourceId, at);
        }
    }

    private Learner lockLearner(UUID userId, String timezone, Instant at) {
        db.sql("""
                INSERT INTO learner (user_id, display_name, timezone, updated_at)
                VALUES (:id, 'Learner', :zone, :at) ON CONFLICT (user_id) DO NOTHING
                """).param("id", userId).param("zone", ProgressRules.zone(timezone, ProgressRules.DEFAULT_ZONE).getId())
                .param("at", at.atOffset(ZoneOffset.UTC)).update();
        return db.sql("SELECT timezone, streak_current, streak_longest, streak_last_day FROM learner WHERE user_id = :id FOR UPDATE")
                .param("id", userId).query((row, index) -> new Learner(row.getString("timezone"),
                        new Streak(row.getInt("streak_current"), row.getInt("streak_longest"),
                                row.getObject("streak_last_day", LocalDate.class)))).single();
    }

    private boolean award(UUID userId, LocalDate day, int amount, String source, UUID sourceId, Instant at) {
        var happenedAt = at.atOffset(ZoneOffset.UTC);
        if (db.sql("""
                INSERT INTO xp_ledger (id, user_id, amount, source, source_id, day, awarded_at)
                VALUES (:id, :user, :amount, :source, :sourceId, :day, :at)
                ON CONFLICT (source, source_id, user_id) DO NOTHING
                """).param("id", ProgressEvents.newId(at)).param("user", userId).param("amount", amount)
                .param("source", source).param("sourceId", sourceId).param("day", day)
                .param("at", happenedAt).update() == 0) {
            return false;
        }
        boolean learning = "session".equals(source);
        int daily = db.sql("""
                INSERT INTO daily_xp (user_id, day, xp, xp_learning, xp_contribution)
                VALUES (:id, :day, :xp, :learning, :contribution)
                ON CONFLICT (user_id, day) DO UPDATE SET xp = daily_xp.xp + excluded.xp,
                    xp_learning = daily_xp.xp_learning + excluded.xp_learning,
                    xp_contribution = daily_xp.xp_contribution + excluded.xp_contribution
                RETURNING xp
                """).param("id", userId).param("day", day).param("xp", amount).param("learning", learning ? amount : 0)
                .param("contribution", learning ? 0 : amount).query(Integer.class).single();
        int total = db.sql("""
                UPDATE learner SET xp_total = xp_total + :amount, updated_at = greatest(updated_at, :at)
                WHERE user_id = :id RETURNING xp_total
                """).param("amount", amount).param("at", happenedAt).param("id", userId).query(Integer.class).single();
        db.sql("""
                INSERT INTO leaderboard_pending (week_start, user_id) VALUES (:week, :id)
                ON CONFLICT (week_start, user_id) DO UPDATE SET user_id = excluded.user_id
                """).param("week", ProgressRules.weekOf(at)).param("id", userId).update();
        events.xpAwarded(userId, day, amount, source, sourceId, daily, total);
        return true;
    }

    private record Learner(String timezone, Streak streak) {}
}
