package dev.bislamalearn.content;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static dev.bislamalearn.content.ContentJson.array;
import static dev.bislamalearn.content.ContentJson.object;
import static dev.bislamalearn.content.ContentJson.omitNull;
import static dev.bislamalearn.content.ContentJson.pick;
import static dev.bislamalearn.content.ContentJson.uuid;
import static dev.bislamalearn.content.ContentStore.uuidArray;

@Service
class ContentReads {
    private static final String CONCEPT_ROWS = """
            SELECT jsonb_build_object('concept_id', c.id, 'kind', c.kind, 'pos', c.pos,
                       'level', c.level, 'gloss_en', c.gloss_en, 'image_url', c.image_key,
                       'linked_concept_ids', COALESCE((
                           SELECT jsonb_agg(k.word_id ORDER BY k.word_id)
                           FROM concept_link k JOIN concept w ON w.id = k.word_id
                           WHERE k.sentence_id = c.id AND w.status = 'published'), '[]'::jsonb),
                       'expressions', COALESCE((
                           SELECT jsonb_agg(jsonb_build_object('expression_id', e.id, 'lang', e.lang,
                                      'text', e.text, 'is_primary', e.is_primary, 'accepted_variants', e.accepted_variants,
                                      'tokens', e.tokens, 'audio', COALESCE((
                                          SELECT jsonb_agg(jsonb_build_object('audio_id', a.id,
                                                      'url', a.url, 'duration_ms', a.duration_ms) ORDER BY a.id)
                                          FROM expression_audio a
                                          WHERE a.expression_id = e.id AND a.status = 'approved'
                                      ), '[]'::jsonb)) ORDER BY e.lang, e.is_primary DESC, e.id)
                           FROM expression e WHERE e.concept_id = c.id), '[]'::jsonb))
            FROM concept c
            """;
    private static final String PUBLISHED_CONCEPTS = CONCEPT_ROWS + """
            WHERE c.status = 'published' AND (
                c.id = ANY (?::uuid[]) OR (? AND c.id IN (
                    SELECT word_id FROM concept_link WHERE sentence_id = ANY (?::uuid[])
                ))
            )
            """;
    private static final String DICTIONARY = """
            WITH term(lang, query, prefix) AS (VALUES ('bi', ?::text, ?::text), ('vi', ?::text, ?::text)),
            matches AS (
                SELECT e.concept_id AS id,
                       bool_or(e.text_fold LIKE t.prefix ESCAPE '!') AS starts,
                       max(similarity(e.text_fold, t.query)) AS score
                FROM term t JOIN expression e ON e.lang = t.lang
                JOIN concept c ON c.id = e.concept_id AND c.status = 'published'
                WHERE t.query <> '' AND (e.text_fold LIKE t.prefix ESCAPE '!' OR e.text_fold % t.query)
                GROUP BY e.concept_id
                ORDER BY starts DESC, score DESC, id LIMIT ?
            )
            """ + CONCEPT_ROWS + """
            JOIN matches m ON m.id = c.id
            ORDER BY m.starts DESC, m.score DESC, m.id
            """;
    private static final String PUBLISHED_LESSON = """
            SELECT to_jsonb(l) || jsonb_build_object('course_id', c.id,
                       'course', jsonb_build_object('id', c.id, 'learner_lang', c.learner_lang, 'target_lang', c.target_lang),
                       'orthography_version', (SELECT value FROM content_meta WHERE key = 'orthography_version'),
                       'bundle_version', (SELECT value FROM content_meta WHERE key = 'bundle_version'))
            FROM lesson l JOIN unit u ON u.id = l.unit_id JOIN course c ON c.id = u.course_id
            WHERE l.id = ? AND l.status = 'published' AND c.status = 'published'
            """;
    private static final String COURSE_PATH = """
            SELECT to_jsonb(c) || jsonb_build_object('units', COALESCE((
                SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', u.id, 'position', u.position,
                    'title', u.title, 'description', u.description, 'lessons', (
                       SELECT jsonb_agg(jsonb_build_object('id', l.id, 'position', l.position, 'title', l.title,
                                                'has_tip', COALESCE(l.tip_markdown <> '{}'::jsonb, false),
                                                'concept_count', (SELECT count(*) FROM lesson_item i WHERE i.lesson_id = l.id))
                                        ORDER BY l.position)
                       FROM lesson l WHERE l.unit_id = u.id AND l.status = 'published'))) ORDER BY u.position)
                FROM unit u WHERE u.course_id = c.id AND EXISTS (
                    SELECT 1 FROM lesson l WHERE l.unit_id = u.id AND l.status = 'published')
            ), '[]'::jsonb))
            FROM course c WHERE c.id = ? AND c.status = 'published'
            """;

