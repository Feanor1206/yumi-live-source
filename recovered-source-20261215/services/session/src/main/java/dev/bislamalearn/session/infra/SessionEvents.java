package dev.bislamalearn.session.infra;

import dev.bislamalearn.session.config.RequestTracing;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import static dev.bislamalearn.session.domain.SessionModels.*;

@Component
public class SessionEvents {
    public static final String ANSWER = "session.answer.graded.v1";
    public static final String COMPLETE = "session.completed.v1";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JsonMapper json;
    private final RequestTracing tracing;

    public SessionEvents(JsonMapper json, RequestTracing tracing) {
        this.json = json;
        this.tracing = tracing;
    }

    public record Pending(UUID id, String subject, String type, String payload, String traceparent) {}

    public Pending answer(State state, Exercise exercise, String verdict, List<GradeItem> items,
                          int responseMs, int hintsUsed, Instant at) {
        var data = Map.ofEntries(Map.entry("user_id", state.userId()), Map.entry("session_id", state.sessionId()),
                Map.entry("course_id", state.courseId()), Map.entry("exercise_id", exercise.exerciseId()),
                Map.entry("exercise_type", exercise.type()), Map.entry("verdict", verdict), Map.entry("items", items),
                Map.entry("response_ms", responseMs), Map.entry("hints_used", hintsUsed),
                Map.entry("requeued", exercise.requeued()), Map.entry("answered_at", at.toString()),
                Map.entry("client_tz", state.clientTz()));
        return envelope(ANSWER, state.userId(), data, at);
    }

    public Pending completed(State state, SessionSummary summary) {
        var data = new LinkedHashMap<String, Object>();
        data.put("user_id", state.userId());
        data.put("session_id", summary.sessionId());
        data.put("course_id", summary.courseId());
        data.put("lesson_id", summary.lessonId());
        data.put("kind", summary.kind());
        data.put("correct", summary.correct());
        data.put("almost", summary.almost());
        data.put("incorrect", summary.incorrect());
        data.put("skipped", summary.skipped());
        data.put("total_answered", summary.totalAnswered());
        data.put("accuracy", summary.accuracy());
        data.put("perfect", summary.perfect());
        data.put("duration_ms", summary.durationMs());
        data.put("started_at", state.createdAt());
        data.put("completed_at", summary.completedAt());
        data.put("client_tz", state.clientTz());
        data.put("xp_preview", summary.xpPreview());
        return envelope(COMPLETE, state.userId(), data, Instant.parse(summary.completedAt()));
    }

    private Pending envelope(String type, UUID userId, Map<String, ?> data, Instant at) {
        var id = newId(at);
        var envelope = Map.of("specversion", "1.0", "id", id, "source", "session", "type", type,
                "time", at.toString(), "subject", userId.toString(), "datacontenttype", "application/json",
                "dataschema", "contracts/events/" + type + ".schema.json", "data", data);
        return new Pending(id, "evt." + type.substring(0, type.lastIndexOf('.')), type,
                json.writeValueAsString(envelope), tracing.traceparent());
    }

    public static UUID newId(Instant time) {
        long most = (time.toEpochMilli() & 0x0000_FFFF_FFFF_FFFFL) << 16 | 0x7000 | RANDOM.nextInt(4096);
        long least = 0x8000_0000_0000_0000L | RANDOM.nextLong() & 0x3FFF_FFFF_FFFF_FFFFL;
        return new UUID(most, least);
    }
}
