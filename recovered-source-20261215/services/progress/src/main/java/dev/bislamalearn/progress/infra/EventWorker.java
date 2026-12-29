package dev.bislamalearn.progress.infra;

import dev.bislamalearn.progress.app.ProgressProjection;
import dev.bislamalearn.progress.config.ProgressSettings;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import io.nats.client.Connection;
import io.nats.client.JetStream;
import io.nats.client.JetStreamApiException;
import io.nats.client.JetStreamOptions;
import io.nats.client.JetStreamSubscription;
import io.nats.client.Message;
import io.nats.client.Nats;
import io.nats.client.Options;
import io.nats.client.PublishOptions;
import io.nats.client.PullSubscribeOptions;
import io.nats.client.api.AckPolicy;
import io.nats.client.api.ConsumerConfiguration;
import io.nats.client.impl.Headers;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Component
public class EventWorker {
    private static final Logger LOG = LoggerFactory.getLogger(EventWorker.class);
    private static final List<Duration> BACKOFF = List.of(Duration.ofSeconds(1), Duration.ofSeconds(5),
            Duration.ofSeconds(30), Duration.ofMinutes(2), Duration.ofMinutes(10));

    private final List<Consumer> consumers = List.of(
            new Consumer("identity-registered", ProgressEvents.REGISTERED),
            new Consumer("identity-updated", ProgressEvents.UPDATED),
            new Consumer("session-completed", ProgressEvents.COMPLETED),
            new Consumer("contribution-reviewed", ProgressEvents.REVIEWED),
            new Consumer("contribution-vote", ProgressEvents.VOTED));
    private final Options options;
    private final ProgressEvents events;
    private final ProgressProjection projection;
    private final JdbcClient db;
    private final JsonMapper json;
    private final Propagator propagator;
    private final Tracer tracer;

    private Connection connection;

    public EventWorker(ProgressSettings settings, ProgressEvents events, ProgressProjection projection,
                       JdbcClient db, JsonMapper json, Propagator propagator, Tracer tracer) {
        this.options = new Options.Builder().server(settings.getNatsUrl()).connectionTimeout(Duration.ofSeconds(2))
                .maxReconnects(-1).reconnectWait(Duration.ofSeconds(1)).build();
        this.events = events;
        this.projection = projection;
        this.db = db;
        this.json = json;
        this.propagator = propagator;
        this.tracer = tracer;
    }

    public boolean ready() {
        try {
            return connection().getStatus() == Connection.Status.CONNECTED;
        } catch (RuntimeException unavailable) {
            return false;
        }
    }

    @Scheduled(fixedDelay = 150)
    public void consume() {
        if (!ready()) {
            return;
        }
        for (var consumer : consumers) {
            try {
                if (consumer.subscription == null) {
                    var config = ConsumerConfiguration.builder().durable(consumer.name).ackPolicy(AckPolicy.Explicit)
                            .filterSubject(consumer.subject).ackWait(Duration.ofSeconds(30)).maxDeliver(6).build();
                    consumer.subscription = jetStream().subscribe(consumer.subject, PullSubscribeOptions.builder()
                            .stream("EVENTS").configuration(config).build());
                }
                for (Message message : consumer.subscription.fetch(50, Duration.ofMillis(100))) {
                    process(consumer, message);
                }
            } catch (Exception unavailable) {
                if (consumer.subscription != null) {
                    consumer.subscription.unsubscribe();
                    consumer.subscription = null;
                }
                LOG.warn("Progress consumer {} unavailable ({})", consumer.name, unavailable.getClass().getSimpleName());
            }
        }
    }

