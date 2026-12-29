package dev.bislamalearn.session.infra;

import dev.bislamalearn.session.domain.SessionFault;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static dev.bislamalearn.session.domain.SessionModels.*;

@Repository
public class SessionHistory {
    private static final String SUMMARY_TABLE = "SELECT * FROM session_summary WHERE user_id = ?";
    private final JdbcTemplate jdbc;
    private final JsonMapper json;

    public SessionHistory(JdbcTemplate jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public boolean ready() {
        return Integer.valueOf(1).equals(jdbc.queryForObject("SELECT 1 FROM (SELECT 1) t", Integer.class))
                && Boolean.TRUE.equals(jdbc.queryForObject("SELECT to_regclass('session_summary') IS NOT NULL", Boolean.class));
    }

    public SessionSummary find(UUID userId, UUID sessionId) {
        return jdbc.query(SUMMARY_TABLE + " AND session_id = ?", SessionHistory::summary, userId, sessionId)
                .stream().findFirst().orElse(null);
    }

    @Transactional
    public SessionSummary complete(State state, SessionEvents.Pending event) {
        var summary = state.summary();
        int inserted = jdbc.update("""
                INSERT INTO session_summary (session_id, user_id, course_id, lesson_id, kind, correct, almost, incorrect,
                    skipped, total_answered, accuracy, perfect, duration_ms, xp_preview, started_at, completed_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT (session_id) DO NOTHING
                """,
                summary.sessionId(), state.userId(), summary.courseId(), summary.lessonId(), summary.kind(),
                summary.correct(), summary.almost(), summary.incorrect(), summary.skipped(), summary.totalAnswered(),
                summary.accuracy(), summary.perfect(), summary.durationMs(), summary.xpPreview(),
                offset(state.createdAt()), offset(summary.completedAt()));
        if (inserted == 0) {
            return find(state.userId(), summary.sessionId());
        }
        jdbc.update("INSERT INTO outbox (id, subject, payload, headers) VALUES (?,?,?::jsonb,?::jsonb)",
                event.id(), event.subject(), event.payload(), json.writeValueAsString(Map.of(
                        "traceparent", event.traceparent(), "ce-type", event.type())));
        return summary;
    }

    public Page page(UUID userId, UUID courseId, int limit, String cursor) {
        if (limit < 1 || limit > 100) {
            throw SessionFault.invalid("The limit must be between 1 and 100.");
        }
        var parameters = new java.util.ArrayList<>(List.<Object>of(userId));
        var sql = new StringBuilder(SUMMARY_TABLE);
        if (courseId != null) {
            sql.append(" AND course_id = ?");
            parameters.add(courseId);
        }
        if (cursor != null) {
            try {
                String decoded = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
                String[] key = decoded.split("\\|", -1);
                if (key.length != 2) {
                    throw new IllegalArgumentException("Invalid key");
                }
                parameters.add(offset(key[0]));
                parameters.add(UUID.fromString(key[1]));
            } catch (RuntimeException invalid) {
                throw SessionFault.invalid("The cursor is invalid.");
            }
            sql.append(" AND (completed_at, session_id) < (?,?)");
        }
        sql.append(" ORDER BY completed_at DESC, session_id DESC LIMIT ?");
        parameters.add(limit + 1);
        var rows = jdbc.query(sql.toString(), SessionHistory::summary, parameters.toArray());
        if (rows.size() <= limit) {
            return new Page(rows, null);
        }
        var items = List.copyOf(rows.subList(0, limit));
        var key = items.getLast();
        String encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(
                (key.completedAt() + "|" + key.sessionId()).getBytes(StandardCharsets.UTF_8));
        return new Page(items, encoded);
    }

    @Transactional
    public void recordAnswers(List<JsonNode> events) {
        jdbc.batchUpdate("""
                INSERT INTO answer (event_id, session_id, user_id, exercise_id, exercise_type, verdict,
                    response_ms, hints_used, requeued, items, answered_at)
                VALUES (?,?,?,?,?,?,?,?,?,?::jsonb,?)
                ON CONFLICT (event_id) DO NOTHING
                """, events, events.size(), (statement, event) -> {
            JsonNode data = event.required("data");
            statement.setObject(1, uuid(event, "id"));
            statement.setObject(2, uuid(data, "session_id"));
            statement.setObject(3, uuid(data, "user_id"));
            statement.setString(4, data.required("exercise_id").asString());
            statement.setString(5, data.required("exercise_type").asString());
            statement.setString(6, data.required("verdict").asString());
            statement.setInt(7, data.required("response_ms").asInt());
            statement.setInt(8, data.required("hints_used").asInt());
            statement.setBoolean(9, data.required("requeued").asBoolean());
            statement.setString(10, data.required("items").toString());
            statement.setObject(11, offset(data.required("answered_at").asString()));
        });
    }

    @Transactional
    public void relayCompleted(java.util.function.Consumer<SessionEvents.Pending> publish) {
        var ready = jdbc.query("""
                SELECT id, subject, payload, headers FROM outbox WHERE published_at IS NULL
                ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED
                """, (row, index) -> {
            var headers = json.readTree(row.getString("headers"));
            return new SessionEvents.Pending(row.getObject("id", UUID.class), row.getString("subject"),
                    headers.path("ce-type").asString(), row.getString("payload"), headers.path("traceparent").asString(""));
        });
        for (var pending : ready) {
            try {
                publish.accept(pending);
                jdbc.update("UPDATE outbox SET published_at = now() WHERE id = ?", pending.id());
            } catch (RuntimeException unavailable) {
                jdbc.update("UPDATE outbox SET attempts = attempts + 1 WHERE id = ?", pending.id());
                break;
            }
        }
    }

    public void purgePublished() {
        jdbc.update("DELETE FROM outbox WHERE published_at < now() - interval '3 days'");
        jdbc.update("DELETE FROM processed_events WHERE processed_at < now() - interval '14 days'");
    }

    @Transactional
    public void applyContentEvent(UUID id, String consumer, Runnable change) {
        int inserted = jdbc.update("""
                INSERT INTO processed_events (event_id, consumer) VALUES (?,?) ON CONFLICT (event_id) DO NOTHING
                """, id, consumer);
        if (inserted != 0) {
            change.run();
        }
    }

    private static SessionSummary summary(ResultSet row, int index) throws SQLException {
        return new SessionSummary(row.getObject("session_id", UUID.class), row.getString("kind"),
                row.getObject("course_id", UUID.class), row.getObject("lesson_id", UUID.class),
                row.getInt("correct"), row.getInt("almost"), row.getInt("incorrect"), row.getInt("skipped"),
                row.getInt("total_answered"), row.getDouble("accuracy"), row.getBoolean("perfect"),
                row.getInt("duration_ms"), row.getInt("xp_preview"),
                row.getObject("completed_at", OffsetDateTime.class).toInstant().toString());
    }

    private static OffsetDateTime offset(String date) {
        return Instant.parse(date).atOffset(ZoneOffset.UTC);
    }

    private static UUID uuid(JsonNode node, String property) {
        return UUID.fromString(node.required(property).asString());
    }
}
