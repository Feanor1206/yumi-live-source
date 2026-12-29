package dev.bislamalearn.content;

import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Semaphore;

import static dev.bislamalearn.content.ContentJson.object;
import static dev.bislamalearn.content.ContentJson.pick;
import static dev.bislamalearn.content.ContentJson.uuid;
import static dev.bislamalearn.content.ContentStore.AUDIO;
import static dev.bislamalearn.content.ContentStore.EXPRESSION;

@Service
class ContentAudio {
    private static final Logger LOG = LoggerFactory.getLogger(ContentAudio.class);
    private static final String CLAIM = """
            UPDATE expression_audio a SET status = 'processing', attempts = attempts + 1, updated_at = now()
            WHERE a.id = (
                SELECT id FROM expression_audio
                WHERE attempts < 3 AND ((status = 'processing' AND attempts = 0)
                    OR (status IN ('processing', 'failed') AND updated_at < now() - interval '2 minutes'))
                ORDER BY updated_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
            )
            RETURNING to_jsonb(a)
            """;

    private final ContentStore store;
    private final ContentPublishing publishing;
    private final ContentTrace trace;
    private final RestClient speech;
    private final String mediaPrefix;
    private final Semaphore workers = new Semaphore(4);
    private final CircuitBreaker breaker = CircuitBreaker.of("speech-transcode", CircuitBreakerConfig.custom()
            .slidingWindowSize(8).minimumNumberOfCalls(4)
            .waitDurationInOpenState(Duration.ofSeconds(20)).build());

    ContentAudio(ContentStore store, ContentPublishing publishing, ContentTrace trace, RestClient.Builder builder,
                 @Value("${content.speech-url}") String speechUrl,
                 @Value("${content.internal-token}") String token,
                 @Value("${content.public-audio-prefix}") String mediaPrefix) {
        this.store = store;
        this.publishing = publishing;
        this.trace = trace;
        this.mediaPrefix = mediaPrefix.endsWith("/") ? mediaPrefix : mediaPrefix + "/";
        var requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
        requests.setReadTimeout(Duration.ofSeconds(15));
        speech = builder.baseUrl(speechUrl).requestFactory(requests)
                .defaultHeader("X-Internal-Token", token).build();
    }

    @Transactional
    ObjectNode attach(UUID expressionId, String source, String speaker) {
        store.lockMutations();
        store.row(EXPRESSION, expressionId);
        return audioView(stage(expressionId, source, speaker, "cms"));
    }

    ObjectNode stage(UUID expressionId, String source, String speaker, String origin) {
        UUID id = ContentText.id();
        store.execute("""
                INSERT INTO expression_audio (id, expression_id, source_key, speaker_label, origin, status, trace_headers)
                VALUES (?, ?, ?, ?, ?, 'processing', ?::jsonb)
                ON CONFLICT (expression_id, source_key) DO NOTHING
                """, id, expressionId, source, speaker, origin, trace.headers().toString());
        return store.required("SELECT to_jsonb(a) FROM expression_audio a WHERE expression_id = ? AND source_key = ?",
                "audio", expressionId, source);
    }

    @Transactional
    ObjectNode review(UUID id, String status) {
        store.lockMutations();
        var current = store.required("""
                SELECT to_jsonb(a) || jsonb_build_object('concept_id', e.concept_id, 'concept_status', c.status)
                FROM expression_audio a JOIN expression e ON e.id = a.expression_id
                JOIN concept c ON c.id = e.concept_id WHERE a.id = ? FOR UPDATE OF a
                """, "audio", id);
        String original = current.path("status").asString();
        if (status.equals(original)) {
            return audioView(current);
        }
        if (!"candidate".equals(original)) {
            throw new ContentProblem(409, "CONFLICT", "Only candidate audio can be reviewed");
        }
        var updated = store.required("""
                UPDATE expression_audio a SET status = ?, updated_at = now() WHERE id = ? RETURNING to_jsonb(a)
                """, "audio", status, id);
        if ("approved".equals(status) && "published".equals(current.path("concept_status").asString())) {
            publishing.conceptChanged(uuid(current, "concept_id"), "audio_changed");
        }
        return audioView(updated);
    }

    ObjectNode queue(String status, String cursor, int limit) {
        UUID after = ContentCms.cursor(cursor);
        var rows = store.query("""
                SELECT to_jsonb(a) FROM expression_audio a WHERE status = ? AND (?::uuid IS NULL OR id > ?)
                ORDER BY id LIMIT ?
                """, status, after, after, limit + 1);
        return ContentCms.page(rows.stream().map(ContentAudio::audioView).toList(), limit);
    }

    @Scheduled(fixedDelay = 500)
    void processQueue() {
        store.execute("""
                UPDATE expression_audio SET status = 'failed'
                WHERE status = 'processing' AND attempts >= 3 AND updated_at < now() - interval '2 minutes'
                """);
        while (workers.tryAcquire()) {
            java.util.Optional<ObjectNode> claimed;
            try {
                claimed = store.first(CLAIM);
            } catch (RuntimeException failure) {
                workers.release();
                throw failure;
            }
            if (claimed.isEmpty()) {
                workers.release();
                return;
            }
            var audio = claimed.get();
            Thread.startVirtualThread(() -> {
                try {
                    trace.withContext("speech transcode", audio.path("trace_headers"), () -> transcode(audio));
                } finally {
                    workers.release();
                }
            });
        }
    }

    private void transcode(ObjectNode audio) {
        UUID id = uuid(audio, "id");
        int attempt = audio.path("attempts").asInt();
        try {
            JsonNode result = breaker.executeSupplier(() -> {
                var request = speech.post().uri("/internal/v1/transcode")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .body(object("source_key", audio.path("source_key")));
                if (MDC.get("request_id") != null) {
                    request.header("X-Request-Id", MDC.get("request_id"));
                }
                return request.retrieve().body(JsonNode.class);
            });
            String key = result == null ? "" : result.path("audio_key").asString();
            int length = result == null ? 0 : result.path("duration_ms").asInt();
            if (key.isBlank() || length < 1) {
                throw new IllegalStateException("Speech returned invalid audio metadata");
            }
            String objectPath = key.startsWith("content-audio/") ? key.substring("content-audio/".length()) : key;
            String url = mediaPrefix + UriUtils.encodePath(objectPath, StandardCharsets.UTF_8);
            store.execute("""
                    UPDATE expression_audio SET status = 'candidate', audio_key = ?, url = ?, duration_ms = ?, updated_at = now()
                    WHERE id = ? AND status = 'processing' AND attempts = ?
                    """, key, url, length, id, attempt);
        } catch (RuntimeException failure) {
            store.execute("""
                    UPDATE expression_audio SET status = 'failed', updated_at = now()
                    WHERE id = ? AND status = 'processing' AND attempts = ?
                    """, id, attempt);
            LOG.warn("Audio transcode attempt {} failed for {} ({})", attempt, id, failure.getClass().getSimpleName());
        }
    }

    private static ObjectNode audioView(JsonNode row) {
        return pick(row, ContentCms.AUDIO_FIELDS);
    }
}
