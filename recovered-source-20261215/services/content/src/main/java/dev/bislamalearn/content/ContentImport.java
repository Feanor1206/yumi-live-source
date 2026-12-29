package dev.bislamalearn.content;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static dev.bislamalearn.content.ContentJson.array;
import static dev.bislamalearn.content.ContentJson.object;
import static dev.bislamalearn.content.ContentJson.omitNull;
import static dev.bislamalearn.content.ContentJson.pick;
import static dev.bislamalearn.content.ContentJson.uuid;
import static dev.bislamalearn.content.ContentStore.CONCEPT;
import static dev.bislamalearn.content.ContentStore.COURSE;
import static dev.bislamalearn.content.ContentStore.EXPRESSION;
import static dev.bislamalearn.content.ContentStore.LESSON;
import static dev.bislamalearn.content.ContentStore.UNIT;
import static dev.bislamalearn.content.ContentStore.uuidArray;

@Service
class ContentImport {
    private static final List<String> ENTITIES = List.of("courses", "units", "lessons", "concepts", "expressions");

    private final ContentStore store;
    private final ContentRecords records;
    private final ContentReads reads;
    private final ContentPublishing publishing;
    private final ContentSchemas schemas;

    ContentImport(ContentStore store, ContentRecords records, ContentReads reads,
                  ContentPublishing publishing, ContentSchemas schemas) {
        this.store = store;
        this.records = records;
        this.reads = reads;
        this.publishing = publishing;
        this.schemas = schemas;
    }

    @Transactional
    ObjectNode importDocument(JsonNode document, boolean dryRun) {
        var errors = schemas.errors("import-format", document);
        if (!errors.isEmpty()) {
            throw invalid(errors);
        }
        store.lockMutations();
        try {
            var result = writeDocument(document, dryRun);
            store.execute("SET CONSTRAINTS ALL IMMEDIATE");
            if (dryRun) {
                TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            }
            return result;
        } catch (ContentProblem problem) {
            if ("IMPORT_INVALID".equals(problem.code)) {
                throw problem;
            }
            if (problem.errors != null) {
                throw invalid(problem.errors);
            }
            throw invalid("/courses", problem.getMessage());
        } catch (DataIntegrityViolationException conflict) {
            throw invalid("/", "Duplicate content or an invalid reference or position");
        }
    }

    private ObjectNode writeDocument(JsonNode document, boolean dryRun) {
        var report = new Report(dryRun);
        if (document.has("orthography_variants")) {
            replaceOrthography(document.path("orthography_variants"));
        }
        var variants = reads.variants();
        var sourceConcepts = documentsByExternal(document.path("concepts"), "/concepts");
        var references = new LinkedHashSet<>(sourceConcepts.keySet());
        sourceConcepts.values().forEach(concept -> concept.path("links").forEach(link -> references.add(link.asString())));
        for (var course : document.path("courses")) {
            for (var unit : course.path("units")) {
                for (var lesson : unit.path("lessons")) {
                    lesson.path("items").forEach(item -> references.add(item.path("concept").asString()));
                }
            }
        }
        var oldConcepts = fetchExternal(CONCEPT, references);
        var resolved = new LinkedHashMap<>(oldConcepts);
        var updates = new ArrayList<ObjectNode>();
        var changed = new LinkedHashSet<UUID>();
        String now = Instant.now().toString();
        for (var entry : sourceConcepts.entrySet()) {
            var before = oldConcepts.get(entry.getKey());
            rejectArchived(before, "/concepts");
            var row = ContentRecords.concept(id(before), entry.getKey(), entry.getValue(), now);
            if (!same(before, row, "updated_at")) {
                updates.add(row);
                changed.add(uuid(row, "id"));
            }
            resolved.put(entry.getKey(), row);
        }
        store.write(CONCEPT, updates, "id");
        writeExpressions(sourceConcepts, resolved, variants, report, changed);
        writeLinks(sourceConcepts, resolved, changed);
        var publishedChanges = new ArrayList<UUID>();
        for (String external : sourceConcepts.keySet()) {
            var before = oldConcepts.get(external);
            var after = resolved.get(external);
            UUID id = uuid(after, "id");
            boolean differs = changed.contains(id);
            report.count("concepts", before, differs);
            if (differs && (published(after) || published(before))) {
                publishedChanges.add(id);
            }
        }
        publishing.importedConceptsChanged(publishedChanges);

        var rePublish = new LinkedHashSet<UUID>();
        var pathUpdates = new LinkedHashSet<UUID>();
        var seenUnits = new HashSet<String>();
        var seenLessons = new HashSet<String>();
        for (var course : documentsByExternal(document.path("courses"), "/courses").values()) {
            writeCourse(course, resolved, report, seenUnits, seenLessons, rePublish, pathUpdates);
        }

        if (!changed.isEmpty()) {
            store.query("""
                    SELECT jsonb_build_object('id', l.id) FROM lesson l
                    WHERE l.status = 'published' AND EXISTS (
                        SELECT 1 FROM lesson_item i WHERE i.lesson_id = l.id AND i.concept_id = ANY (?::uuid[])
                    )
                    ORDER BY l.id
                    """, uuidArray(changed)).forEach(row -> rePublish.add(uuid(row, "id")));
        }
        rePublish.forEach(publishing::publishLesson);
        pathUpdates.forEach(publishing::bumpPath);
        return report.result;
    }

