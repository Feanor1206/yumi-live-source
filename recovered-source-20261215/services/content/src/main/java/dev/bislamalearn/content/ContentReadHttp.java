package dev.bislamalearn.content;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static dev.bislamalearn.content.ContentJson.withItems;
import static dev.bislamalearn.content.ContentValidation.kind;
import static dev.bislamalearn.content.ContentValidation.language;
import static dev.bislamalearn.content.ContentValidation.range;
import static dev.bislamalearn.content.ContentValidation.text;

@RestController
class ContentReadHttp {
    private final ContentReads reads;
    private final ContentImport importer;
    private final ContentStore store;
    private final ContentCache cache;
    private final ContentNats nats;

    ContentReadHttp(ContentReads reads, ContentImport importer, ContentStore store, ContentCache cache, ContentNats nats) {
        this.reads = reads;
        this.importer = importer;
        this.store = store;
        this.cache = cache;
        this.nats = nats;
    }

    @GetMapping("/healthz")
    ObjectNode health() {
        return ContentJson.object("status", "ok");
    }

    @GetMapping("/readyz")
    ResponseEntity<ObjectNode> readiness() {
        boolean database;
        try {
            database = store.meta("bundle_version") >= 0;
        } catch (RuntimeException unavailable) {
            database = false;
        }
        boolean redis = cache.ready();
        boolean events = nats.ready();
        boolean ready = database && redis && events;
        var checks = ContentJson.object("db", database ? "ok" : "down", "redis", redis ? "ok" : "down",
                "nats", events ? "ok" : "down");
        return ResponseEntity.status(ready ? 200 : 503).body(ContentJson.object("status", ready ? "ok" : "down", "checks", checks));
    }

    @GetMapping("/v1/courses")
    ObjectNode courses() {
        return withItems(reads.courses(false));
    }

    @GetMapping("/v1/courses/{course_id}/path")
    ResponseEntity<ObjectNode> coursePath(@PathVariable("course_id") UUID id, WebRequest request) {
        int version = reads.pathVersion(id);
        if (request.checkNotModified(etag(version))) {
            return ResponseEntity.status(304).eTag(etag(version)).build();
        }
        var body = reads.coursePath(id, version);
        return ResponseEntity.ok().eTag(etag(body.path("version").asInt())).body(body);
    }

    @GetMapping("/v1/lessons/{lesson_id}")
    ObjectNode lesson(@PathVariable("lesson_id") UUID id) {
        return reads.lesson(id);
    }

    @GetMapping("/v1/concepts")
    ObjectNode concepts(@RequestParam List<UUID> ids) {
        range("ids", ids.size(), 1, 100);
        return withItems(reads.concepts(ids));
    }

    @GetMapping("/v1/dictionary")
    ObjectNode dictionary(@RequestParam String q, @RequestParam(required = false) String lang,
                          @RequestParam(defaultValue = "20") int limit) {
        return withItems(reads.search(text("q", q, 1, 100), language(lang, true), range("limit", limit, 1, 50)));
    }

    @GetMapping("/internal/v1/lessons/{lesson_id}/bundle")
    ObjectNode bundle(@PathVariable("lesson_id") UUID id) {
        return reads.bundle(id);
    }

    @PostMapping("/internal/v1/concepts/batch")
    ObjectNode batch(@RequestBody JsonNode body) {
        UUID course = ContentValidation.uuid("course_id", body.get("course_id"));
        JsonNode ids = body.path("concept_ids");
        if (!ids.isArray()) {
            throw ContentProblem.validation("concept_ids", "An array of concept IDs is required");
        }
        range("concept_ids", ids.size(), 0, 100);
        var concepts = new ArrayList<UUID>();
        ids.forEach(id -> concepts.add(ContentValidation.uuid("concept_ids", id)));
        if (body.has("include_distractors") && !body.get("include_distractors").isBoolean()) {
            throw ContentProblem.validation("include_distractors", "A boolean is required");
        }
        return reads.batch(course, concepts, body.path("include_distractors").asBoolean(true));
    }

    @GetMapping("/internal/v1/expressions/sample")
    ObjectNode sample(@RequestParam String lang, @RequestParam(required = false) String kind,
                      @RequestParam(name = "after_id", required = false) UUID afterId,
                      @RequestParam(defaultValue = "200") int limit) {
        return withItems(reads.sample(language(lang, false), kind(kind, true), afterId, range("limit", limit, 1, 500)));
    }

    @PostMapping("/v1/admin/import")
    ObjectNode importDocument(@RequestBody JsonNode body, @RequestParam(name = "dry_run", defaultValue = "false") boolean dryRun) {
        return importer.importDocument(body, dryRun);
    }

    @GetMapping("/v1/admin/export")
    ObjectNode export(@RequestParam("course_id") UUID id) {
        return importer.exportCourse(id);
    }

    private static String etag(int version) {
        return "\"p" + version + "\"";
    }
}