    private void process(Consumer consumer, Message message) {
        var span = propagator.extract(message, (carrier, key) ->
                carrier.hasHeaders() ? carrier.getHeaders().getFirst(key) : null)
                .name("process " + consumer.subject).start();
        try (var scope = tracer.withSpan(span)) {
            dev.bislamalearn.progress.domain.ProgressEvent event;
            try {
                event = events.parse(consumer.type, message.getData());
            } catch (RuntimeException invalid) {
                reject(consumer, message);
                return;
            }
            try {
                projection.apply(event, consumer.name);
                message.ack();
            } catch (RuntimeException retryable) {
                span.error(retryable);
                long deliveries = message.metaData().deliveredCount();
                if (deliveries > BACKOFF.size()) {
                    reject(consumer, message);
                } else {
                    message.nakWithDelay(BACKOFF.get((int) deliveries - 1));
                }
            }
        } finally {
            span.end();
        }
    }

    private void reject(Consumer consumer, Message message) {
        var headers = new Headers().add("Original-Subject", message.getSubject());
        long sequence = message.metaData().streamSequence();
        send("dlq." + consumer.name, headers, message.getData(), consumer.name + "-" + sequence);
        message.term();
        LOG.error("Progress event rejected for {} (stream sequence {})", consumer.name, sequence);
    }

    @Scheduled(fixedDelay = 200)
    @Transactional
    public void relay() {
        if (!ready()) {
            return;
        }
        var pending = db.sql("""
                SELECT id, subject, payload::text, headers::text FROM outbox
                WHERE published_at IS NULL ORDER BY created_at, id LIMIT 100 FOR UPDATE SKIP LOCKED
                """).query((row, index) -> new Pending(row.getObject("id", UUID.class), row.getString("subject"),
                        row.getString("payload"), row.getString("headers"))).list();
        for (var event : pending) {
            try {
                var headers = new Headers();
                json.readTree(event.headers()).properties().forEach(entry ->
                        headers.add(entry.getKey(), entry.getValue().asString()));
                send(event.subject(), headers, event.payload().getBytes(StandardCharsets.UTF_8), event.id().toString());
            } catch (RuntimeException failure) {
                db.sql("UPDATE outbox SET attempts = attempts + 1 WHERE id = :id").param("id", event.id()).update();
                LOG.warn("Progress outbox publish deferred for {} ({})", event.id(), failure.getClass().getSimpleName());
                break;
            }
            db.sql("UPDATE outbox SET published_at = now() WHERE id = :id").param("id", event.id()).update();
        }
    }

    @Scheduled(fixedDelay = 86_400_000, initialDelay = 86_400_000)
    @Transactional
    public void clean() {
        db.sql("DELETE FROM outbox WHERE published_at < now() - interval '3 days'").update();
        db.sql("DELETE FROM processed_events WHERE processed_at < now() - interval '14 days'").update();
    }

    private void send(String subject, Headers headers, byte[] body, String id) {
        try {
            jetStream().publish(subject, headers, body, PublishOptions.builder().messageId(id).build());
        } catch (IOException | JetStreamApiException failure) {
            throw new IllegalStateException("JetStream publish failed", failure);
        }
    }

    private JetStream jetStream() throws IOException {
        return connection().jetStream(JetStreamOptions.builder().requestTimeout(Duration.ofSeconds(2)).build());
    }

    private synchronized Connection connection() {
        if (connection == null || connection.getStatus() == Connection.Status.CLOSED) {
            try {
                connection = Nats.connectReconnectOnConnect(options);
            } catch (IOException unavailable) {
                throw new IllegalStateException("Could not connect to NATS", unavailable);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("NATS connection interrupted", interrupted);
            }
        }
        return connection;
    }

    @PreDestroy
    public synchronized void close() throws InterruptedException {
        if (connection != null) {
            connection.close();
        }
    }

    private static final class Consumer {
        private final String name;
        private final String subject;
        private final String type;
        private JetStreamSubscription subscription;

        private Consumer(String suffix, String type) {
            this.name = "progress--" + suffix;
            this.type = type;
            this.subject = "evt." + type.substring(0, type.lastIndexOf('.'));
        }
    }

    private record Pending(UUID id, String subject, String payload, String headers) {}
}
