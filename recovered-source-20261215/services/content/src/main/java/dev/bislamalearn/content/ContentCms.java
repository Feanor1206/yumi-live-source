package dev.bislamalearn.content;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.nio.charset.StandardCharsets;

import static dev.bislamalearn.content.ContentJson.array;
import static dev.bislamalearn.content.ContentJson.object;
import static dev.bislamalearn.content.ContentJson.omitNull;
import static dev.bislamalearn.content.ContentJson.pick;
import static dev.bislamalearn.content.ContentJson.uuid;
import static dev.bislamalearn.content.ContentStore.*;

@Service
class ContentCms {
    private static final String ADMIN_EXPRESSIONS = """
            SELECT to_jsonb(e) || jsonb_build_object('audio', COALESCE((
                SELECT jsonb_agg(jsonb_build_object('id', a.id, 'expression_id', a.expression_id,
                                      'status', a.status, 'url', a.url, 'duration_ms', a.duration_ms,
                                      'speaker_label', a.speaker_label, 'origin', a.origin, 'created_at', a.created_at)
                             ORDER BY a.id)
                FROM expression_audio a WHERE a.expression_id = e.id), '[]'::jsonb))
            FROM expression e
            """;
    private static final String[] CONCEPT_FIELDS = {
            "id", "external_id", "kind", "pos", "level", "gloss_en", "tags", "image_key", "status", "updated_at"
    };
    private static final String[] EXPRESSION_FIELDS = {
            "id", "concept_id", "lang", "text", "is_primary", "accepted_variants", "tokens", "register", "notes", "audio"
    };
    static final String[] AUDIO_FIELDS = {
            "id", "expression_id", "status", "url", "duration_ms", "speaker_label", "origin", "created_at"
    };

    private final ContentStore store;
    private final ContentReads reads;
    private final ContentPublishing publishing;
    private final ContentImport importer;

    ContentCms(ContentStore store, ContentReads reads, ContentPublishing publishing, ContentImport importer) {
        this.store = store;
        this.reads = reads;
        this.publishing = publishing;
        this.importer = importer;
    }

    @Transactional
    ObjectNode createCourse(JsonNode body) {
        store.lockMutations();
        requireLocalizedTitle(body);
        if (body.path("learner_lang").equals(body.path("target_lang"))) {
            throw ContentProblem.validation("target_lang", "Course languages must differ");
        }
        UUID id = ContentText.id();
        var row = pick(body, "slug", "learner_lang", "target_lang", "title", "description");
        initialize(row, id);
        row.put("status", "draft");
        try {
            store.write(COURSE, row);
        } catch (DuplicateKeyException duplicate) {
            throw new ContentProblem(409, "CONFLICT", "The course slug is already in use");
        }
        return ContentReads.courseView(row);
    }

    @Transactional
    ObjectNode updateCourse(UUID id, JsonNode body, Authentication auth) {
        store.lockMutations();
        var before = store.row(COURSE, id);
        if (!hasRole(auth, "native_speaker") && !hasRole(auth, "admin") && (!body.has("status") || body.size() != 1)) {
            throw ContentProblem.forbidden();
        }
        requireLocalizedTitle(body);
        if (body.has("status")) {
            transition(before.path("status").asString(), body.path("status").asString(), auth, 422);
        }
        var patch = pick(body, "title", "description", "status");
        savePatch(COURSE, id, patch);
        if (!patch.isEmpty()) {
            publishing.bumpPath(id);
        }
        return ContentReads.courseView(store.row(COURSE, id));
    }

    @Transactional
    ObjectNode saveUnit(UUID id, UUID parent, JsonNode body) {
        store.lockMutations();
        requireLocalizedTitle(body);
        var row = pick(body, "position", "title", "description");
        UUID course;
        if (id == null) {
            course = parent;
            store.row(COURSE, course);
            id = ContentText.id();
            initialize(row, id);
            row.put("course_id", course.toString());
        } else {
            course = uuid(store.row(UNIT, id), "course_id");
            row.put("id", id.toString());
        }
        saveRow(UNIT, id, parent, row);
        checkPosition();
        publishing.bumpPath(course);
        return omitNull(store.row(UNIT, id), "id", "course_id", "position", "title", "description");
    }

