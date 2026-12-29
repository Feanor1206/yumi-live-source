package dev.bislamalearn.session.infra;

import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import io.nats.client.JetStreamSubscription;
import io.nats.client.Message;
import io.nats.client.PullSubscribeOptions;
import io.nats.client.api.AckPolicy;
import io.nats.client.api.ConsumerConfiguration;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
public class ContentEventWorker {
    private static final Logger LOG = LoggerFactory.getLogger(ContentEventWorker.class);
    private static final String LESSON = "content.lesson.published.v1";
    private static final String CONCEPT = "content.concept.updated.v1";
    private static final Set<String> ENVELOPE_FIELDS = Set.of("specversion", "id", "source", "type", "time",
            "datacontenttype", "subject", "dataschema", "data");
    private static final Set<String> LESSON_FIELDS = Set.of("lesson_id", "course_id", "lesson_version",
            "course_path_version", "concept_ids", "published_at");
    private static final Set<String> CONCEPT_FIELDS = Set.of("concept_ids", "reason", "updated_at");
    private static final List<Duration> BACKOFF = List.of(Duration.ofSeconds(1), Duration.ofSeconds(5),
            Duration.ofSeconds(30), Duration.ofMinutes(2), Duration.ofMinutes(10));

    private final NatsBus nats;
    private final BundleCache bundles;
    private final SessionHistory history;
    private final JsonMapper json;
    private final Tracer tracer;
    private final Propagator propagator;
    private final Subscription lesson = new Subscription("session--lesson-published", "evt.content.lesson.published", LESSON);
    private final Subscription concept = new Subscription("session--concept-updated", "evt.content.concept.updated", CONCEPT);

    public ContentEventWorker(NatsBus nats, BundleCache bundles, SessionHistory history, JsonMapper json,
                              Tracer tracer, Propagator propagator) {
        this.nats = nats;
        this.bundles = bundles;
        this.history = history;
        this.json = json;
        this.tracer = tracer;
        this.propagator = propagator;
    }

    @Scheduled(fixedDelay = 200)
    public void relayCompleted() {
        if (nats.ready()) {
            history.relayCompleted(nats::publish);
        }
    }

    @Scheduled(fixedDelay = 200)
    public void consumePublished() {
        consume(lesson);
    }

    @Scheduled(fixedDelay = 200)
    public void consumeUpdated() {
        consume(concept);
    }

    @Scheduled(fixedDelay = 86_400_000, initialDelay = 86_400_000)
    public void purgeHistory() {
        history.purgePublished();
    }

    private void consume(Subscription consumer) {
        if (!nats.ready()) {
            return;
        }
        try {
            if (consumer.subscription == null) {
                var config = ConsumerConfiguration.builder().durable(consumer.name).ackPolicy(AckPolicy.Explicit)
                        .filterSubject(consumer.subject).ackWait(Duration.ofSeconds(30)).maxDeliver(6).build();
                consumer.subscription = nats.jetStream().subscribe(consumer.subject, PullSubscribeOptions.builder()
                        .stream("EVENTS").configuration(config).build());
            }
            for (Message message : consumer.subscription.fetch(50, Duration.ofMillis(400))) {
                process(consumer, message);
            }
        } catch (Exception failure) {
            if (consumer.subscription != null) {
                consumer.subscription.unsubscribe();
                consumer.subscription = null;
            }
            LOG.warn("Content event subscription unavailable ({})", failure.getClass().getSimpleName());
        }
    }

    private void process(Subscription consumer, Message message) {
        var span = propagator.extract(message, (carrier, key) ->
                carrier.hasHeaders() ? carrier.getHeaders().getFirst(key) : null)
                .name("process " + consumer.subject).start();
        try (var scope = tracer.withSpan(span)) {
            UUID id;
            Runnable change;
            try {
                JsonNode envelope = json.readTree(message.getData());
                knownFields(envelope, ENVELOPE_FIELDS);
                if (!"1.0".equals(string(envelope, "specversion")) || !"content".equals(string(envelope, "source"))
                        || !consumer.type.equals(string(envelope, "type"))
                        || !"application/json".equals(string(envelope, "datacontenttype"))) {
                    throw new IllegalArgumentException("Unexpected event envelope");
                }
                Instant.parse(string(envelope, "time"));
                if (envelope.has("subject")) {
                    string(envelope, "subject");
                }
                if (envelope.has("dataschema")) {
                    string(envelope, "dataschema");
                }
                id = uuid(envelope, "id");
                JsonNode data = envelope.required("data");
                if (LESSON.equals(consumer.type)) {
                    knownFields(data, LESSON_FIELDS);
                    conceptIds(data);
                    UUID lessonId = uuid(data, "lesson_id");
                    uuid(data, "course_id");
                    int version = version(data, "lesson_version");
                    version(data, "course_path_version");
                    Instant.parse(string(data, "published_at"));
                    change = () -> bundles.lessonPublished(lessonId, version);
                } else {
                    knownFields(data, CONCEPT_FIELDS);
                    List<UUID> ids = conceptIds(data);
                    String reason = string(data, "reason");
                    Instant.parse(string(data, "updated_at"));
                    if (!List.of("updated", "archived", "audio_changed", "orthography_changed").contains(reason)) {
                        throw new IllegalArgumentException("Unknown concept change");
                    }
                    change = () -> bundles.conceptsUpdated(ids, "orthography_changed".equals(reason));
                }
            } catch (RuntimeException invalid) {
                reject(consumer, message);
                return;
            }
            try {
                history.applyContentEvent(id, consumer.name, change);
                message.ack();
            } catch (RuntimeException transientFailure) {
                span.error(transientFailure);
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

    private void reject(Subscription consumer, Message message) {
        nats.deadLetter(consumer.name, message);
        message.term();
        LOG.error("Content event rejected for {} (stream sequence {})", consumer.name, message.metaData().streamSequence());
    }

    private static String string(JsonNode node, String field) {
        var value = node.required(field);
        if (!value.isString()) {
            throw new IllegalArgumentException("Invalid " + field);
        }
        return value.asString();
    }

    private static void knownFields(JsonNode node, Set<String> allowed) {
        if (!node.isObject() || node.propertyStream().anyMatch(field -> !allowed.contains(field.getKey()))) {
            throw new IllegalArgumentException("Unexpected event fields");
        }
    }

    private static UUID uuid(JsonNode node, String field) {
        return parseUuid(string(node, field));
    }

    private static UUID parseUuid(String value) {
        UUID id = UUID.fromString(value);
        if (!id.toString().equalsIgnoreCase(value)) {
            throw new IllegalArgumentException("Invalid UUID");
        }
        return id;
    }

    private static int version(JsonNode node, String field) {
        var value = node.required(field);
        if (!value.isIntegralNumber() || !value.canConvertToInt() || value.asInt() < 1) {
            throw new IllegalArgumentException("Invalid " + field);
        }
        return value.asInt();
    }

    private static List<UUID> conceptIds(JsonNode data) {
        var array = data.required("concept_ids");
        if (!array.isArray()) {
            throw new IllegalArgumentException("Invalid concept_ids");
        }
        return array.valueStream().map(node -> {
            if (!node.isString()) {
                throw new IllegalArgumentException("Invalid concept_id");
            }
            return parseUuid(node.asString());
        }).toList();
    }

    private static final class Subscription {
        private final String name;
        private final String subject;
        private final String type;
        private JetStreamSubscription subscription;

        private Subscription(String name, String subject, String type) {
            this.name = name;
            this.subject = subject;
            this.type = type;
        }
    }
}
