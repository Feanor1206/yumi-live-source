package dev.bislamalearn.content;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static dev.bislamalearn.content.ContentJson.object;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ContentSchemasTest {
    private static final Path CONTRACTS = Path.of("../../contracts");

    @Test
    void runtimeCopiesMatchTheSharedContracts() throws Exception {
        var files = Map.of(
                "common.openapi.yaml", "openapi/common.yaml",
                "content.openapi.yaml", "openapi/content.yaml",
                "import-format.schema.json", "fixtures/import-format.schema.json",
                "envelope.schema.json", "events/envelope.schema.json",
                "content.lesson.published.v1.schema.json", "events/content.lesson.published.v1.schema.json",
                "content.concept.updated.v1.schema.json", "events/content.concept.updated.v1.schema.json",
                "contribution.reviewed.v1.schema.json", "events/contribution.reviewed.v1.schema.json");
        for (var entry : files.entrySet()) {
            try (var embedded = ContentSchemas.class.getResourceAsStream("/schemas/" + entry.getKey())) {
                assertThat(embedded).isNotNull();
                String packaged = new String(embedded.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
                assertThat(packaged.replace("\r\n", "\n"))
                        .isEqualTo(Files.readString(CONTRACTS.resolve(entry.getValue())).replace("\r\n", "\n"));
            }
        }
    }

    @Test
    void validatesImportAndCmsBodyAgainstReferencedSchemas() throws Exception {
        var schemas = new ContentSchemas();
        var sample = new ObjectMapper().readTree(Files.readAllBytes(CONTRACTS.resolve("fixtures/sample-import.json")));
        assertThat(schemas.errors("import-format", sample).isEmpty()).isTrue();
        assertThatThrownBy(() -> schemas.body("adminCreateCourse",
                object("slug", "bad slug", "learner_lang", "bi", "target_lang", "vi", "title", object("vi", "Khóa học"))))
                .isInstanceOf(ContentProblem.class);
        assertThatThrownBy(() -> schemas.body("adminAddExpression", object("lang", "en", "text", "example")))
                .isInstanceOf(ContentProblem.class);
        var valid = object("lang", "bi", "text", "Halo", "is_primary", true);
        assertThat(schemas.body("adminAddExpression", valid)).isSameAs(valid);
    }

    @Test
    void validatesBothPublishedEventTypes() throws Exception {
        var schemas = new ContentSchemas();
        String time = Instant.now().toString();
        var id = ContentText.id();
        var lesson = object("lesson_id", id, "course_id", ContentText.id(), "lesson_version", 1,
                "course_path_version", 1, "concept_ids", List.of(ContentText.id()), "published_at", time);
        var concept = object("concept_ids", List.of(id), "reason", "audio_changed", "updated_at", time);
        assertThat(schemas.errors("content.lesson.published.v1", event("content.lesson.published.v1", lesson, time)).isEmpty()).isTrue();
        assertThat(schemas.errors("content.concept.updated.v1", event("content.concept.updated.v1", concept, time)).isEmpty()).isTrue();
        concept.put("reason", "unsupported");
        assertThat(schemas.errors("content.concept.updated.v1", event("content.concept.updated.v1", concept, time)).size()).isPositive();
    }

    private static tools.jackson.databind.JsonNode event(String type, tools.jackson.databind.JsonNode data, String time) {
        return object("specversion", "1.0", "source", "content", "id", ContentText.id(), "type", type,
                "time", time, "datacontenttype", "application/json", "data", data);
    }
}
