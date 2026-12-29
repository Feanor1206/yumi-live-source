package dev.bislamalearn.session.app;

import dev.bislamalearn.session.config.SessionSettings;
import dev.bislamalearn.session.domain.ExerciseFactory;
import dev.bislamalearn.session.domain.ExerciseGrader;
import dev.bislamalearn.session.domain.SessionFault;
import dev.bislamalearn.session.domain.SessionRules;
import dev.bislamalearn.session.infra.BundleCache;
import dev.bislamalearn.session.infra.DependencyClients;
import dev.bislamalearn.session.infra.RedisSessionStore;
import dev.bislamalearn.session.infra.SessionEvents;
import dev.bislamalearn.session.infra.SessionHistory;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

import static dev.bislamalearn.session.domain.LearningContent.*;
import static dev.bislamalearn.session.domain.SessionModels.*;

@Service
public class SessionService {
    private static final int ATTEMPTS = 3;
    private final SessionSettings settings;
    private final BundleCache bundles;
    private final DependencyClients clients;
    private final RedisSessionStore store;
    private final SessionHistory history;
    private final SessionEvents events;
    private final ExerciseFactory exercises;
    private final Duration ttl;

    public SessionService(SessionSettings settings, BundleCache bundles, DependencyClients clients,
                          RedisSessionStore store, SessionHistory history, SessionEvents events) {
        this.settings = settings;
        this.bundles = bundles;
        this.clients = clients;
        this.store = store;
        this.history = history;
        this.events = events;
        this.exercises = new ExerciseFactory(settings.sizeMin(), settings.sizeMax(), settings.reviewShareMax(), new SecureRandom());
        this.ttl = Duration.ofMinutes(settings.ttlMinutes());
    }

    public Session start(UUID userId, UUID courseId, String kind, UUID lessonId, String clientTz,
                         boolean allowListen, boolean allowSpeak) {
        if (!List.of("lesson", "review", "practice").contains(kind) || !ZoneId.getAvailableZoneIds().contains(clientTz)) {
            throw SessionFault.invalid("The session kind and IANA time zone must be valid.");
        }
        Bundle bundle;
        Selection selection;
        if ("lesson".equals(kind)) {
            if (lessonId == null) {
                throw SessionFault.invalid("lesson_id is required for a lesson.");
            }
            bundle = bundles.lesson(lessonId);
            if (!courseId.equals(bundle.course().id())) {
                throw SessionFault.notFound();
            }
            var newConcepts = bundle.items().stream().filter(item -> "new".equals(item.role())).map(Item::conceptId).toList();
            int reviewLimit = (int) (settings.sizeMin() * settings.reviewShareMax());
            selection = clients.select(userId, courseId, kind, newConcepts, reviewLimit);
            bundle = addReviewContent(bundle, selection);
        } else {
            selection = clients.select(userId, courseId, kind, List.of(), settings.sizeMax());
            var due = selection.reviews().stream().map(Review::conceptId).distinct().limit(settings.sizeMax()).toList();
            if (due.isEmpty()) {
                throw SessionFault.nothingToReview();
            }
            bundle = clients.concepts(courseId, due);
            if (bundle == null) {
                throw SessionFault.contentUnavailable();
            }
            if (!courseId.equals(bundle.course().id())) {
                throw SessionFault.notFound();
            }
        }
        var queue = exercises.build(bundle, selection, kind, allowListen, allowSpeak && settings.speechEnabled());
        if (queue.isEmpty()) {
            if ("lesson".equals(kind)) {
                throw SessionFault.contentUnavailable();
            }
            throw SessionFault.nothingToReview();
        }
        Instant now = now();
        var state = new State(SessionEvents.newId(now), userId, courseId, "lesson".equals(kind) ? lessonId : null, kind,
                clientTz, now.toString(), now.plus(ttl).toString(), queue, Map.of(), bundle.variants(), null);
        store.create(state);
        return state.publicView();
    }

    private Bundle addReviewContent(Bundle lesson, Selection selection) {
        var lessonIds = lesson.concepts().stream().map(Concept::conceptId).collect(java.util.stream.Collectors.toSet());
        var additional = selection.reviews().stream().map(Review::conceptId).distinct()
                .filter(id -> !lessonIds.contains(id)).limit(15).toList();
        if (additional.isEmpty()) {
            return lesson;
        }
        Bundle review = clients.concepts(lesson.course().id(), additional);
        if (review == null || !lesson.course().id().equals(review.course().id())) {
            return lesson;
        }
        var topics = new ArrayList<>(lesson.concepts());
        var pool = new ArrayList<>(lesson.distractorPool());
        topics.addAll(review.concepts());
        pool.addAll(review.distractorPool());
        return new Bundle(lesson.lessonId(), lesson.lessonVersion(), lesson.course(), lesson.items(), topics, pool,
                lesson.orthographyVariants());
    }