    private final ContentStore store;
    private final ContentCache cache;
    private final EntityManager entities;

    ContentReads(ContentStore store, ContentCache cache, EntityManager entities) {
        this.store = store;
        this.cache = cache;
        this.entities = entities;
    }

    @Transactional(readOnly = true)
    List<ObjectNode> courses(boolean admin) {
        String query = "SELECT c FROM CourseRow c " + (admin ? "" : "WHERE c.status = 'published' ") + "ORDER BY c.slug";
        return entities.createQuery(query, CourseRow.class).getResultList().stream().map(CourseRow::view).toList();
    }

    static ObjectNode courseView(JsonNode row) {
        return omitNull(row, "id", "slug", "learner_lang", "target_lang", "title", "description", "status");
    }

    int pathVersion(UUID courseId) {
        String value = cache.get("cnt:pathv:" + courseId).orElse(null);
        if (value != null) {
            String[] versionAndStatus = value.split(":", 2);
            if (!"published".equals(versionAndStatus[1])) {
                throw ContentProblem.notFound("course");
            }
            return Integer.parseInt(versionAndStatus[0]);
        }
        var row = store.row(ContentStore.COURSE, courseId);
        String status = row.path("status").asString();
        int version = row.path("path_version").asInt();
        cache.pathVersion(courseId, version, status);
        if (!"published".equals(status)) {
            throw ContentProblem.notFound("course");
        }
        return version;
    }

