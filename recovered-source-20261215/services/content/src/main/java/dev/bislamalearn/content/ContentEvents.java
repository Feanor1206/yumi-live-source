package dev.bislamalearn.content;

import io.nats.client.Connection;
import io.nats.client.PublishOptions;
import io.nats.client.impl.Headers;
import io.nats.client.impl.NatsMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static dev.bislamalearn.content.ContentJson.object;
import static dev.bislamalearn.content.ContentJson.uuid;

@Component
class ContentEvents {
    private static final Logger LOG = LoggerFactory.getLogger(ContentEvents.class);
    private static final int IMPORT_EVENT_BATCH = 500;

    private final ContentStore store;
    private final ContentNats nats;
    private final ContentTrace trace;

    ContentEvents(ContentStore store, ContentNats nats, ContentTrace trace) {
        this.store = store;
        this.nats = nats;
        this.trace = trace;
    }

    void enqueue(String type, UUID subject, ObjectNode data) {
        store.write("outbox", eventRow(type, subject, data, Instant.now().toString(), headers(type)));
    }

    void enqueueImportedConcepts(List<UUID> ids) {
        String type = "content.concept.updated";
        String time = Instant.now().toString();
        var headers = headers(type);
        // Each concept keeps its own event and subject so consumers can retry it separately.
        // Insert one batch at a time within the import transaction.
        for (int from = 0; from < ids.size(); from += IMPORT_EVENT_BATCH) {
            var rows = ids.subList(from, Math.min(ids.size(), from + IMPORT_EVENT_BATCH)).stream()
                    .map(id -> eventRow(type, id, object("concept_ids", List.of(id), "reason", "updated",
                            "updated_at", time), time, headers))
                    .toList();
            store.write("outbox", rows, "id");
        }
    }

    private ObjectNode headers(String type) {
        var headers = trace.headers();
        headers.put("ce-type", type + ".v1");
        return headers;
    }

    private static ObjectNode eventRow(String type, UUID subject, ObjectNode data, String time, ObjectNode headers) {
        UUID eventId = ContentText.id();
        String eventType = type + ".v1";
        var payload = object("specversion", "1.0", "id", eventId, "source", "content",
                "type", eventType, "time", time, "datacontenttype", "application/json",
                "dataschema", "contracts/events/" + eventType + ".schema.json", "data", data);
        if (subject != null) {
            payload.put("subject", subject.toString());
        }
        return object("id", eventId, "subject", "evt." + type, "payload", payload, "headers", headers);
    }

    @Scheduled(fixedDelay = 200)
    @Transactional
    void relay() {
        Connection connection;
        try {
            connection = nats.connection();
        } catch (IOException unavailable) {
            LOG.debug("NATS relay waiting for connection");
            return;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return;
        }
        var waiting = store.query("""
                SELECT to_jsonb(o) FROM outbox o WHERE published_at IS NULL
                ORDER BY created_at, id LIMIT 32 FOR UPDATE SKIP LOCKED
                """);
        for (var row : waiting) {
            UUID id = uuid(row, "id");
            var headers = new Headers();
            for (var entry : row.path("headers").properties()) {
                headers.add(entry.getKey(), entry.getValue().asString());
            }
            String subject = row.path("subject").asString();
            byte[] payload = row.path("payload").toString().getBytes(StandardCharsets.UTF_8);
            try {
                connection.jetStream().publish(NatsMessage.builder().subject(subject).headers(headers).data(payload).build(),
                        PublishOptions.builder().messageId(id.toString()).build());
                store.execute("UPDATE outbox SET published_at = now() WHERE id = ?", id);
            } catch (IOException | io.nats.client.JetStreamApiException unavailable) {
                store.execute("UPDATE outbox SET attempts = attempts + 1 WHERE id = ?", id);
                LOG.warn("Failed to publish Content event {} ({})", id, unavailable.getClass().getSimpleName());
                break;
            }
        }
    }

    @Scheduled(fixedDelay = 3_600_000)
    @Transactional
    void cleanup() {
        store.execute("DELETE FROM outbox WHERE published_at < now() - interval '3 days'");
        store.execute("DELETE FROM processed_events WHERE processed_at < now() - interval '14 days'");
    }
}