    @Transactional
    ObjectNode saveLesson(UUID id, UUID parent, JsonNode body) {
        store.lockMutations();
        requireLocalizedTitle(body);
        var row = pick(body, "position", "title", "tip_markdown");
        UUID course;
        if (id == null) {
            course = uuid(store.row(UNIT, parent), "course_id");
            id = ContentText.id();
            initialize(row, id);
            row.put("unit_id", parent.toString());
            row.put("status", "draft");
        } else {
            var current = publishing.lessonRow(id);
            ensureEditable(current);
            course = uuid(current, "course_id");
            row.put("id", id.toString());
        }
        saveRow(LESSON, id, parent, row);
        checkPosition();
        publishing.bumpPath(course);
        return publishing.adminLesson(id);
    }

    @Transactional
    ObjectNode replaceItems(UUID lessonId, JsonNode body) {
        store.lockMutations();
        var lesson = publishing.lessonRow(lessonId);
        if (!"draft".equals(lesson.path("status").asString())) {
            throw ContentProblem.validation("items", "Only draft lesson items may be replaced");
        }
        var duplicate = new HashSet<Integer>();
        var items = new ArrayList<ObjectNode>();
        for (var item : body.path("items")) {
            int position = item.path("position").asInt();
            if (!duplicate.add(position)) {
                throw ContentProblem.validation("items", "Lesson positions must be unique");
            }
            UUID concept = uuid(item, "concept_id");
            if (store.first("SELECT to_jsonb(c) FROM concept c WHERE id = ?", concept).isEmpty()) {
                throw ContentProblem.validation("items", "Unknown concept " + concept);
            }
            items.add(pick(item, "concept_id", "role", "position"));
        }
        importer.replaceItems(lessonId, items);
        return publishing.adminLesson(lessonId);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ObjectNode concept(UUID id) {
        var result = pick(store.row(CONCEPT, id), CONCEPT_FIELDS);
        return addConceptRelations(result, id);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ObjectNode concepts(String query, String status, String kind, String missingLang, String cursor, int limit) {
        UUID after = cursor(cursor);
        String term = query == null ? null : ContentText.fold(ContentText.normalize(query, "vi", Map.of()));
        var rows = store.query("""
                SELECT to_jsonb(c) || jsonb_build_object('expressions', COALESCE((
                    SELECT jsonb_agg(a.row ORDER BY a.id)
                    FROM (
                        SELECT e.id, jsonb_build_object('id', e.id, 'concept_id', e.concept_id, 'lang', e.lang,
                            'text', e.text, 'is_primary', e.is_primary, 'accepted_variants', e.accepted_variants,
                            'tokens', e.tokens, 'register', e.register, 'notes', e.notes, 'audio', COALESCE((
                                SELECT jsonb_agg(jsonb_build_object('id', a.id, 'expression_id', a.expression_id,
                                    'status', a.status, 'url', a.url, 'duration_ms', a.duration_ms,
                                    'speaker_label', a.speaker_label, 'origin', a.origin, 'created_at', a.created_at)
                                     ORDER BY a.id) FROM expression_audio a WHERE a.expression_id = e.id), '[]'::jsonb)) AS row
                        FROM expression e WHERE e.concept_id = c.id
                    ) a), '[]'::jsonb), 'linked_concept_ids', COALESCE((
                    SELECT jsonb_agg(k.word_id ORDER BY k.word_id) FROM concept_link k WHERE k.sentence_id = c.id), '[]'::jsonb))
                FROM concept c
                WHERE (?::uuid IS NULL OR c.id > ?) AND (?::text IS NULL OR c.status = ?) AND (?::text IS NULL OR c.kind = ?)
                    AND (?::text IS NULL OR NOT EXISTS (
                        SELECT 1 FROM expression e WHERE e.concept_id = c.id AND e.is_primary AND e.lang = ?))
                    AND (?::text IS NULL OR EXISTS (
                        SELECT 1 FROM expression e WHERE e.concept_id = c.id AND e.text_fold LIKE ? ESCAPE '!'))
                ORDER BY c.id LIMIT ?
                """, after, after, status, status, kind, kind, missingLang, missingLang, term,
                term == null ? null : "%" + ContentReads.prefix(term), limit + 1);
        return page(rows.stream().map(row -> {
            var view = pick(row, CONCEPT_FIELDS);
            view.set("expressions", row.path("expressions"));
            view.set("linked_concept_ids", row.path("linked_concept_ids"));
            return view;
        }).toList(), limit);
    }

    @Transactional
    ObjectNode createConcept(JsonNode body) {
        store.lockMutations();
        UUID id = ContentText.id();
        var source = pick(body, "kind", "pos", "level", "gloss_en", "tags", "image_key");
        var row = ContentRecords.concept(id, external(id), source, Instant.now().toString());
        store.write(CONCEPT, row);
        if (body.has("linked_concept_ids")) {
            writeLinks(id, body.path("kind").asString(), body.path("linked_concept_ids"));
        }
        return concept(id);
    }

    @Transactional
    ObjectNode updateConcept(UUID id, JsonNode body, Authentication auth) {
        store.lockMutations();
        var before = store.row(CONCEPT, id);
        boolean writer = hasRole(auth, "native_speaker") || hasRole(auth, "admin");
        if (!writer && (!body.has("status") || body.size() != 1)) {
            throw ContentProblem.forbidden();
        }
        String priorStatus = before.path("status").asString();
        String desiredStatus = body.path("status").asString(priorStatus);
        transition(priorStatus, desiredStatus, auth, 409);
        var patch = pick(body, "pos", "level", "gloss_en", "tags", "image_key", "status");
        boolean changed = patch.properties().stream().anyMatch(entry -> !entry.getValue().equals(before.get(entry.getKey())));
        if (body.has("linked_concept_ids")) {
            Set<UUID> previous = new HashSet<>(ContentJson.ids(concept(id).path("linked_concept_ids")));
            Set<UUID> desired = new HashSet<>(ContentJson.ids(body.path("linked_concept_ids")));
            if (!desired.equals(previous) || desired.size() != body.path("linked_concept_ids").size()) {
                writeLinks(id, before.path("kind").asString(), body.path("linked_concept_ids"));
                changed = true;
            }
        }
        if (changed) {
            patch.put("updated_at", Instant.now().toString());
            savePatch(CONCEPT, id, patch);
            if ("published".equals(priorStatus) || "published".equals(desiredStatus)) {
                publishing.conceptChanged(id, "archived".equals(desiredStatus) ? "archived" : "updated");
            }
        }
        return concept(id);
    }

    @Transactional
    ObjectNode saveExpression(UUID id, UUID parent, JsonNode body) {
        store.lockMutations();
        var existing = id == null ? null : store.row(EXPRESSION, id);
        UUID conceptId = existing == null ? parent : uuid(existing, "concept_id");
        var concept = store.row(CONCEPT, conceptId);
        ensureEditable(concept);
        var validated = existing == null ? object() : omitNull(existing, "is_primary", "accepted_variants",
                "tokens", "register", "notes");
        validated.setAll(pick(body, "lang", "text", "is_primary", "accepted_variants", "tokens", "register", "notes"));
        UUID expressionId = existing == null ? ContentText.id() : id;
        var expression = ContentRecords.expression(expressionId, conceptId, validated, reads.variants());
        try {
            store.write(EXPRESSION, expression);
        } catch (DuplicateKeyException duplicate) {
            if (existing == null) {
                throw new ContentProblem(409, "CONFLICT", "The expression or primary language already exists");
            }
            throw ContentProblem.validation("text", "The expression or primary language already exists");
        }
        changedExpression(concept);
        return expression(expressionId);
    }

    @Transactional
    void deleteExpression(UUID id) {
        store.lockMutations();
        UUID conceptId = uuid(store.row(EXPRESSION, id), "concept_id");
        var concept = store.row(CONCEPT, conceptId);
        if (!"draft".equals(concept.path("status").asString())) {
            throw new ContentProblem(409, "CONFLICT", "Only draft concepts allow expression deletion");
        }
        store.execute("DELETE FROM expression WHERE id = ?", id);
        changedExpression(concept);
    }

    ObjectNode expression(UUID id) {
        return pick(store.required(ADMIN_EXPRESSIONS + " WHERE e.id = ?", "expression", id), EXPRESSION_FIELDS);
    }

    static ObjectNode page(List<ObjectNode> rows, int limit) {
        var items = rows.subList(0, Math.min(limit, rows.size()));
        String next = rows.size() > limit ? Base64.getUrlEncoder().withoutPadding().encodeToString(
                items.getLast().path("id").asString().getBytes(StandardCharsets.US_ASCII)) : null;
        return object("items", items, "next_cursor", next);
    }

    static UUID cursor(String value) {
        if (value == null) {
            return null;
        }
        try {
            return ContentValidation.uuid("cursor", ContentJson.node(new String(Base64.getUrlDecoder().decode(value),
                    StandardCharsets.US_ASCII)));
        } catch (IllegalArgumentException invalid) {
            throw ContentProblem.validation("cursor", "Invalid cursor");
        }
    }

    private ObjectNode addConceptRelations(ObjectNode result, UUID id) {
        var expressions = store.query(ADMIN_EXPRESSIONS + " WHERE e.concept_id = ? ORDER BY e.id", id);
        result.set("expressions", array(expressions.stream().map(row -> pick(row, EXPRESSION_FIELDS)).toList()));
        var links = store.query("""
                SELECT jsonb_build_object('id', word_id) FROM concept_link WHERE sentence_id = ? ORDER BY word_id
                """, id);
        result.set("linked_concept_ids", array(links.stream().map(link -> uuid(link, "id")).toList()));
        return result;
    }

    private void writeLinks(UUID id, String kind, JsonNode links) {
        if (!links.isEmpty() && !"sentence".equals(kind)) {
            throw ContentProblem.validation("linked_concept_ids", "Only sentences may link to word concepts");
        }
        var rows = new ArrayList<ObjectNode>();
        var seen = new HashSet<UUID>();
        for (var link : links) {
            UUID target = ContentValidation.uuid("linked_concept_ids", link);
            boolean word = store.first("SELECT to_jsonb(c) FROM concept c WHERE id = ? AND kind = 'word'", target).isPresent();
            if (!word || !seen.add(target)) {
                throw ContentProblem.validation("linked_concept_ids", "Each link must identify a distinct word concept");
            }
            rows.add(object("sentence_id", id, "word_id", target));
        }
        store.execute("DELETE FROM concept_link WHERE sentence_id = ?", id);
        store.write("concept_link", rows, "sentence_id, word_id");
    }

    private void changedExpression(JsonNode concept) {
        UUID conceptId = uuid(concept, "id");
        store.execute("UPDATE concept SET updated_at = now() WHERE id = ?", conceptId);
        if ("published".equals(concept.path("status").asString())) {
            publishing.conceptChanged(conceptId, "updated");
        }
    }

    private void savePatch(String table, UUID id, ObjectNode patch) {
        store.patch(table, id, patch);
    }

    private void saveRow(String table, UUID id, UUID parent, ObjectNode row) {
        if (parent == null) {
            row.remove("id");
            store.patch(table, id, row);
        } else {
            store.write(table, row);
        }
    }

    private static void transition(String current, String desired, Authentication auth, int conflictStatus) {
        if (current.equals(desired)) {
            return;
        }
        String role = switch (current + ":" + desired) {
            case "draft:in_review" -> "native_speaker";
            case "in_review:draft", "in_review:published" -> "reviewer";
            case "published:archived" -> "admin";
            default -> throw new ContentProblem(conflictStatus, conflictStatus == 409 ? "INVALID_TRANSITION" : "VALIDATION_FAILED",
                    "The requested content status transition is invalid");
        };
        if (!hasRole(auth, role) && !hasRole(auth, "admin")) {
            throw ContentProblem.forbidden();
        }
    }

    private static boolean hasRole(Authentication auth, String role) {
        return auth.getAuthorities().stream().anyMatch(authority -> authority.getAuthority().equals("ROLE_" + role));
    }

    private static void ensureEditable(JsonNode row) {
        if ("archived".equals(row.path("status").asString())) {
            throw ContentProblem.validation("status", "Archived content cannot be changed");
        }
    }

    private static void initialize(ObjectNode row, UUID id) {
        row.put("id", id.toString());
        row.put("external_id", external(id));
    }

    private static String external(UUID id) {
        return "cms." + id;
    }

    private void checkPosition() {
        store.execute("SET CONSTRAINTS ALL IMMEDIATE");
    }

    private static void requireLocalizedTitle(JsonNode body) {
        if (body.has("title") && !body.path("title").path("vi").isString() && !body.path("title").path("en").isString()) {
            throw ContentProblem.validation("title", "A Vietnamese or English title is required");
        }
    }
}
