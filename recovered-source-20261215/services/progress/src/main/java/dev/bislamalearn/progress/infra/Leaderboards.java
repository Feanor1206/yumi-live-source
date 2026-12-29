package dev.bislamalearn.progress.infra;

import dev.bislamalearn.progress.domain.ProgressRules;
import dev.bislamalearn.progress.domain.ProgressViews.Board;
import dev.bislamalearn.progress.domain.ProgressViews.Entry;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class Leaderboards {
    private static final int RETENTION_SECONDS = (int) Duration.ofDays(21).toSeconds();
    private static final DefaultRedisScript<Long> WRITE_SCORES = new DefaultRedisScript<>("""
            if ARGV[1] == 'existing' and redis.call('EXISTS', KEYS[1]) == 0 then
                return 0
            end
            for i = 3, #ARGV, 2 do
                redis.call('ZADD', KEYS[1], ARGV[i + 1], ARGV[i])
            end
            redis.call('EXPIRE', KEYS[1], ARGV[2])
            return 1
            """, Long.class);
    @SuppressWarnings("rawtypes")
    private static final DefaultRedisScript<List> READ_BOARD = new DefaultRedisScript<>("""
            local scores = redis.call('ZREVRANGE', KEYS[1], '0', tonumber(ARGV[1]) - 1, 'WITHSCORES')
            if #scores == 0 then
                return {}
            end
            local rank = redis.call('ZREVRANK', KEYS[1], ARGV[2])
            local result = {false, false}
            if rank then
                result = {rank + 1, redis.call('ZSCORE', KEYS[1], ARGV[2])}
            end
            for i = 1, #scores do
                result[#result + 1] = scores[i]
            end
            return result
            """, List.class);

    private final JdbcClient db;
    private final StringRedisTemplate redis;

    public Leaderboards(JdbcClient db, StringRedisTemplate redis) {
        this.db = db;
        this.redis = redis;
    }

    @Transactional
    public Board weekly(LocalDate week, int limit, UUID userId) {
        List<Rank> top;
        Rank personal;
        try {
            List<?> snapshot = readBoard(week, limit, userId);
            // Redis removes empty sorted sets. A nonempty result tells us the key
            // exists without a separate lookup.
            if (snapshot.isEmpty()) {
                restoreMissingWeek(week);
                snapshot = readBoard(week, limit, userId);
            }
            top = new ArrayList<>();
            for (int index = 2; index < snapshot.size(); index += 2) {
                top.add(new Rank(UUID.fromString(snapshot.get(index).toString()), points(snapshot.get(index + 1)), index / 2L));
            }
            personal = snapshot.isEmpty() || snapshot.getFirst() == null ? null
                    : new Rank(userId, points(snapshot.get(1)), ((Number) snapshot.getFirst()).longValue());
        } catch (DataAccessException unavailable) {
            var ranked = durableBoard(week, limit, userId);
            top = ranked.stream().filter(item -> item.rank() <= limit).toList();
            personal = ranked.stream().filter(item -> item.user().equals(userId)).findFirst().orElse(null);
        }
        var users = new LinkedHashSet<UUID>();
        top.forEach(item -> users.add(item.user()));
        if (personal != null) {
            users.add(personal.user());
        }
        Map<UUID, String> names = names(users);
        return new Board(ProgressRules.formatWeek(week), top.stream().map(item -> item.withName(names)).toList(),
                personal == null ? null : personal.withName(names));
    }

    @Transactional
    public void restoreCurrent(Clock clock) {
        LocalDate week = ProgressRules.weekOf(clock.instant());
        if (!Boolean.TRUE.equals(redis.hasKey(key(week)))) {
            restoreMissingWeek(week);
        }
    }

    @Transactional
    public void flushPending() {
        List<LocalDate> weeks = db.sql("SELECT DISTINCT week_start FROM leaderboard_pending ORDER BY week_start LIMIT 8")
                .query(LocalDate.class).list();
        for (LocalDate week : weeks) {
            lockWeek(week);
            List<UUID> users = db.sql("""
                    SELECT user_id FROM leaderboard_pending WHERE week_start = :week
                    ORDER BY user_id LIMIT 100 FOR UPDATE
                    """).param("week", week).query(UUID.class).list();
            if (users.isEmpty()) {
                continue;
            }
            if (!write(week, scores(week, users), true)) {
                write(week, scores(week, List.of()), false);
            }
            db.sql("DELETE FROM leaderboard_pending WHERE week_start = :week AND user_id IN (:users)")
                    .param("week", week).param("users", users).update();
        }
    }

    private List<?> readBoard(LocalDate week, int limit, UUID userId) {
        List<?> snapshot = redis.execute(READ_BOARD, List.of(key(week)), Integer.toString(limit), userId.toString());
        if (snapshot == null) {
            throw new IllegalStateException("Redis did not return a leaderboard snapshot");
        }
        return snapshot;
    }

    private void restoreMissingWeek(LocalDate week) {
        lockWeek(week);
        if (!Boolean.TRUE.equals(redis.hasKey(key(week)))) {
            write(week, scores(week, List.of()), false);
        }
    }

    private void lockWeek(LocalDate week) {
        db.sql("SELECT pg_advisory_xact_lock(45084, :week)")
                .param("week", Math.toIntExact(week.toEpochDay()))
                .query((row, index) -> true).single();
    }

    private List<Score> scores(LocalDate week, List<UUID> users) {
        String filter = users.isEmpty() ? "" : " AND user_id IN (:users)";
        var sql = range("""
                SELECT user_id, sum(amount) AS points FROM xp_ledger
                WHERE awarded_at >= :start AND awarded_at < :end
                """ + filter + " GROUP BY user_id", week);
        if (!users.isEmpty()) {
            sql.param("users", users);
        }
        return sql.query((row, index) -> new Score(row.getObject("user_id", UUID.class), row.getInt("points"))).list();
    }

    private List<Rank> durableBoard(LocalDate week, int limit, UUID userId) {
        return range("""
                WITH scores AS (
                    SELECT user_id, sum(amount) AS points FROM xp_ledger
                    WHERE awarded_at >= :start AND awarded_at < :end GROUP BY user_id
                ), ranks AS (
                    SELECT user_id, points, row_number() OVER (ORDER BY points DESC, user_id DESC) AS rank FROM scores
                )
                SELECT * FROM ranks WHERE rank <= :limit OR user_id = :id ORDER BY rank
                """, week).param("limit", limit).param("id", userId)
                .query((row, index) -> new Rank(row.getObject("user_id", UUID.class), row.getInt("points"), row.getLong("rank"))).list();
    }

    private JdbcClient.StatementSpec range(String sql, LocalDate week) {
        return db.sql(sql).param("start", week.atStartOfDay().atOffset(ZoneOffset.UTC))
                .param("end", week.plusWeeks(1).atStartOfDay().atOffset(ZoneOffset.UTC));
    }

    private Map<UUID, String> names(LinkedHashSet<UUID> ids) {
        Map<UUID, String> names = new HashMap<>();
        if (!ids.isEmpty()) {
            db.sql("SELECT user_id, display_name FROM learner WHERE user_id IN (:users)").param("users", ids)
                    .query(row -> { names.put(row.getObject("user_id", UUID.class), row.getString("display_name")); });
        }
        return names;
    }

    private boolean write(LocalDate week, List<Score> scores, boolean requireExisting) {
        List<String> args = new ArrayList<>(2 + scores.size() * 2);
        args.add(requireExisting ? "existing" : "restore");
        args.add(Integer.toString(RETENTION_SECONDS));
        for (Score score : scores) {
            args.add(score.user().toString());
            args.add(Integer.toString(score.points()));
        }
        return Long.valueOf(1L).equals(redis.execute(WRITE_SCORES, List.of(key(week)), args.toArray()));
    }

    private static int points(Object value) {
        return Integer.parseInt(value.toString());
    }

    private static String key(LocalDate week) {
        return "prg:lb:" + ProgressRules.formatWeek(week);
    }

    private record Score(UUID user, int points) {}

    private record Rank(UUID user, int points, long rank) {
        Entry withName(Map<UUID, String> names) {
            return new Entry(rank, user, names.getOrDefault(user, "Learner"), points);
        }
    }
}
