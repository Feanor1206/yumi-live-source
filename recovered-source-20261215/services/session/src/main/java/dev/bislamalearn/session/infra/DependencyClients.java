package dev.bislamalearn.session.infra;

import dev.bislamalearn.session.config.SessionSettings;
import dev.bislamalearn.session.domain.SessionFault;
import dev.bislamalearn.session.domain.SessionModels.Pronunciation;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.micrometer.core.instrument.MeterRegistry;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.HttpClientErrorException;

import static dev.bislamalearn.session.domain.LearningContent.*;

@Component
public class DependencyClients {
    private static final Logger LOG = LoggerFactory.getLogger(DependencyClients.class);

    private final RestClient content;
    private final RestClient learner;
    private final RestClient speech;
    private final CircuitBreaker contentCircuit = breaker("content");
    private final CircuitBreaker learnerCircuit = breaker("learner");
    private final CircuitBreaker speechCircuit = breaker("speech");
    private final MeterRegistry metrics;

    public DependencyClients(SessionSettings settings, RestClient.Builder builder, MeterRegistry metrics) {
        this.content = client(builder, settings.contentBaseUrl(), settings.internalApiToken(), Duration.ofMillis(800));
        this.learner = client(builder, settings.learnerBaseUrl(), settings.internalApiToken(), Duration.ofMillis(500));
        this.speech = client(builder, settings.speechBaseUrl(), settings.internalApiToken(), Duration.ofSeconds(4));
        this.metrics = metrics;
    }

    public Bundle lesson(UUID lessonId) {
        try {
            return contentCircuit.executeSupplier(() -> required(content.get().uri("/internal/v1/lessons/{id}/bundle", lessonId)
                    .retrieve().body(Bundle.class)));
        } catch (HttpClientErrorException.NotFound missing) {
            throw SessionFault.notFound();
        } catch (RuntimeException failure) {
            degraded("content", failure);
            throw SessionFault.contentUnavailable();
        }
    }

    public Bundle concepts(UUID courseId, List<UUID> ids) {
        return fallback("content", contentCircuit, () -> required(content.post().uri("/internal/v1/concepts/batch")
                .body(Map.of("course_id", courseId, "concept_ids", ids, "include_distractors", true))
                .retrieve().body(Bundle.class)), null);
    }

    public Selection select(UUID userId, UUID courseId, String kind, List<UUID> newConcepts, int reviewLimit) {
        return fallback("learner", learnerCircuit, () -> required(learner.post().uri("/internal/v1/select")
                .body(Map.of("user_id", userId, "course_id", courseId, "kind", kind,
                        "new_concept_ids", newConcepts.stream().limit(50).toList(),
                        "max_reviews", reviewLimit, "include_predictions", true))
                .retrieve().body(Selection.class)), Selection.EMPTY);
    }

    public Pronunciation assess(String audioKey, String lang, List<String> accepted) {
        return fallback("speech", speechCircuit, () -> {
            Pronunciation assessment = required(speech.post().uri("/internal/v1/assess")
                    .body(Map.of("audio_key", audioKey, "lang", lang, "expected_texts", accepted.stream().limit(20).toList()))
                    .retrieve().body(Pronunciation.class));
            if (!Double.isFinite(assessment.score()) || assessment.score() < 0 || assessment.score() > 1
                    || assessment.transcript() == null) {
                throw new IllegalStateException("Assessment is invalid");
            }
            return assessment;
        }, null);
    }

    private <T> T fallback(String dependency, CircuitBreaker circuit, Supplier<T> call, T fallback) {
        try {
            return circuit.executeSupplier(call);
        } catch (RuntimeException failure) {
            degraded(dependency, failure);
            return fallback;
        }
    }

    private void degraded(String dependency, RuntimeException failure) {
        metrics.counter("session.degraded", "dep", dependency).increment();
        LOG.warn("Session dependency {} unavailable ({})", dependency, failure.getClass().getSimpleName());
    }

    private static <T> T required(T body) {
        if (body == null) {
            throw new IllegalStateException("Dependency returned an empty body");
        }
        return body;
    }

    private static CircuitBreaker breaker(String name) {
        var configuration = CircuitBreakerConfig.custom().failureRateThreshold(50)
                .slidingWindowSize(20).minimumNumberOfCalls(20).waitDurationInOpenState(Duration.ofSeconds(10))
                .ignoreExceptions(HttpClientErrorException.NotFound.class).build();
        return CircuitBreaker.of(name, configuration);
    }

    private static RestClient client(RestClient.Builder builder, URI base, String token, Duration timeout) {
        // The Python services accept plain HTTP/1.1 on the Compose network.
        var transport = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(timeout).build();
        var factory = new JdkClientHttpRequestFactory(transport);
        factory.setReadTimeout(timeout);
        return builder.clone().baseUrl(base.toString()).requestFactory(factory)
                .defaultHeader("X-Internal-Token", token)
                .requestInterceptor((request, body, execution) -> {
                    String id = MDC.get("request_id");
                    if (id != null) {
                        request.getHeaders().set("X-Request-Id", id);
                    }
                    return execution.execute(request, body);
                }).build();
    }
}
