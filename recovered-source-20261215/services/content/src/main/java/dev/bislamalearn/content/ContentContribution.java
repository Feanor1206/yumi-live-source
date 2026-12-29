package dev.bislamalearn.content;

import io.nats.client.Connection;
import io.nats.client.JetStreamApiException;
import io.nats.client.JetStreamSubscription;
import io.nats.client.Message;
import io.nats.client.PublishOptions;
import io.nats.client.PullSubscribeOptions;
import io.nats.client.api.AckPolicy;
import io.nats.client.api.ConsumerConfiguration;
import io.nats.client.impl.NatsMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.time.Duration;

import static dev.bislamalearn.content.ContentJson.uuid;

@Component
class ContentContribution {
    static final String SUBJECT = "evt.contribution.reviewed";
    static final String DURABLE = "content--contribution-reviewed";
    private static final Logger LOG = LoggerFactory.getLogger(ContentContribution.class);
    private static final Duration[] DELAYS = {Duration.ofSeconds(1), Duration.ofSeconds(5),
            Duration.ofSeconds(30), Duration.ofMinutes(2), Duration.ofMinutes(10)};
    private static final PullSubscribeOptions OPTIONS = PullSubscribeOptions.builder().stream("EVENTS").durable(DURABLE)
            .configuration(ConsumerConfiguration.builder().durable(DURABLE).filterSubject(SUBJECT)
                    .ackPolicy(AckPolicy.Explicit).ackWait(Duration.ofSeconds(30)).maxDeliver(6).build()).build();

    private final ContentNats nats;
    private final ContentStore store;
    private final ContentAudio audio;
    private final ContentSchemas schemas;
    private final ContentTrace trace;
    private final TransactionTemplate transaction;
    private final ObjectMapper json;
    private JetStreamSubscription subscription;

    ContentContribution(ContentNats nats, ContentStore store, ContentAudio audio, ContentSchemas schemas,
                        ContentTrace trace, TransactionTemplate transaction, ObjectMapper json) {
        this.nats = nats;
        this.store = store;
        this.audio = audio;
        this.schemas = schemas;
        this.trace = trace;
        this.transaction = transaction;
        this.json = json;
    }

    @Scheduled(fixedDelay = 250)
    void consume() {
        try {
            var connection = nats.connection();
            if (subscription == null || !subscription.isActive()) {
                subscription = connection.jetStream().subscribe(SUBJECT, OPTIONS);
            }
            for (var message : subscription.fetch(50, Duration.ofMillis(750))) {
                var context = ContentJson.object();
                if (message.hasHeaders()) {
                    for (String key : new String[]{"traceparent", "tracestate", "request_id"}) {
                        String value = message.getHeaders().getFirst(key);
                        if (value != null) {
                            context.put(key, value);
                        }
                    }
                }
                trace.withContext("consume contribution.reviewed", context, () -> process(message, connection));
            }
        } catch (IOException | JetStreamApiException unavailable) {
            LOG.debug("Contribution consumer waiting for JetStream");
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private void process(Message message, Connection connection) {
        JsonNode body;
        try {
            body = json.readTree(message.getData());
            if (!schemas.errors("contribution.reviewed.v1", body).isEmpty()) {
                deadLetter(message, connection);
                return;
            }
        } catch (tools.jackson.core.JacksonException | IllegalArgumentException invalid) {
            deadLetter(message, connection);
            return;
        }
        try {
            transaction.executeWithoutResult(status -> save(body));
            message.ack();
        } catch (RuntimeException failed) {
            long attempt = message.metaData().deliveredCount();
            if (attempt >= 6) {
                deadLetter(message, connection);
            } else {
                message.nakWithDelay(DELAYS[Math.max(0, (int) attempt - 1)]);
            }
            LOG.warn("Contribution event storage failed on attempt {} ({})", attempt, failed.getClass().getSimpleName());
        }
    }

    private void save(JsonNode event) {
        var id = uuid(event, "id");
        var data = event.path("data");
        if (store.execute("INSERT INTO processed_events (event_id, consumer) VALUES (?, ?) ON CONFLICT DO NOTHING",
                id, DURABLE) == 0) {
            return;
        }
        if (!"record".equals(data.path("type").asString()) || !"accepted".equals(data.path("status").asString())
                || !data.path("prompt_expression_id").isString() || !data.path("audio_key").isString()
                || data.path("audio_key").asString().isBlank()) {
            return;
        }
        var expression = uuid(data, "prompt_expression_id");
        if (store.first("""
                SELECT to_jsonb(e) FROM expression e WHERE e.id = ? AND e.lang = ? FOR KEY SHARE
                """, expression, data.path("lang").asString()).isPresent()) {
            audio.stage(expression, data.path("audio_key").asString(), "contributor", "contribution");
        }
    }

    private void deadLetter(Message message, Connection connection) {
        try {
            String id = "content-dlq-" + message.metaData().streamSequence();
            connection.jetStream().publish(NatsMessage.builder().subject("dlq." + DURABLE)
                    .headers(message.getHeaders()).data(message.getData()).build(),
                    PublishOptions.builder().messageId(id).build());
            message.term();
        } catch (IOException | JetStreamApiException unavailable) {
            message.nakWithDelay(Duration.ofSeconds(5));
        }
    }
}