    ObjectNode coursePath(UUID id, int version) {
        return cache.object("cnt:path:" + id + ":" + version).orElseGet(() -> {
            var data = store.required(COURSE_PATH, "course", id);
            int snapshot = data.path("path_version").asInt();
            var result = object("course", courseView(data), "version", snapshot, "units", data.path("units"));
            cache.put("cnt:path:" + id + ":" + snapshot, result);
            cache.pathVersion(id, snapshot, "published");
            return result;
        });
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ObjectNode lesson(UUID id) {
        var lesson = store.required(PUBLISHED_LESSON, "lesson", id);
        var newIds = lessonItems(id).stream().filter(item -> "new".equals(item.path("role").asString()))
                .map(item -> uuid(item, "concept_id")).distinct().toList();
        var result = omitNull(lesson, "id", "course_id", "unit_id", "title", "tip_markdown", "version");
        result.set("vocabulary", array(concepts(newIds)));
        return result;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ObjectNode bundle(UUID id) {
        var lesson = store.required(PUBLISHED_LESSON, "lesson", id);
        int version = lesson.path("version").asInt();
        String key = "cnt:bundle:" + id + ":" + version + ":" + lesson.path("orthography_version").asLong()
                + ":" + lesson.path("bundle_version").asLong();
        return cache.object(key).orElseGet(() -> {
            var items = lessonItems(id);
            var mainIds = new LinkedHashSet<UUID>();
            items.forEach(item -> mainIds.add(uuid(item, "concept_id")));
            var distractorIds = new LinkedHashSet<>(ContentJson.ids(lesson.path("distractor_concept_ids")));
            var allIds = new LinkedHashSet<>(mainIds);
            allIds.addAll(distractorIds);
            var rows = conceptMap(allIds, true);
            rows.keySet().stream().filter(candidate -> !allIds.contains(candidate)).sorted().forEach(distractorIds::add);
            distractorIds.removeAll(mainIds);
            var main = ordered(mainIds, rows, 30);
            var distractors = ordered(distractorIds, rows, 60);
            var available = new LinkedHashSet<UUID>();
            main.forEach(row -> available.add(uuid(row, "concept_id")));
            distractors.forEach(row -> available.add(uuid(row, "concept_id")));
            for (var row : rows.values()) {
                row.set("linked_concept_ids", array(ContentJson.ids(row.path("linked_concept_ids")).stream()
                        .filter(available::contains).toList()));
            }
            var publicItems = items.stream().filter(item -> available.contains(uuid(item, "concept_id"))).toList();
            var result = object("lesson_id", id, "lesson_version", version, "course", lesson.path("course"),
                    "items", publicItems, "concepts", main, "distractor_pool", distractors,
                    "orthography_variants", orthography());
            cache.put(key, result);
            return result;
        });
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ObjectNode batch(UUID courseId, List<UUID> conceptIds, boolean distractors) {
        var course = store.required("SELECT to_jsonb(c) FROM course c WHERE c.id = ? AND c.status = 'published'",
                "course", courseId);
        List<UUID> poolIds = distractors ? store.query("""
                SELECT jsonb_build_object('id', c.id) FROM concept c WHERE c.status = 'published'
                AND c.id <> ALL (?::uuid[]) AND EXISTS (
                    SELECT 1 FROM lesson_item i JOIN lesson l ON l.id = i.lesson_id JOIN unit u ON u.id = l.unit_id
                    WHERE i.concept_id = c.id AND u.course_id = ? AND l.status = 'published'
                )
                ORDER BY c.id LIMIT 40
                """, uuidArray(conceptIds), courseId).stream().map(row -> uuid(row, "id")).toList() : List.of();
        var combined = new LinkedHashSet<>(conceptIds);
        combined.addAll(poolIds);
        var entries = conceptMap(combined, false);
        return object("course", pick(course, "id", "learner_lang", "target_lang"),
                "concepts", ordered(conceptIds, entries, 100), "distractor_pool", ordered(poolIds, entries, 40),
                "orthography_variants", orthography());
    }

    List<ObjectNode> concepts(Collection<UUID> ids) {
        return ordered(ids, conceptMap(ids, false), 100);
    }

    List<ObjectNode> lessonItems(UUID lessonId) {
        return store.query("""
                SELECT jsonb_build_object('concept_id', i.concept_id, 'role', i.role, 'position', i.position)
                FROM lesson_item i WHERE i.lesson_id = ? ORDER BY i.position
                """, lessonId);
    }

    List<ObjectNode> orthography() {
        return store.query("SELECT to_jsonb(v) FROM orthography_variant v ORDER BY variant");
    }

    Map<String, String> variants() {
        return variantMap(orthography());
    }

    private static Map<String, String> variantMap(List<ObjectNode> rows) {
        var map = new HashMap<String, String>();
        for (var variant : rows) {
            map.put(variant.path("variant").asString(), variant.path("canonical").asString());
        }
        return map;
    }

    @Transactional(readOnly = true)
    List<ObjectNode> search(String query, String lang, int limit) {
        String normalized = ContentText.normalize(query);
        if (normalized.isEmpty()) {
            return List.of();
        }
        String vi = ContentText.fold(normalized);
        String bi = "";
        if (!"vi".equals(lang)) {
            // Normalization leaves one ASCII space between tokens.
            var variants = variantMap(store.query("""
                    SELECT to_jsonb(v) FROM orthography_variant v
                    WHERE v.lang = 'bi' AND v.variant = ANY(string_to_array(?::text, ' '))
                    """, normalized));
            String canonical = ContentText.applyVariants(normalized, variants);
            bi = canonical.equals(normalized) ? vi : ContentText.fold(canonical);
        }
        if ("bi".equals(lang)) {
            vi = "";
        }
        if (bi.isBlank() && vi.isBlank()) {
            return List.of();
        }
        return store.query(DICTIONARY, bi, prefix(bi), vi, prefix(vi), limit);
    }

    List<ObjectNode> sample(String lang, String kind, UUID afterId, int limit) {
        return store.query("""
                SELECT jsonb_build_object('expression_id', e.id, 'concept_id', c.id, 'lang', e.lang,
                           'text', e.text, 'kind', c.kind)
                FROM expression e JOIN concept c ON e.concept_id = c.id
                WHERE c.status = 'published' AND e.lang = ?
                    AND (?::text IS NULL OR c.kind = ?) AND (?::uuid IS NULL OR e.id > ?)
                ORDER BY e.id LIMIT ?
                """, lang, kind, kind, afterId, afterId, limit);
    }

    static String prefix(String text) {
        return text.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }

    private Map<UUID, ObjectNode> conceptMap(Collection<UUID> ids, boolean linked) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        String selected = uuidArray(ids);
        var result = new HashMap<UUID, ObjectNode>();
        for (var concept : store.query(PUBLISHED_CONCEPTS, selected, linked, selected)) {
            result.put(uuid(concept, "concept_id"), concept);
        }
        return result;
    }

    private static List<ObjectNode> ordered(Collection<UUID> ids, Map<UUID, ObjectNode> concepts, int cap) {
        var result = new ArrayList<ObjectNode>();
        for (var id : new LinkedHashSet<>(ids)) {
            if (result.size() == cap) {
                break;
            }
            var concept = concepts.get(id);
            if (concept != null) {
                result.add(concept);
            }
        }
        return result;
    }
}
