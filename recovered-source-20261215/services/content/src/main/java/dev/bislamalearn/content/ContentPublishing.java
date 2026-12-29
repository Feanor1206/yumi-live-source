package dev.bislamalearn.content;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static dev.bislamalearn.content.ContentJson.array;
import static dev.bislamalearn.content.ContentJson.object;
import static dev.bislamalearn.content.ContentJson.omitNull;
import static dev.bislamalearn.content.ContentJson.uuid;

@Service
class ContentPublishing {
    private final ContentStore store;
    private final ContentReads reads;
    private final ContentCache cache;
    private final ContentEvents events;

    ContentPublishing(ContentStore store, ContentReads reads, ContentCache cache, ContentEvents events) {
        this.store = store;
        this.reads = reads;
        this.cache = cache;
        this.events = events;
    }

    @Transactional
    ObjectNode publish(UUID lessonId) {
        store.lockMutations();
        return publishLesson(lessonId);
    }

    ObjectNode publishLesson(UUID lessonId) {
        var context = lessonRow(lessonId);
        UUID courseId = uuid(context, "course_id");
        var course = store.row(ContentStore.COURSE, courseId);
        String learner = course.path("learner_lang").asString();
        String target = course.path("target_lang").asString();
        var eligibility = store.query("""
                SELECT jsonb_build_object('id', c.id, 'published', c.status = 'published',
                           'translated', count(DISTINCT e.lang) = 2)
                FROM lesson_item i JOIN concept c ON c.id = i.concept_id
                LEFT JOIN expression e ON e.concept_id = c.id AND e.is_primary AND e.lang IN (?, ?)
                WHERE i.lesson_id = ?
                GROUP BY c.id, c.status, i.position ORDER BY i.position
                """, learner, target, lessonId);

        var errors = new ArrayList<ObjectNode>();
        if (eligibility.size() < 3) {
            errors.add(object("field", "items", "message", "At least three lesson items are required"));
        }
        if ("archived".equals(context.path("status").asString())) {
            errors.add(object("field", "status", "message", "An archived lesson cannot be published"));
        }
        for (var concept : eligibility) {
            if (!concept.path("published").asBoolean() || !concept.path("translated").asBoolean()) {
                errors.add(object("field", concept.path("id").asString(),
                        "message", "A published concept with two primary translations is required"));
            }
        }
        if (!errors.isEmpty()) {
            throw new ContentProblem(409, "LESSON_NOT_PUBLISHABLE", "Lesson is not publishable", array(errors));
        }

        var distractors = selectDistractors(lessonId, courseId);
        var updated = store.required("""
                UPDATE lesson l SET status = 'published', version = version + 1, published_at = now(),
                                    distractor_concept_ids = ?::uuid[]
                WHERE id = ? RETURNING to_jsonb(l)
                """, "lesson", ContentStore.uuidArray(distractors), lessonId);
        int pathVersion = bumpPath(courseId);
        store.increment("bundle_version");
        events.enqueue("content.lesson.published", lessonId, object("lesson_id", lessonId, "course_id", courseId,
                "lesson_version", updated.path("version"), "course_path_version", pathVersion,
                "concept_ids", eligibility.stream().map(row -> uuid(row, "id")).distinct().toList(),
                "published_at", updated.path("published_at")));
        return adminLesson(lessonId);
    }

    int bumpPath(UUID courseId) {
        var updated = store.required("""
                UPDATE course c SET path_version = path_version + 1, updated_at = now()
                WHERE id = ? RETURNING to_jsonb(c)
                """, "course", courseId);
        int version = updated.path("path_version").asInt();
        cache.afterCommit(courseId, version, updated.path("status").asString());
        return version;
    }

    void conceptChanged(UUID conceptId, String reason) {
        store.increment("bundle_version");
        events.enqueue("content.concept.updated", conceptId, object(
                "concept_ids", conceptId != null ? List.of(conceptId) : List.of(), "reason", reason,
                "updated_at", java.time.Instant.now().toString()));
    }

    void importedConceptsChanged(List<UUID> ids) {
        if (ids.isEmpty()) {
            return;
        }
        // Advance the revision once per imported row, but write the total
        // in one update because the rows share a transaction.
        store.increment("bundle_version", ids.size());
        events.enqueueImportedConcepts(ids);
    }

    ObjectNode lessonRow(UUID lessonId) {
        return store.required("""
                SELECT to_jsonb(l) || jsonb_build_object('course_id', u.course_id)
                FROM lesson l JOIN unit u ON u.id = l.unit_id WHERE l.id = ?
                """, "lesson", lessonId);
    }

    ObjectNode adminLesson(UUID lessonId) {
        var current = lessonRow(lessonId);
        var view = omitNull(current, "id", "unit_id", "course_id", "position", "title", "tip_markdown",
                "status", "version", "published_at");
        view.set("items", array(reads.lessonItems(lessonId)));
        return view;
    }

    private List<UUID> selectDistractors(UUID lessonId, UUID courseId) {
        return store.query("""
                WITH current_lesson AS (
                    SELECT DISTINCT c.id, c.kind, c.pos, c.level
                    FROM lesson_item i JOIN concept c ON c.id = i.concept_id WHERE i.lesson_id = ?
                ), candidates AS (
                    SELECT DISTINCT c.id, c.pos, c.level, c.kind
                    FROM concept c JOIN lesson_item i ON i.concept_id = c.id
                    JOIN lesson l ON l.id = i.lesson_id JOIN unit u ON u.id = l.unit_id
                    WHERE u.course_id = ? AND (l.status = 'published' OR l.id = ?)
                      AND c.status = 'published'
                      AND c.kind IN (SELECT kind FROM current_lesson)
                      AND c.id NOT IN (SELECT id FROM current_lesson)
                )
                SELECT jsonb_build_object('id', c.id) FROM candidates c
                WHERE NOT EXISTS (
                    SELECT 1 FROM expression ce JOIN expression le ON le.lang = ce.lang AND le.text_norm = ce.text_norm
                    WHERE ce.concept_id = c.id AND le.concept_id IN (SELECT id FROM current_lesson)
                )
                ORDER BY CASE WHEN abs(c.level - (SELECT avg(level) FROM current_lesson)) > 2 THEN 2
                              WHEN EXISTS (SELECT 1 FROM current_lesson own
                                          WHERE own.kind = c.kind AND own.pos IS NOT DISTINCT FROM c.pos) THEN 0
                              ELSE 1 END,
                         c.id
                LIMIT 40
                """, lessonId, courseId, lessonId).stream().map(row -> uuid(row, "id")).toList();
    }
}