    private void writeExpressions(Map<String, JsonNode> source, Map<String, ObjectNode> resolved,
                                  Map<String, String> variants, Report report, Set<UUID> changed) {
        var ids = source.keySet().stream().map(external -> uuid(resolved.get(external), "id")).toList();
        var old = new HashMap<UUID, Map<String, ObjectNode>>();
        for (var row : records.expressions(ids)) {
            old.computeIfAbsent(uuid(row, "concept_id"), ignored -> new HashMap<>())
                    .put(expressionKey(row), row);
        }
        var updated = new ArrayList<ObjectNode>();
        var deleted = new ArrayList<UUID>();
        var demoted = new ArrayList<UUID>();
        for (var entry : source.entrySet()) {
            UUID conceptId = uuid(resolved.get(entry.getKey()), "id");
            var existing = old.getOrDefault(conceptId, new HashMap<>());
            var primaries = new HashSet<String>();
            var seen = new HashSet<String>();
            for (var expression : entry.getValue().path("expressions")) {
                String key = expressionKey(expression);
                if (!seen.add(key)) {
                    throw invalid("/concepts/expressions", "Duplicate expression language and text");
                }
                var before = existing.remove(key);
                var row = ContentRecords.expression(id(before), conceptId, expression, variants);
                if (row.path("is_primary").asBoolean() && !primaries.add(row.path("lang").asString())) {
                    throw invalid("/concepts/expressions", "Each language can have only one primary expression");
                }
                boolean differs = !same(before, row);
                report.count("expressions", before, differs);
                if (differs) {
                    changed.add(conceptId);
                    updated.add(row);
                    if (before != null && before.path("is_primary").asBoolean() && !row.path("is_primary").asBoolean()) {
                        demoted.add(uuid(row, "id"));
                    }
                }
            }
            if (!existing.isEmpty()) {
                changed.add(conceptId);
                existing.values().forEach(expression -> deleted.add(uuid(expression, "id")));
            }
        }
        if (!deleted.isEmpty()) {
            store.execute("DELETE FROM expression WHERE id = ANY (?::uuid[])", uuidArray(deleted));
        }
        if (!demoted.isEmpty()) {
            store.execute("UPDATE expression SET is_primary = false WHERE id = ANY (?::uuid[])", uuidArray(demoted));
        }
        store.write(EXPRESSION, updated, "id");
    }

    private void writeLinks(Map<String, JsonNode> source, Map<String, ObjectNode> resolved, Set<UUID> changed) {
        var ids = source.keySet().stream().map(external -> uuid(resolved.get(external), "id")).toList();
        var existing = new HashMap<UUID, Set<UUID>>();
        for (var link : store.query("SELECT to_jsonb(k) FROM concept_link k WHERE sentence_id = ANY (?::uuid[])",
                uuidArray(ids))) {
            existing.computeIfAbsent(uuid(link, "sentence_id"), ignored -> new HashSet<>()).add(uuid(link, "word_id"));
        }
        var replaced = new ArrayList<UUID>();
        var inserted = new ArrayList<ObjectNode>();
        for (var entry : source.entrySet()) {
            var concept = resolved.get(entry.getKey());
            UUID conceptId = uuid(concept, "id");
            var links = new LinkedHashSet<UUID>();
            for (var link : entry.getValue().path("links")) {
                var target = referenced(resolved, link.asString(), "/concepts/links");
                if (!"sentence".equals(concept.path("kind").asString()) || !"word".equals(target.path("kind").asString())) {
                    throw invalid("/concepts/links", "Only sentence concepts may link to word concepts");
                }
                if (!links.add(uuid(target, "id"))) {
                    throw invalid("/concepts/links", "Duplicate linked concept");
                }
            }
            if (!links.equals(existing.getOrDefault(conceptId, Set.of()))) {
                replaced.add(conceptId);
                changed.add(conceptId);
                links.forEach(target -> inserted.add(object("sentence_id", conceptId, "word_id", target)));
            }
        }
        if (!replaced.isEmpty()) {
            store.execute("DELETE FROM concept_link WHERE sentence_id = ANY (?::uuid[])", uuidArray(replaced));
            store.write("concept_link", inserted, "sentence_id, word_id");
        }
    }

