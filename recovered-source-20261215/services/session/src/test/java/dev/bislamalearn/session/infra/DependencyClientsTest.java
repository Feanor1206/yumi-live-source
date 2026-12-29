package dev.bislamalearn.session.infra;

import com.sun.net.httpserver.HttpServer;
import dev.bislamalearn.session.config.SessionSettings;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

class DependencyClientsTest {
    @Test
    void sendsTheFirstCleartextSelectionAsPlainHttpWithAJsonBody() throws Exception {
        var json = new JsonMapper();
        var request = new AtomicReference<Request>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/internal/v1/select", exchange -> {
            try (exchange) {
                var headers = exchange.getRequestHeaders();
                var body = json.readTree(exchange.getRequestBody());
                String upgrade = headers.getFirst("Upgrade");
                request.set(new Request(exchange.getProtocol(), upgrade, headers.getFirst("Content-Type"), body));
                if (upgrade != null) {
                    exchange.sendResponseHeaders(422, -1);
                    return;
                }
                var response = "{\"reviews\":[],\"predictions\":[]}".getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, response.length);
                exchange.getResponseBody().write(response);
            }
        });
        server.start();
        var metrics = new SimpleMeterRegistry();
        try {
            var endpoint = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
            var settings = new SessionSettings(endpoint, endpoint, endpoint, true, 120, 12, 15, 0.3,
                    "test-session", "", "", "", "");
            var client = new DependencyClients(settings, RestClient.builder(), metrics);
            var user = UUID.randomUUID();
            var course = UUID.randomUUID();
            var concept = UUID.randomUUID();

            client.select(user, course, "lesson", List.of(concept), 3);

            assertThat(request.get()).isNotNull();
            assertThat(request.get().protocol()).isEqualTo("HTTP/1.1");
            assertThat(request.get().upgrade()).isNull();
            assertThat(request.get().contentType()).startsWith("application/json");
            assertThat(request.get().body().path("user_id").asString()).isEqualTo(user.toString());
            assertThat(request.get().body().path("course_id").asString()).isEqualTo(course.toString());
            assertThat(request.get().body().path("new_concept_ids").path(0).asString()).isEqualTo(concept.toString());
            assertThat(request.get().body().path("max_reviews").asInt()).isEqualTo(3);
            assertThat(request.get().body().path("include_predictions").asBoolean()).isTrue();
            assertThat(metrics.find("session.degraded").tag("dep", "learner").counter()).isNull();
        } finally {
            server.stop(0);
            metrics.close();
        }
    }

    private record Request(String protocol, String upgrade, String contentType, JsonNode body) {}
}