    public Session get(UUID userId, UUID sessionId) {
        return owned(userId, store.find(sessionId)).state().publicView();
    }

    public AnswerResult answer(UUID userId, UUID sessionId, String exerciseId, Answer supplied, int responseMs, int hintsUsed) {
        Pronunciation pronunciation = null;
        boolean assessed = false;
        for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
            var current = owned(userId, store.find(sessionId));
            State state = current.state();
            if (state.summary() != null) {
                throw new SessionFault(409, "SESSION_COMPLETED", "The session is already completed.");
            }
            var previous = state.results().get(exerciseId);
            if (previous != null) {
                return previous;
            }
            var plan = state.queue().stream().filter(item -> exerciseId.equals(item.exercise().exerciseId()))
                    .findFirst().orElseThrow(SessionFault::notFound);
            checkResponse(plan.exercise().type(), supplied);
            if ("speak".equals(plan.exercise().type()) && !assessed) {
                pronunciation = clients.assess(supplied.audioKey(), plan.exercise().answerLang(), plan.answerKey().accepted());
                assessed = true;
            }
            var graded = ExerciseGrader.grade(plan, supplied, responseMs, hintsUsed, state.variants(), pronunciation);
            var retry = "incorrect".equals(graded.verdict()) && !plan.exercise().requeued() ? plan.retryFor(graded.items()) : null;
            var queue = new ArrayList<>(state.queue());
            if (retry != null) {
                queue.add(retry);
            }
            var result = new AnswerResult(exerciseId, graded.verdict(), graded.grade(), graded.feedback(),
                    graded.correctAnswer(), graded.diff(), graded.pronunciation(), retry == null ? null : retry.exercise(),
                    new Progress(state.results().size() + 1, queue.size()));
            var answers = new LinkedHashMap<>(state.results());
            answers.put(exerciseId, result);
            var now = now();
            var updated = update(state, List.copyOf(queue), Map.copyOf(answers), null, now);
            var event = graded.items().isEmpty() ? null :
                    events.answer(state, plan.exercise(), graded.verdict(), graded.items(), responseMs, hintsUsed, now);
            if (store.replace(current, updated, event)) {
                return result;
            }
        }
        throw SessionFault.dependencyUnavailable();
    }

    public SessionSummary complete(UUID userId, UUID sessionId) {
        for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
            var entry = store.find(sessionId);
            if (entry == null) {
                var saved = history.find(userId, sessionId);
                if (saved != null) {
                    return saved;
                }
                throw SessionFault.expired();
            }
            State state = owned(userId, entry).state();
            if (state.summary() == null) {
                var now = now();
                var summary = SessionRules.summarize(state, now);
                var frozen = update(state, state.queue(), state.results(), summary, now);
                if (!store.replace(entry, frozen, null)) {
                    continue;
                }
                state = frozen;
            }
            var saved = history.complete(state, events.completed(state, state.summary()));
            store.clearActive(state);
            return saved;
        }
        throw SessionFault.dependencyUnavailable();
    }

    public Page history(UUID userId, UUID courseId, int limit, String cursor) {
        return history.page(userId, courseId, limit, cursor);
    }

    private State update(State previous, List<PlannedExercise> queue, Map<String, AnswerResult> results,
                         SessionSummary summary, Instant now) {
        return new State(previous.sessionId(), previous.userId(), previous.courseId(), previous.lessonId(), previous.kind(),
                previous.clientTz(), previous.createdAt(), now.plus(ttl).toString(), queue, results, previous.variants(), summary);
    }

    private static RedisSessionStore.Versioned owned(UUID userId, RedisSessionStore.Versioned entry) {
        if (entry == null) {
            throw SessionFault.expired();
        }
        if (!userId.equals(entry.state().userId())) {
            throw SessionFault.notFound();
        }
        return entry;
    }

    private static void checkResponse(String type, Answer answer) {
        boolean valid = switch (type) {
            case "multiple_choice" -> answer.choiceId() != null;
            case "word_bank" -> answer.tileIds() != null;
            case "match_pairs" -> answer.pairs() != null;
            case "speak" -> answer.audioKey() != null;
            default -> answer.text() != null;
        };
        if (!valid) {
            throw SessionFault.invalid("The response field does not match the exercise type.");
        }
    }

    private static Instant now() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }
}