    private void writeCourse(JsonNode data, Map<String, ObjectNode> concepts, Report report,
                             Set<String> seenUnits, Set<String> seenLessons, Set<UUID> rePublish, Set<UUID> pathUpdates) {
        String external = data.path("external_id").asString();
        var old = externalRow(COURSE, external);
        rejectArchived(old, "/courses");
        UUID courseId = id(old);
        var course = object("id", courseId, "external_id", external, "slug", data.path("slug"),
                "learner_lang", data.path("learner_lang"), "target_lang", data.path("target_lang"),
                "title", data.path("title"), "description", data.get("description"),
                "status", data.path("status").asString("draft"));
        if (course.path("learner_lang").equals(course.path("target_lang"))) {
            throw invalid("/courses", "A course must have two different languages");
        }
        upsert(COURSE, "courses", old, course, report, courseId, pathUpdates);
        for (var unit : data.path("units")) {
            String unitExternal = unit.path("external_id").asString();
            if (!seenUnits.add(unitExternal)) {
                throw invalid("/courses/units", "Duplicate unit external_id");
            }
            var previous = externalRow(UNIT, unitExternal);
            UUID unitId = id(previous);
            if (previous != null && !courseId.equals(uuid(previous, "course_id"))) {
                throw invalid("/courses/units", "An existing unit must stay in its original course");
            }
            var unitRow = object("id", unitId, "external_id", unitExternal, "course_id", courseId,
                    "position", unit.path("position"), "title", unit.path("title"), "description", unit.get("description"));
            upsert(UNIT, "units", previous, unitRow, report, courseId, pathUpdates);
            for (var lesson : unit.path("lessons")) {
                writeLesson(lesson, courseId, unitId, concepts, report, seenLessons, rePublish, pathUpdates);
            }
        }
    }

    private void writeLesson(JsonNode data, UUID courseId, UUID unitId, Map<String, ObjectNode> concepts, Report report,
                             Set<String> seen, Set<UUID> rePublish, Set<UUID> pathUpdates) {
        String external = data.path("external_id").asString();
        if (!seen.add(external)) {
            throw invalid("/courses/units/lessons", "Duplicate lesson external_id");
        }
        var previous = externalRow(LESSON, external);
        rejectArchived(previous, "/courses/units/lessons");
        UUID lessonId = id(previous);
        if (previous != null && !unitId.equals(uuid(previous, "unit_id"))) {
            throw invalid("/courses/units/lessons", "An existing lesson must stay in its original unit");
        }
        String desiredStatus = data.path("status").asString("draft");
        var lesson = object("id", lessonId, "external_id", external, "unit_id", unitId,
                "position", data.path("position"), "title", data.path("title"), "tip_markdown", data.get("tip_markdown"),
                "status", desiredStatus);
        var items = new ArrayList<ObjectNode>();
        for (var item : data.path("items")) {
            var concept = referenced(concepts, item.path("concept").asString(), "/courses/units/lessons/items");
            items.add(object("concept_id", uuid(concept, "id"), "role", item.path("role"), "position", items.size() + 1));
        }
        boolean rowChanged = !same(previous, lesson);
        boolean itemsChanged = !items.equals(reads.lessonItems(lessonId));
        report.count("lessons", previous, rowChanged || itemsChanged);
        if (!rowChanged && !itemsChanged) {
            return;
        }
        if (rowChanged) {
            store.write(LESSON, lesson);
        }
        if (itemsChanged) {
            replaceItems(lessonId, items);
        }
        if ("published".equals(desiredStatus)) {
            rePublish.add(lessonId);
        } else {
            if (published(previous)) {
                store.increment("bundle_version");
                publishing.conceptChanged(null, "orthography_changed");
            }
            pathUpdates.add(courseId);
        }
    }

