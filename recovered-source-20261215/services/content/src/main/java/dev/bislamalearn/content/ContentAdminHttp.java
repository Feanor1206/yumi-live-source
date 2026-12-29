package dev.bislamalearn.content;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.Set;
import java.util.UUID;

import static dev.bislamalearn.content.ContentJson.withItems;
import static dev.bislamalearn.content.ContentValidation.kind;
import static dev.bislamalearn.content.ContentValidation.language;
import static dev.bislamalearn.content.ContentValidation.range;
import static dev.bislamalearn.content.ContentValidation.text;

@RestController
@RequestMapping("/v1/admin")
class ContentAdminHttp {
    private final ContentReads reads;
    private final ContentPublishing publishing;
    private final ContentCms cms;
    private final ContentImport importer;
    private final ContentAudio audio;
    private final ContentSchemas schemas;

    ContentAdminHttp(ContentReads reads, ContentPublishing publishing, ContentCms cms, ContentImport importer,
                     ContentAudio audio, ContentSchemas schemas) {
        this.reads = reads;
        this.publishing = publishing;
        this.cms = cms;
        this.importer = importer;
        this.audio = audio;
        this.schemas = schemas;
    }

    @GetMapping("/courses")
    ObjectNode courses() {
        return withItems(reads.courses(true));
    }

    @PostMapping("/courses")
    ResponseEntity<ObjectNode> createCourse(@RequestBody JsonNode body) {
        return created(cms.createCourse(schemas.body("adminCreateCourse", body)));
    }

    @PatchMapping("/courses/{course_id}")
    ObjectNode updateCourse(@PathVariable("course_id") UUID id, @RequestBody JsonNode body, Authentication auth) {
        return cms.updateCourse(id, schemas.body("adminUpdateCourse", body), auth);
    }

    @PostMapping("/courses/{course_id}/units")
    ResponseEntity<ObjectNode> createUnit(@PathVariable("course_id") UUID courseId, @RequestBody JsonNode body) {
        return created(cms.saveUnit(null, courseId, schemas.body("adminCreateUnit", body)));
    }

    @PatchMapping("/units/{unit_id}")
    ObjectNode updateUnit(@PathVariable("unit_id") UUID id, @RequestBody JsonNode body) {
        return cms.saveUnit(id, null, schemas.body("adminUpdateUnit", body));
    }

    @PostMapping("/units/{unit_id}/lessons")
    ResponseEntity<ObjectNode> createLesson(@PathVariable("unit_id") UUID unitId, @RequestBody JsonNode body) {
        return created(cms.saveLesson(null, unitId, schemas.body("adminCreateLesson", body)));
    }

    @GetMapping("/lessons/{lesson_id}")
    ObjectNode lesson(@PathVariable("lesson_id") UUID lessonId) {
        return publishing.adminLesson(lessonId);
    }

    @PatchMapping("/lessons/{lesson_id}")
    ObjectNode updateLesson(@PathVariable("lesson_id") UUID id, @RequestBody JsonNode body) {
        return cms.saveLesson(id, null, schemas.body("adminUpdateLesson", body));
    }

    @PutMapping("/lessons/{lesson_id}/items")
    ObjectNode replaceItems(@PathVariable("lesson_id") UUID id, @RequestBody JsonNode body) {
        return cms.replaceItems(id, schemas.body("adminReplaceLessonItems", body));
    }

    @PostMapping("/lessons/{lesson_id}/publish")
    ObjectNode publish(@PathVariable("lesson_id") UUID id) {
        return publishing.publish(id);
    }

    @GetMapping("/concepts")
    ObjectNode concepts(@RequestParam(required = false) String q, @RequestParam(required = false) String status,
                        @RequestParam(required = false) String kind,
                        @RequestParam(name = "missing_lang", required = false) String missingLang,
                        @RequestParam(required = false) String cursor, @RequestParam(defaultValue = "20") int limit) {
        return cms.concepts(q == null ? null : text("q", q, 0, 100),
                status == null ? null : ContentValidation.status(status), kind(kind, true),
                language(missingLang, true), cursor, range("limit", limit, 1, 100));
    }

    @PostMapping("/concepts")
    ResponseEntity<ObjectNode> createConcept(@RequestBody JsonNode body) {
        return created(cms.createConcept(schemas.body("adminCreateConcept", body)));
    }

    @GetMapping("/concepts/{concept_id}")
    ObjectNode concept(@PathVariable("concept_id") UUID id) {
        return cms.concept(id);
    }

    @PatchMapping("/concepts/{concept_id}")
    ObjectNode updateConcept(@PathVariable("concept_id") UUID id, @RequestBody JsonNode body, Authentication auth) {
        return cms.updateConcept(id, schemas.body("adminUpdateConcept", body), auth);
    }

    @PostMapping("/concepts/{concept_id}/expressions")
    ResponseEntity<ObjectNode> createExpression(@PathVariable("concept_id") UUID conceptId, @RequestBody JsonNode body) {
        return created(cms.saveExpression(null, conceptId, schemas.body("adminAddExpression", body)));
    }

    @PatchMapping("/expressions/{expression_id}")
    ObjectNode updateExpression(@PathVariable("expression_id") UUID id, @RequestBody JsonNode body) {
        return cms.saveExpression(id, null, schemas.body("adminUpdateExpression", body));
    }

    @DeleteMapping("/expressions/{expression_id}")
    ResponseEntity<Void> deleteExpression(@PathVariable("expression_id") UUID id) {
        cms.deleteExpression(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/expressions/{expression_id}/audio")
    ResponseEntity<ObjectNode> attachAudio(@PathVariable("expression_id") UUID id, @RequestBody JsonNode body) {
        var input = schemas.body("adminAttachAudio", body);
        String source = text("source_key", input.path("source_key").asString(), 1, 300);
        String speaker = input.has("speaker_label") ? input.path("speaker_label").asString() : null;
        return ResponseEntity.accepted().body(audio.attach(id, source, speaker));
    }

    @GetMapping("/audio")
    ObjectNode audio(@RequestParam(defaultValue = "candidate") String status,
                     @RequestParam(required = false) String cursor, @RequestParam(defaultValue = "20") int limit) {
        return audio.queue(ContentValidation.oneOf("status", status, Set.of("processing", "candidate", "approved", "rejected")),
                cursor, range("limit", limit, 1, 100));
    }

    @PatchMapping("/audio/{audio_id}")
    ObjectNode review(@PathVariable("audio_id") UUID id, @RequestBody JsonNode body) {
        return audio.review(id, schemas.body("adminReviewAudio", body).path("status").asString());
    }

    @GetMapping("/orthography-variants")
    ObjectNode variants() {
        return withItems(reads.orthography());
    }

    @PutMapping("/orthography-variants")
    ObjectNode replaceVariants(@RequestBody JsonNode body) {
        return withItems(importer.replaceVariants(schemas.body("adminReplaceOrthographyVariants", body).path("items")));
    }

    private static ResponseEntity<ObjectNode> created(ObjectNode body) {
        return ResponseEntity.status(201).body(body);
    }
}
