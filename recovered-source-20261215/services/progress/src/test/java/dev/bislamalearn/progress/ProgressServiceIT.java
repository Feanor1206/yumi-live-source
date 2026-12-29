package dev.bislamalearn.progress;

import static com.github.tomakehurst.wiremock.client.WireMock.okJson;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.dialect.Dialects;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import dev.bislamalearn.progress.domain.ProgressRules;
import dev.bislamalearn.progress.infra.ProgressEvents;
import io.nats.client.Nats;
import io.nats.client.PublishOptions;
import io.nats.client.api.StreamConfiguration;
import io.nats.client.impl.Headers;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ProgressServiceIT {
    private static final JsonMapper JSON = new JsonMapper();
    private static final Instant NOW = Instant.parse("2026-12-02T16:45:00Z");
    private static final Instant COMPLETED = NOW.minusSeconds(900);
    private static final String TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
    private static final String TRACE = "00-" + TRACE_ID + "-00f067aa0ba902b7-01";
    private static final String WEEK_KEY = "prg:lb:" + ProgressRules.formatWeek(ProgressRules.weekOf(NOW));

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(DockerImageName.parse("postgres:17.12-alpine"))
            .withDatabaseName("progress_db");
    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7.2.17-alpine").withExposedPorts(6379);
    @Container
    static final GenericContainer<?> NATS = new GenericContainer<>("nats:2.15.2-alpine").withCommand("-js").withExposedPorts(4222);

    private static final WireMockServer JWKS = startJwks();
    private static final RSAKey SIGNING_KEY = signingKey();
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();

    @Autowired JdbcClient database;
    @Autowired StringRedisTemplate redis;
    @LocalServerPort int port;

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClock {
        @Bean
        @Primary
        Clock clock() {
            return Clock.fixed(NOW, ZoneOffset.UTC);
        }
    }

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry properties) throws Exception {
        try (var nats = Nats.connect(natsUrl())) {
            var manager = nats.jetStreamManagement();
            manager.addStream(StreamConfiguration.builder().name("EVENTS").subjects("evt.>").build());
            manager.addStream(StreamConfiguration.builder().name("DLQ").subjects("dlq.>").build());
        }
        JWKS.stubFor(WireMock.get(urlEqualTo("/jwks")).willReturn(okJson(JSON.writeValueAsString(
                Map.of("keys", List.of(SIGNING_KEY.toPublicJWK().toJSONObject()))))));
        properties.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        properties.add("spring.datasource.username", POSTGRES::getUsername);
        properties.add("spring.datasource.password", POSTGRES::getPassword);
        properties.add("spring.data.redis.url", () -> "redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379));
        properties.add("progress.nats-url", ProgressServiceIT::natsUrl);
        properties.add("progress.jwks-url", () -> JWKS.baseUrl() + "/jwks");
        properties.add("management.opentelemetry.tracing.export.otlp.enabled", () -> false);
    }

    @AfterAll
    static void closeJwks() {
        JWKS.stop();
    }

    @Test
    void livenessReadinessAndAllReadRoutesFollowTheContractWithoutData() throws Exception {
        assertThat(get("/healthz", null).statusCode()).isEqualTo(200);
        await().atMost(Duration.ofSeconds(8)).untilAsserted(() -> {
            var status = get("/readyz", null);
            assertThat(status.statusCode()).isEqualTo(200);
            assertThat(json(status).path("checks").path("nats").asString()).isEqualTo("ok");
            assertThat(json(status).path("checks").path("redis").asString()).isEqualTo("ok");
            assertThat(json(status).path("checks").path("postgres").asString()).isEqualTo("ok");
        });
        var denied = get("/v1/me/summary", null);
        assertThat(denied.statusCode()).isEqualTo(401);
        assertThat(denied.headers().firstValue("Content-Type").orElseThrow()).startsWith("application/problem+json");
        assertThat(json(denied).path("code").asString()).isEqualTo("UNAUTHENTICATED");
        assertThat(get("/v1/me/summary", bearer(UUID.randomUUID(), "other-app")).statusCode()).isEqualTo(401);

        String token = bearer(UUID.randomUUID(), "bislama-learn");
        JsonNode summary = body("/v1/me/summary", token);
        assertThat(summary.path("xp_total").asInt()).isZero();
        assertThat(summary.path("xp_today").asInt()).isZero();
        assertThat(summary.path("xp_week").asInt()).isZero();
        assertThat(summary.path("streak_current").asInt()).isZero();
        assertThat(summary.path("streak_longest").asInt()).isZero();
        assertThat(summary.path("daily_goal_xp").asInt()).isEqualTo(20);
        assertThat(summary.path("today").asString()).isEqualTo("2026-12-02");
        assertThat(summary.path("timezone").asString()).isEqualTo("Asia/Ho_Chi_Minh");
        var history = body("/v1/me/history?days=3", token).path("items");
        assertThat(history.size()).isEqualTo(3);
        assertThat(history.get(0).path("day").asString()).isEqualTo("2026-11-30");
        assertThat(history.get(2).path("xp").asInt()).isZero();
        assertThat(body("/v1/me/courses/" + UUID.randomUUID() + "/completions", token).path("items").isEmpty()).isTrue();
        assertThat(body("/v1/leaderboards/weekly?week=2025-W20", token).path("me").isNull()).isTrue();
        for (String invalid : List.of("/v1/me/history?days=366", "/v1/me/courses/1-1-1-1-1/completions",
                "/v1/leaderboards/weekly?week=2027-W53", "/v1/leaderboards/weekly?limit=0")) {
            var response = get(invalid, token);
            assertThat(response.statusCode()).isEqualTo(422);
            assertThat(json(response).path("code").asString()).isEqualTo("VALIDATION_FAILED");
        }
    }

    @Test
    void projectsLessonOnceDespiteDuplicateDeliveryAndRestoresRedisFromLedger() throws Exception {
        UUID user = UUID.randomUUID();
        String token = bearer(user, "bislama-learn");
        UUID course = UUID.randomUUID();
        UUID lesson = UUID.randomUUID();
        UUID session = UUID.randomUUID();
        var data = lesson(user, course, lesson, session, COMPLETED);
        UUID id = publish("session", "session.completed.v1", data, COMPLETED);
        UUID duplicateSource = publish("session", "session.completed.v1", data, COMPLETED);
        awaitEvent(id);
        awaitEvent(duplicateSource);

        var summary = body("/v1/me/summary", token);
        assertThat(summary.path("xp_total").asInt()).isEqualTo(15);
        assertThat(summary.path("xp_today").asInt()).isEqualTo(15);
        assertThat(summary.path("streak_current").asInt()).isEqualTo(1);
        assertThat(summary.path("streak_extended_today").asBoolean()).isTrue();
        var completion = body("/v1/me/courses/" + course + "/completions", token).path("items").get(0);
        assertThat(completion.path("lesson_id").asString()).isEqualTo(lesson.toString());
        assertThat(completion.path("times_completed").asInt()).isEqualTo(1);
        assertThat(completion.path("best_accuracy").asDouble()).isEqualTo(1);
        assertThat(completion.path("last_completed_at").asString()).isEqualTo(COMPLETED.toString());

        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(
                body("/v1/leaderboards/weekly?limit=1", token).path("me").path("xp").asInt()).isEqualTo(15));
        await().atMost(Duration.ofSeconds(10)).until(() -> Boolean.TRUE.equals(redis.hasKey(WEEK_KEY)));
        redis.delete(WEEK_KEY);
        assertThat(body("/v1/leaderboards/weekly?limit=1", token).path("me").path("xp").asInt()).isEqualTo(15);
        assertThat(redis.getExpire(WEEK_KEY)).isBetween(1L, Duration.ofDays(21).toSeconds());

        var registry = SchemaRegistry.withDialect(Dialects.getDraft202012(), builder -> builder.schemaIdResolvers(
                resolvers -> resolvers.mapPrefix("https://bislama-learn.dev/schemas/", "classpath:progress-events/")));
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> {
            var messages = database.sql("""
                    SELECT payload::text, headers->>'traceparent' AS traceparent FROM outbox
                    WHERE payload->'data'->>'user_id' = :user AND published_at IS NOT NULL
                    """).param("user", user.toString())
                    .query((row, index) -> Map.entry(JSON.readTree(row.getString("payload")), row.getString("traceparent")))
                    .list();
            assertThat(messages).hasSize(2);
            for (var message : messages) {
                String type = message.getKey().path("type").asString();
                var schema = registry.getSchema(SchemaLocation.of("https://bislama-learn.dev/schemas/" + type + ".schema.json"));
                assertThat(schema.validate(message.getKey())).isEmpty();
                assertThat(UUID.fromString(message.getKey().path("id").asString()).version()).isEqualTo(7);
                assertThat(message.getValue()).contains(TRACE_ID);
            }
        });
    }

    @Test
    void usesNewestIdentityAndSharesDailyContributionCapWithoutExtendingAStreak() throws Exception {
        UUID user = UUID.randomUUID();
        String token = bearer(user, "bislama-learn");
        awaitEvent(publish("identity", "identity.user.updated.v1", profile(user, "Newest name", 50, "updated_at", NOW), NOW));
        awaitEvent(publish("identity", "identity.user.registered.v1",
                profile(user, "Initial name", 20, "registered_at", NOW.minusSeconds(60)), NOW.minusSeconds(60)));
        Instant awardedAt = COMPLETED;
        for (int i = 0; i < 16; i++) {
            publish("contribution", "contribution.reviewed.v1", review(user, "translate", "accepted", awardedAt), awardedAt);
        }
        UUID shortRecord = publish("contribution", "contribution.reviewed.v1", review(user, "record", "accepted", awardedAt), awardedAt);
        awaitEvent(shortRecord);
        UUID rejected = publish("contribution", "contribution.reviewed.v1", review(user, "record", "rejected", awardedAt), awardedAt);
        awaitEvent(rejected);

        // Use a second learner because the first has already hit the voting limit.
        UUID voter = UUID.randomUUID();
        String voterToken = bearer(voter, "bislama-learn");
        var vote = Map.of("voter_id", voter, "vote_id", UUID.randomUUID(), "contribution_id", UUID.randomUUID(),
                "vote", "up", "cast_at", awardedAt.toString());
        awaitEvent(publish("contribution", "contribution.vote.cast.v1", vote, awardedAt));
        assertThat(body("/v1/me/summary", voterToken).path("xp_today").asInt()).isEqualTo(1);
        var summary = body("/v1/me/summary", token);
        assertThat(summary.path("xp_today").asInt()).isEqualTo(50);
        assertThat(summary.path("daily_goal_xp").asInt()).isEqualTo(50);
        assertThat(summary.path("daily_goal_met").asBoolean()).isTrue();
        assertThat(summary.path("streak_current").asInt()).isZero();
        assertThat(summary.path("streak_extended_today").asBoolean()).isFalse();
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> {
            var personal = body("/v1/leaderboards/weekly", token).path("me");
            assertThat(personal.path("display_name").asString()).isEqualTo("Newest name");
            assertThat(personal.path("xp").asInt()).isEqualTo(50);
        });
    }

    @Test
    void deadLettersInvalidMessagesWithoutWritingAnXpLedgerRow() throws Exception {
        UUID id = publish("session", "session.completed.v1", Map.of("user_id", UUID.randomUUID()), COMPLETED);
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> {
            try (var nats = Nats.connect(natsUrl())) {
                assertThat(nats.jetStreamManagement().getStreamInfo("DLQ").getStreamState().getMsgCount()).isPositive();
            }
        });
        assertThat(database.sql("SELECT count(*) FROM processed_events WHERE event_id = :id").param("id", id)
                .query(Integer.class).single()).isZero();
    }

    private static Map<String, Object> lesson(UUID user, UUID course, UUID lesson, UUID session, Instant completed) {
        return Map.ofEntries(Map.entry("user_id", user), Map.entry("course_id", course), Map.entry("lesson_id", lesson),
                Map.entry("session_id", session), Map.entry("kind", "lesson"), Map.entry("correct", 12), Map.entry("almost", 0),
                Map.entry("incorrect", 0), Map.entry("skipped", 0), Map.entry("total_answered", 12), Map.entry("accuracy", 1.0),
                Map.entry("perfect", true), Map.entry("duration_ms", 60_000), Map.entry("started_at", completed.minusSeconds(60).toString()),
                Map.entry("completed_at", completed.toString()), Map.entry("client_tz", "Asia/Ho_Chi_Minh"), Map.entry("xp_preview", 15));
    }

    private static Map<String, Object> profile(UUID user, String name, int goal, String timestamp, Instant at) {
        return Map.of("user_id", user, "display_name", name, "timezone", "Asia/Ho_Chi_Minh", "ui_lang", "vi",
                "daily_goal_xp", goal, "roles", List.of("learner"), timestamp, at.toString());
    }

    private static Map<String, Object> review(UUID user, String type, String status, Instant at) {
        Map<String, Object> data = new LinkedHashMap<>(Map.of("contribution_id", UUID.randomUUID(), "user_id", user, "type", type,
                "status", status, "lang", "vi", "prompt_id", UUID.randomUUID(), "prompt_lang", "bi", "decided_by", "reviewer", "decided_at", at.toString()));
        data.put("prompt_expression_id", null);
        data.put("audio_key", null);
        return data;
    }

    private void awaitEvent(UUID id) {
        await().atMost(Duration.ofSeconds(12)).untilAsserted(() -> assertThat(
                database.sql("SELECT count(*) FROM processed_events WHERE event_id = :id").param("id", id)
                        .query(Integer.class).single()).isEqualTo(1));
    }

    private static UUID publish(String source, String type, Map<String, ?> data, Instant at) throws Exception {
        UUID id = ProgressEvents.newId(at);
        var event = Map.of("specversion", "1.0", "id", id, "type", type, "source", source, "time", at.toString(),
                "datacontenttype", "application/json", "data", data);
        try (var nats = Nats.connect(natsUrl())) {
            nats.jetStream().publish("evt." + type.substring(0, type.lastIndexOf('.')),
                    new Headers().add("ce-type", type).add("traceparent", TRACE), JSON.writeValueAsBytes(event),
                    PublishOptions.builder().messageId(id.toString()).build());
        }
        return id;
    }

    private static String natsUrl() {
        return "nats://" + NATS.getHost() + ":" + NATS.getMappedPort(4222);
    }

    private HttpResponse<String> get(String route, String token) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + route)).timeout(Duration.ofSeconds(5));
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        return HTTP.send(request.GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode body(String route, String token) throws Exception {
        var response = get(route, token);
        assertThat(response.statusCode()).describedAs("%s returned %s", route, response.body()).isEqualTo(200);
        return json(response);
    }

    private static JsonNode json(HttpResponse<String> response) {
        return JSON.readTree(response.body());
    }

    private static WireMockServer startJwks() {
        var server = new WireMockServer(0);
        server.start();
        return server;
    }

    private static RSAKey signingKey() {
        try {
            return new RSAKeyGenerator(2048).keyID("progress-test-only").generate();
        } catch (Exception failure) {
            throw new IllegalStateException(failure);
        }
    }

    private static String bearer(UUID subject, String audience) throws Exception {
        var claims = new JWTClaimsSet.Builder().subject(subject.toString()).issuer("bislama-learn-identity").audience(audience)
                .expirationTime(Date.from(Instant.now().plusSeconds(300))).build();
        var token = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(SIGNING_KEY.getKeyID()).build(), claims);
        token.sign(new RSASSASigner(SIGNING_KEY));
        return token.serialize();
    }
}
