package dev.bislamalearn.progress.infra;

import com.networknt.schema.Schema;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.dialect.Dialects;
import dev.bislamalearn.progress.domain.ProgressEvent;
import dev.bislamalearn.progress.domain.ProgressRules.StreakUpdate;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
public class ProgressEvents {
    static final String REGISTERED = "identity.user.registered.v1";
    static final String UPDATED = "identity.user.updated.v1";
    static final String COMPLETED = "session.completed.v1";
    static final String REVIEWED = "contribution.reviewed.v1";
    static final String VOTED = "contribution.vote.cast.v1";
    private static final String XP = "progress.xp.awarded.v1";
    private static final String STREAK = "progress.streak.changed.v1";
    private static final String SCHEMA_BASE = "https://bislama-learn.dev/schemas/";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcClient db;
    private final JsonMapper json;
    private final Tracer tracer;
    private final Propagator propagator;
    private final Clock clock;
    private final Map<String, Schema> schemas;

    public ProgressEvents(JdbcClient db, JsonMapper json, Tracer tracer, Propagator propagator, Clock clock) {
        this.db = db;
        this.json = json;
        this.tracer = tracer;
        this.propagator = propagator;
        this.clock = clock;
        var registry = SchemaRegistry.withDialect(Dialects.getDraft202012(),
                builder -> builder.schemaIdResolvers(resolvers -> resolvers.mapPrefix(SCHEMA_BASE, "classpath:progress-events/")));
        var loaded = new HashMap<String, Schema>();
        for (String type : new String[]{REGISTERED, UPDATED, COMPLETED, REVIEWED, VOTED, XP, STREAK}) {
            loaded.put(type, registry.getSchema(SchemaLocation.of(SCHEMA_BASE + type + ".schema.json")));
        }
        schemas = Map.copyOf(loaded);
    }

    public ProgressEvent parse(String type, byte[] body) {
        JsonNode event = json.readTree(body);
        validate(type, event);
        UUID id = uuid(event, "id");
        JsonNode data = event.required("data");
        return switch (type) {
            case REGISTERED, UPDATED -> new ProgressEvent.Profile(id, uuid(data, "user_id"), text(data, "display_name"),
                    text(data, "timezone"), data.path("daily_goal_xp").asInt(),
                    timestamp(data, REGISTERED.equals(type) ? "registered_at" : "updated_at"));
            case COMPLETED -> new ProgressEvent.Session(id, uuid(data, "user_id"), uuid(data, "session_id"),
                    uuid(data, "course_id"), data.path("lesson_id").isNull() ? null : uuid(data, "lesson_id"), text(data, "kind"),
                    data.path("correct").asInt(), data.path("perfect").asBoolean(),
                    data.path("accuracy").asDouble(), text(data, "client_tz"), timestamp(data, "completed_at"));
            case REVIEWED -> new ProgressEvent.Contribution(id, uuid(data, "user_id"), uuid(data, "contribution_id"),
                    text(data, "type"), "accepted".equals(text(data, "status")), timestamp(data, "decided_at"));
            case VOTED -> new ProgressEvent.Vote(id, uuid(data, "voter_id"), uuid(data, "vote_id"), timestamp(data, "cast_at"));
            default -> throw new IllegalArgumentException("Unexpected event type");
        };
    }

    public void xpAwarded(UUID userId, LocalDate day, int amount, String source, UUID sourceId, int daily, int total) {
        Instant at = clock.instant();
        enqueue(XP, userId, at, Map.of("user_id", userId, "amount", amount, "source", source, "source_id", sourceId,
                "day", day.toString(), "xp_today", daily, "xp_total", total, "awarded_at", at.toString()));
    }

    public void streakChanged(UUID userId, LocalDate day, int previous, StreakUpdate change) {
        Instant at = clock.instant();
        enqueue(STREAK, userId, at, Map.of("user_id", userId, "change", change.change(), "previous", previous,
                "streak_current", change.streak().current(), "streak_longest", change.streak().longest(),
                "day", day.toString(), "changed_at", at.toString()));
    }

    private void enqueue(String type, UUID userId, Instant at, Map<String, Object> data) {
        UUID id = newId(at);
        var event = json.valueToTree(Map.of("specversion", "1.0", "id", id, "source", "progress", "type", type,
                "time", at.toString(), "subject", userId.toString(), "datacontenttype", "application/json",
                "dataschema", "contracts/events/" + type + ".schema.json", "data", data));
        validate(type, event);
        Map<String, String> headers = new HashMap<>();
        headers.put("ce-type", type);
        var span = tracer.currentSpan();
        if (span != null) {
            propagator.inject(span.context(), headers, Map::put);
        }
        db.sql("INSERT INTO outbox (id, subject, payload, headers) VALUES (:id, :subject, CAST(:payload AS jsonb), CAST(:headers AS jsonb))")
                .param("id", id).param("subject", "evt." + type.substring(0, type.lastIndexOf('.')))
                .param("payload", json.writeValueAsString(event)).param("headers", json.writeValueAsString(headers)).update();
    }

    private void validate(String type, JsonNode body) {
        Schema schema = schemas.get(type);
        if (schema == null || !schema.validate(body, context -> context.executionConfig(
                configuration -> configuration.formatAssertionsEnabled(true))).isEmpty()) {
            throw new IllegalArgumentException("Invalid progress event");
        }
    }

    private static UUID uuid(JsonNode node, String key) {
        return UUID.fromString(text(node, key));
    }

    private static String text(JsonNode node, String key) {
        return node.required(key).asString();
    }

    private static Instant timestamp(JsonNode node, String key) {
        return Instant.parse(text(node, key));
    }

    public static UUID newId(Instant time) {
        long most = (time.toEpochMilli() & 0x0000_FFFF_FFFF_FFFFL) << 16 | 0x7000 | RANDOM.nextInt(4096);
        long least = 0x8000_0000_0000_0000L | RANDOM.nextLong() & 0x3FFF_FFFF_FFFF_FFFFL;
        return new UUID(most, least);
    }
}
