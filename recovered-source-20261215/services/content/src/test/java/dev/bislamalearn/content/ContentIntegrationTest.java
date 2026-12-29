package dev.bislamalearn.content;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ContentIntegrationTest {
    private static final String INTERNAL = "integration-test-content-token";

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17.12-alpine")
            .withStartupTimeout(Duration.ofSeconds(100));
    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7.2.17-alpine").withExposedPorts(6379);
    @Container
    static final GenericContainer<?> NATS = new GenericContainer<>("nats:2.15.2-alpine")
            .withExposedPorts(4222).withCommand("-js");

    @DynamicPropertySource
    static void dependencies(DynamicPropertyRegistry values) {
        values.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        values.add("spring.datasource.username", POSTGRES::getUsername);
        values.add("spring.datasource.password", POSTGRES::getPassword);
        values.add("spring.data.redis.url", () -> "redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379));
        values.add("content.nats-url", () -> "nats://" + NATS.getHost() + ":" + NATS.getMappedPort(4222));
        values.add("content.internal-token", () -> INTERNAL);
        values.add("management.tracing.export.enabled", () -> false);
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    @Test
    void fixtureRoundTripsAndExposesRealLearningData() throws Exception {
        ensureStream();
        byte[] sample = Files.readAllBytes(Path.of("../../contracts/fixtures/sample-import.json"));

        var dry = result(mvc.perform(post("/v1/admin/import?dry_run=true").with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content(sample))
                .andExpect(status().isOk()).andReturn());
        assertThat(dry.path("dry_run").asBoolean()).isTrue();
        assertThat(dry.path("created").path("courses").asInt()).isEqualTo(2);
        assertThat(result(mvc.perform(get("/v1/courses")).andExpect(status().isOk()).andReturn()).path("items").size())
                .isZero();

        var imported = result(mvc.perform(post("/v1/admin/import").with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content(sample))
                .andExpect(status().isOk()).andReturn());
        assertThat(imported.path("created").path("concepts").asInt()).isEqualTo(13);
        assertThat(imported.path("created").path("lessons").asInt()).isEqualTo(6);

        var course = result(mvc.perform(get("/v1/courses")).andExpect(status().isOk()).andReturn()).path("items").get(0);
        String courseId = course.path("id").asString();
        var pathResponse = mvc.perform(get("/v1/courses/{id}/path", courseId).with(jwt()))
                .andExpect(status().isOk()).andReturn();
        String tag = pathResponse.getResponse().getHeader("ETag");
        var path = result(pathResponse);
        assertThat(path.path("units").get(0).path("lessons").size()).isEqualTo(2);
        mvc.perform(get("/v1/courses/{id}/path", courseId).with(jwt()).header("If-None-Match", tag))
                .andExpect(status().isNotModified());

        String lesson = path.path("units").get(0).path("lessons").get(0).path("id").asString();
        mvc.perform(get("/v1/lessons/{id}", lesson)).andExpect(status().isUnauthorized());
        assertThat(result(mvc.perform(get("/v1/lessons/{id}", lesson).with(jwt()))
                .andExpect(status().isOk()).andReturn()).path("vocabulary").size()).isEqualTo(4);
        mvc.perform(get("/internal/v1/lessons/{id}/bundle", lesson).with(admin()))
                .andExpect(status().isUnauthorized());
        var bundle = result(mvc.perform(get("/internal/v1/lessons/{id}/bundle", lesson)
                        .header("X-Internal-Token", INTERNAL))
                .andExpect(status().isOk()).andReturn());
        assertThat(bundle.path("items").size()).isEqualTo(4);
        assertThat(bundle.path("concepts").size()).isEqualTo(4);
        assertThat(bundle.path("distractor_pool").size()).isGreaterThanOrEqualTo(3);
        var water = dictionary("nuoc", "vi", 1).get(0);
        assertThat(water.path("expressions").toString()).contains("nước", "wota");
        assertThat(dictionary("Nước!", null, 1).get(0)).isEqualTo(water);
        assertThat(dictionary("pikini", "bi", 20).toString()).contains("pikinini");
        var thanks = dictionary("tankyu tumas", "bi", 10);
        assertThat(thanks.get(0).path("expressions").toString()).contains("tankyu tumas");
        assertThat(dictionary(" TANGKYU, tumas! ", "bi", 10)).isEqualTo(thanks);
        var greetings = dictionary("chao", "vi", 20);
        assertThat(greetings.get(0).path("expressions").toString()).contains("halo");
        assertThat(greetings.get(1).path("expressions").toString()).contains("gud moning");
        assertThat(dictionary("chao", "vi", 1).get(0)).isEqualTo(greetings.get(0));
        assertThat(dictionary("%", "vi", 20).size()).isZero();

        var exported = mvc.perform(get("/v1/admin/export").with(admin()).param("course_id", courseId))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        var report = result(mvc.perform(post("/v1/admin/import").with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content(exported))
                .andExpect(status().isOk()).andReturn());
        report.path("created").values().forEach(value -> assertThat(value.asInt()).isZero());
        report.path("updated").values().forEach(value -> assertThat(value.asInt()).isZero());
        assertThat(report.path("unchanged").path("courses").asInt()).isEqualTo(1);
    }

    private static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor admin() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_admin"));
    }

    private JsonNode result(MvcResult response) {
        return json.readTree(response.getResponse().getContentAsByteArray());
    }

    private JsonNode dictionary(String query, String lang, int limit) throws Exception {
        var request = get("/v1/dictionary").param("q", query).param("limit", Integer.toString(limit));
        if (lang != null) {
            request.param("lang", lang);
        }
        return result(mvc.perform(request).andExpect(status().isOk()).andReturn()).path("items");
    }

    private static void ensureStream() throws Exception {
        try (var connection = io.nats.client.Nats.connect("nats://" + NATS.getHost() + ":" + NATS.getMappedPort(4222))) {
            connection.jetStreamManagement().addStream(io.nats.client.api.StreamConfiguration.builder()
                    .name("EVENTS").subjects("evt.>").build());
        }
    }
}