    void replaceItems(UUID lessonId, List<ObjectNode> items) {
        store.execute("DELETE FROM lesson_item WHERE lesson_id = ?", lessonId);
        var rows = items.stream().map(item -> {
            var row = item.deepCopy();
            row.put("lesson_id", lessonId.toString());
            return row;
        }).toList();
        store.write("lesson_item", rows, "lesson_id, position");
    }

    @Transactional
    List<ObjectNode> replaceVariants(JsonNode input) {
        store.lockMutations();
        replaceOrthography(input);
        return reads.orthography();
    }

    private void replaceOrthography(JsonNode input) {
        var desired = new java.util.TreeMap<String, String>();
        for (var value : input) {
            String variant = ContentRecords.variantToken(value.path("variant").asString(), "variant");
            String canonical = ContentRecords.variantToken(value.path("canonical").asString(), "canonical");
            if (desired.putIfAbsent(variant, canonical) != null) {
                throw ContentProblem.validation("variant", "Duplicate orthography variant");
            }
        }
        if (reads.variants().equals(desired)) {
            return;
        }
        store.execute("DELETE FROM orthography_variant");
        store.write("orthography_variant", desired.entrySet().stream()
                .map(entry -> object("lang", "bi", "variant", entry.getKey(), "canonical", entry.getValue()))
                .toList(), "lang, variant");
        for (var row : store.query("SELECT to_jsonb(e) FROM expression e WHERE lang = 'bi'")) {
            String normalized = ContentText.normalize(row.path("text").asString(), "bi", desired);
            store.execute("UPDATE expression SET text_norm = ?, text_fold = ? WHERE id = ?",
                    normalized, ContentText.fold(normalized), uuid(row, "id"));
        }
        store.increment("orthography_version");
        publishing.conceptChanged(null, "orthography_changed");
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ObjectNode exportCourse(UUID id) {
        var course = store.row(COURSE, id);
        exportable(course);
        var exportUnits = new ArrayList<ObjectNode>();
        for (var unit : store.query("SELECT to_jsonb(u) FROM unit u WHERE course_id = ? ORDER BY position", id)) {
            var exportLessons = new ArrayList<ObjectNode>();
            for (var lesson : store.query("SELECT to_jsonb(l) FROM lesson l WHERE unit_id = ? ORDER BY position", uuid(unit, "id"))) {
                exportable(lesson);
                var exportLesson = omitNull(lesson, "external_id", "position", "title", "tip_markdown", "status");
                exportLesson.set("items", array(store.query("""
                        SELECT jsonb_build_object('concept', c.external_id, 'role', i.role)
                        FROM lesson_item i JOIN concept c ON c.id = i.concept_id
                        WHERE lesson_id = ? ORDER BY position
                        """, uuid(lesson, "id"))));
                exportLessons.add(exportLesson);
            }
            var exportUnit = omitNull(unit, "external_id", "position", "title", "description");
            exportUnit.set("lessons", array(exportLessons));
            exportUnits.add(exportUnit);
        }

        var exportConcepts = new ArrayList<ObjectNode>();
        var conceptRows = store.query("""
                WITH RECURSIVE wanted(id) AS (
                    SELECT i.concept_id FROM lesson_item i JOIN lesson l ON l.id = i.lesson_id
                    JOIN unit u ON u.id = l.unit_id WHERE u.course_id = ?
                    UNION
                    SELECT k.word_id FROM concept_link k JOIN wanted w ON w.id = k.sentence_id
                )
                SELECT to_jsonb(c) || jsonb_build_object('links', COALESCE((
                           SELECT jsonb_agg(w.external_id ORDER BY w.external_id)
                           FROM concept_link k JOIN concept w ON w.id = k.word_id WHERE k.sentence_id = c.id
                       ), '[]'::jsonb))
                FROM concept c JOIN wanted w ON w.id = c.id ORDER BY c.external_id
                """, id);
        var expressions = new HashMap<UUID, List<ObjectNode>>();
        for (var row : records.expressions(conceptRows.stream().map(concept -> uuid(concept, "id")).toList())) {
            expressions.computeIfAbsent(uuid(row, "concept_id"), ignored -> new ArrayList<>())
                    .add(omitNull(row, "lang", "text", "is_primary", "accepted_variants", "tokens", "register", "notes"));
        }
        for (var concept : conceptRows) {
            exportable(concept);
            var item = pick(concept, "external_id", "kind", "level", "tags", "status", "links");
            item.setAll(omitNull(concept, "pos", "gloss_en"));
            item.set("expressions", array(expressions.getOrDefault(uuid(concept, "id"), List.of())));
            exportConcepts.add(item);
        }
        var exportCourse = omitNull(course, "external_id", "slug", "learner_lang", "target_lang", "title", "description", "status");
        exportCourse.set("units", array(exportUnits));
        var document = object("format_version", 1, "orthography_variants", reads.orthography(),
                "concepts", exportConcepts, "courses", List.of(exportCourse));
        if (!schemas.errors("import-format", document).isEmpty()) {
            throw ContentProblem.notFound("schema-compatible course export");
        }
        return document;
    }

    private static void exportable(JsonNode entity) {
        if ("archived".equals(entity.path("status").asString()) || !entity.path("external_id").isString()) {
            throw ContentProblem.notFound("schema-compatible course export");
        }
    }

    private void upsert(String table, String group, ObjectNode before, ObjectNode data, Report report,
                        UUID courseId, Set<UUID> pathUpdates) {
        boolean changed = !same(before, data);
        if (changed) {
            store.write(table, data);
            pathUpdates.add(courseId);
        }
        report.count(group, before, changed);
    }

    private Map<String, ObjectNode> fetchExternal(String table, Collection<String> ids) {
        var result = new HashMap<String, ObjectNode>();
        for (var row : store.query("SELECT to_jsonb(r) FROM " + table
                + " r WHERE r.external_id IN (SELECT jsonb_array_elements_text(?::jsonb))", array(ids).toString())) {
            result.put(row.path("external_id").asString(), row);
        }
        return result;
    }

    private ObjectNode externalRow(String table, String external) {
        return store.first("SELECT to_jsonb(r) FROM " + table + " r WHERE r.external_id = ?", external).orElse(null);
    }

    private static UUID id(ObjectNode before) {
        return before == null ? ContentText.id() : uuid(before, "id");
    }

    private static String expressionKey(JsonNode row) {
        return row.path("lang").asString() + "\u0001" + row.path("text").asString();
    }

    private static boolean same(ObjectNode previous, ObjectNode intended, String... ignored) {
        if (previous == null) {
            return false;
        }
        var skip = Set.of(ignored);
        return intended.properties().stream().allMatch(
                field -> skip.contains(field.getKey()) || field.getValue().equals(previous.path(field.getKey())));
    }

    private static Map<String, JsonNode> documentsByExternal(JsonNode array, String path) {
        var result = new LinkedHashMap<String, JsonNode>();
        for (var item : array) {
            if (result.putIfAbsent(item.path("external_id").asString(), item) != null) {
                throw invalid(path, "Duplicate external_id");
            }
        }
        return result;
    }

    private static ObjectNode referenced(Map<String, ObjectNode> all, String name, String path) {
        ObjectNode object = all.get(name);
        if (object == null) {
            throw invalid(path, "Unknown concept external_id: " + name);
        }
        return object;
    }

    private static boolean published(JsonNode row) {
        return row != null && "published".equals(row.path("status").asString());
    }

    private static void rejectArchived(JsonNode row, String path) {
        if (row != null && "archived".equals(row.path("status").asString())) {
            throw invalid(path, "Archived content cannot be overwritten by this import format");
        }
    }

    private static ContentProblem invalid(String path, String message) {
        return invalid(array(List.of(object("field", path, "message", message))));
    }

    private static ContentProblem invalid(ArrayNode errors) {
        return new ContentProblem(422, "IMPORT_INVALID", "The import document is invalid", errors);
    }

    private static final class Report {
        private final ObjectNode result;

        Report(boolean dryRun) {
            result = object("dry_run", dryRun, "created", counts(), "updated", counts(), "unchanged", counts(),
                    "errors", List.of());
        }

        void count(String name, ObjectNode previous, boolean changed) {
            var totals = (ObjectNode) result.path(previous == null ? "created" : changed ? "updated" : "unchanged");
            totals.put(name, totals.path(name).asInt() + 1);
        }

        private static ObjectNode counts() {
            var values = object();
            ENTITIES.forEach(name -> values.put(name, 0));
            return values;
        }
    }
}
