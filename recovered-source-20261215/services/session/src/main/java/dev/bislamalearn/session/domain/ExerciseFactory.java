package dev.bislamalearn.session.domain;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;
import java.util.UUID;

import static dev.bislamalearn.session.domain.LearningContent.*;
import static dev.bislamalearn.session.domain.SessionModels.*;

public final class ExerciseFactory {
    private static final String CHOICE = "multiple_choice";
    private static final String MATCH = "match_pairs";
    private static final String BANK = "word_bank";
    private static final String TYPE = "translate_typing";
    private static final String LISTEN = "listen_type";
    private static final String SPEAK = "speak";
    private static final char[] ID_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".toCharArray();

    private final int minimum;
    private final int maximum;
    private final double maxReviewShare;
    private final Random random;

    public ExerciseFactory(int minimum, int maximum, double maxReviewShare, Random random) {
        if (minimum < 1 || maximum < minimum || maximum > 15 || maxReviewShare < 0 || maxReviewShare > 0.3) {
            throw new IllegalArgumentException("Invalid session sizing");
        }
        this.minimum = minimum;
        this.maximum = maximum;
        this.maxReviewShare = maxReviewShare;
        this.random = random;
    }

    public List<PlannedExercise> build(Bundle bundle, Selection selection, String kind,
                                        boolean allowListen, boolean allowSpeak) {
        Course course = bundle.course();
        Map<UUID, Concept> concepts = new LinkedHashMap<>();
        bundle.concepts().stream().filter(concept -> hasBoth(concept, course))
                .forEach(concept -> concepts.put(concept.conceptId(), concept));
        if (concepts.isEmpty()) {
            return List.of();
        }
        Context context = new Context(course, List.copyOf(concepts.values()), bundle.distractorPool(), bundle.variants());
        Map<PredictionKey, Double> scores = new HashMap<>();
        selection.predictions().forEach(row -> scores.put(new PredictionKey(row.conceptId(), row.skill()), row.pCorrect()));
        List<Seed> seeds = new ArrayList<>();
        List<Concept> practice = new ArrayList<>();
        if ("lesson".equals(kind)) {
            var items = bundle.items().stream().sorted(Comparator.comparingInt(Item::position)).toList();
            var fresh = items.stream().filter(item -> "new".equals(item.role())).map(item -> concepts.get(item.conceptId()))
                    .filter(Objects::nonNull).distinct().toList();
            practice.addAll(items.stream().map(item -> concepts.get(item.conceptId())).filter(Objects::nonNull).distinct().toList());
            if (fresh.isEmpty()) {
                fresh = List.copyOf(practice);
            }
            addNewConcepts(fresh, seeds, scores);
            var freshIds = fresh.stream().map(Concept::conceptId).collect(java.util.stream.Collectors.toSet());
            for (Concept concept : practice) {
                if (!freshIds.contains(concept.conceptId()) && seeds.size() < maximum) {
                    seeds.add(seed(concept, CHOICE, "recognize", false, scores));
                }
            }
            int reviewBudget = Math.min(maximum - seeds.size(), (int) (minimum * maxReviewShare));
            var lessonIds = new HashSet<>(practice.stream().map(Concept::conceptId).toList());
            addReviews(selection.reviews(), concepts, seeds, reviewBudget, lessonIds, context, allowListen);
        } else {
            addReviews(selection.reviews(), concepts, seeds, maximum, Set.of(), context, allowListen);
            seeds.forEach(seed -> practice.add(seed.concepts().getFirst()));
        }
        if (practice.isEmpty()) {
            return List.of();
        }

        int listenCount = (int) seeds.stream().filter(seed -> LISTEN.equals(seed.type())).count();
        int speakCount = 0;
        for (Concept concept : practice) {
            if (concept.primary(course.targetLang()).firstAudioUrl() == null || seeds.size() >= maximum) {
                continue;
            }
            if (allowListen && listenCount < 2 && seeds.size() < maximum) {
                seeds.add(seed(concept, LISTEN, "listen", true, scores));
                listenCount++;
            }
            if (allowSpeak && speakCount < 1 && seeds.size() < maximum) {
                seeds.add(seed(concept, SPEAK, "produce", true, scores));
                speakCount++;
            }
        }

        for (int index = 0; seeds.size() < minimum; index++) {
            Concept concept = practice.get(index % practice.size());
            seeds.add(seed(concept, CHOICE, "recognize", false, scores));
        }
        return schedule(seeds).stream().map(candidate -> makeOriginal(candidate, context)).toList();
    }

    private void addNewConcepts(List<Concept> fresh, List<Seed> seeds, Map<PredictionKey, Double> scores) {
        List<Concept> individual = new ArrayList<>(fresh);
        var matchable = fresh.stream().filter(concept -> "word".equals(concept.kind())).toList();
        for (int index = 0; fresh.size() > 4 && index + 3 < matchable.size(); index += 4) {
            var group = matchable.subList(index, index + 4);
            double score = group.stream().mapToDouble(concept ->
                    scores.getOrDefault(new PredictionKey(concept.conceptId(), "recognize"), 0.5)).average().orElse(0.5);
            seeds.add(new Seed(group, MATCH, "recognize", score, false));
            individual.removeAll(group);
            if (fresh.size() <= 7) {
                break;
            }
        }
        individual.forEach(concept -> seeds.add(seed(concept, CHOICE, "recognize", false, scores)));
        for (Concept concept : fresh) {
            boolean word = "word".equals(concept.kind());
            seeds.add(seed(concept, word ? TYPE : BANK, word ? "recognize" : "produce", true, scores));
        }
    }

    private void addReviews(List<Review> reviews, Map<UUID, Concept> concepts, List<Seed> seeds,
                            int limit, Set<UUID> excluded, Context context, boolean allowListen) {
        int added = 0;
        int listens = 0;
        Set<UUID> seen = new HashSet<>(excluded);
        for (Review review : reviews) {
            if (added >= limit) {
                break;
            }
            Concept concept = concepts.get(review.conceptId());
            if (concept == null || !seen.add(review.conceptId())) {
                continue;
            }
            String type;
            String skill;
            if (review.pCorrect() > 0.8) {
                boolean listen = allowListen && listens < 2 && "listen".equals(review.skill())
                        && concept.primary(context.course().targetLang()).firstAudioUrl() != null;
                type = listen ? LISTEN : TYPE;
                skill = listen ? "listen" : "produce";
                listens += listen ? 1 : 0;
            } else if (review.pCorrect() >= 0.5) {
                boolean word = "word".equals(concept.kind());
                type = word ? TYPE : BANK;
                skill = word ? "recognize" : "produce";
            } else {
                type = CHOICE;
                skill = "recognize";
            }
            seeds.add(new Seed(List.of(concept), type, skill, review.pCorrect(), false));
            added++;
        }
    }

    private List<Seed> schedule(List<Seed> seeds) {
        List<Seed> pending = new ArrayList<>(seeds);
        List<Seed> planned = new ArrayList<>();
        Set<UUID> seen = new HashSet<>();
        Set<UUID> previous = Set.of();
        while (!pending.isEmpty() && planned.size() < maximum) {
            Set<UUID> previousIds = previous;
            var order = Comparator.comparingDouble(Seed::probability).reversed();
            var ready = pending.stream().filter(seed -> !seed.requiresPrior() || seen.containsAll(seed.ids()))
                    .sorted(order).toList();
            if (ready.isEmpty()) {
                break;
            }
            var nonAdjacent = ready.stream().filter(seed -> Collections.disjoint(seed.ids(), previousIds)).toList();
            Seed selected = nonAdjacent.isEmpty() ? ready.getFirst() : nonAdjacent.getFirst();
            if (!nonAdjacent.isEmpty() && planned.size() + 2 >= Math.min(maximum, seeds.size())) {
                selected = nonAdjacent.getLast();
            }
            pending.remove(selected);
            planned.add(selected);
            previous = selected.ids();
            seen.addAll(previous);
        }
        return planned;
    }

    private Seed seed(Concept concept, String type, String skill, boolean prior, Map<PredictionKey, Double> scores) {
        return new Seed(List.of(concept), type, skill,
                scores.getOrDefault(new PredictionKey(concept.conceptId(), skill), 0.5), prior);
    }

    private PlannedExercise makeOriginal(Seed seed, Context context) {
        Concept concept = seed.concepts().getFirst();
        if (MATCH.equals(seed.type())) {
            var first = match(seed, context);
            var retries = new HashMap<UUID, PlannedExercise>();
            seed.concepts().forEach(item -> retries.put(item.conceptId(), make(item, CHOICE, "recognize", true, context)));
            return new PlannedExercise(first.exercise(), first.answerKey(), null, Map.copyOf(retries));
        }
        PlannedExercise first = make(concept, seed.type(), seed.skill(), false, context);
        String retryType = TYPE.equals(seed.type()) && !"word".equals(concept.kind()) ? BANK : CHOICE;
        PlannedExercise retry = make(concept, retryType, BANK.equals(retryType) ? "produce" : "recognize", true, context);
        return new PlannedExercise(first.exercise(), first.answerKey(), retry);
    }

    private PlannedExercise make(Concept concept, String type, String skill, boolean retry, Context context) {
        Course course = context.course();
        boolean recognize = "recognize".equals(skill);
        String promptLang = recognize || "listen".equals(skill) || SPEAK.equals(type) ? course.targetLang() : course.learnerLang();
        String answerLang = recognize ? course.learnerLang() : course.targetLang();
        Expression prompt = concept.primary(promptLang);
        Expression expected = concept.primary(answerLang);
        var block = new Prompt(LISTEN.equals(type) ? null : prompt.text(), prompt.firstAudioUrl(), concept.imageUrl());
        List<Choice> choices = null;
        String correctId = null;
        List<Tile> tiles = null;
        List<Hint> hints = null;
        if (CHOICE.equals(type)) {
            correctId = id();
            choices = new ArrayList<>();
            choices.add(new Choice(correctId, expected.text(), expected.firstAudioUrl(), concept.imageUrl()));
            for (Concept distractor : distractors(concept, answerLang, context, 3)) {
                Expression wrong = distractor.primary(answerLang);
                choices.add(new Choice(id(), wrong.text(), wrong.firstAudioUrl(), distractor.imageUrl()));
            }
            Collections.shuffle(choices, random);
        } else if (BANK.equals(type)) {
            tiles = new ArrayList<>();
            for (String token : expected.wordTokens()) {
                tiles.add(new Tile(id(), token));
            }
            for (Concept distractor : distractors(concept, answerLang, context, 3)) {
                tiles.add(new Tile(id(), distractor.primary(answerLang).wordTokens().getFirst()));
            }
            Collections.shuffle(tiles, random);
        } else if (TYPE.equals(type)) {
            hints = hints(concept, prompt, answerLang, context);
        }
        List<String> accepted = new ArrayList<>();
        accepted.add(expected.text());
        concept.accepted(answerLang).stream().filter(text -> !text.equals(expected.text())).forEach(accepted::add);
        String instruction = switch (type) {
            case CHOICE -> "SELECT_MEANING";
            case BANK -> "BUILD_SENTENCE";
            case LISTEN -> "TYPE_WHAT_YOU_HEAR";
            case SPEAK -> "SAY_THIS";
            default -> "TRANSLATE_THIS";
        };
        var exercise = new Exercise(id(), type, skill, List.of(concept.conceptId()), promptLang, answerLang, instruction,
                block, choices, null, null, tiles, hints, retry);
        return new PlannedExercise(exercise, new AnswerKey(accepted, correctId, null), null);
    }

    private PlannedExercise match(Seed seed, Context context) {
        Course course = context.course();
        List<PairItem> left = new ArrayList<>();
        List<PairItem> right = new ArrayList<>();
        List<Pair> answers = new ArrayList<>();
        for (Concept concept : seed.concepts()) {
            Expression first = concept.primary(course.targetLang());
            Expression second = concept.primary(course.learnerLang());
            var leftItem = new PairItem(id(), first.text(), first.firstAudioUrl());
            var rightItem = new PairItem(id(), second.text(), second.firstAudioUrl());
            left.add(leftItem);
            right.add(rightItem);
            answers.add(new Pair(leftItem.itemId(), rightItem.itemId()));
        }
        Collections.shuffle(left, random);
        Collections.shuffle(right, random);
        var exercise = new Exercise(id(), MATCH, "recognize", seed.concepts().stream().map(Concept::conceptId).toList(),
                course.targetLang(), course.learnerLang(), "MATCH_PAIRS", null, null, left, right, null, null, false);
        return new PlannedExercise(exercise, new AnswerKey(List.of(), null, answers), null);
    }

    private List<Concept> distractors(Concept concept, String lang, Context context, int limit) {
        Set<String> texts = new HashSet<>();
        concept.accepted(lang).stream().map(text -> TextGrader.normalize(text, lang, context.variants())).forEach(texts::add);
        var pool = new ArrayList<>(context.pool());
        pool.addAll(context.concepts());
        Collections.shuffle(pool, random);
        pool.sort(Comparator.comparing((Concept candidate) -> !concept.kind().equals(candidate.kind()))
                .thenComparing(candidate -> Math.abs(concept.level() - candidate.level()) > 2)
                .thenComparing(candidate -> !Objects.equals(concept.pos(), candidate.pos())));
        return pool.stream().filter(candidate -> !concept.conceptId().equals(candidate.conceptId()))
                .filter(candidate -> candidate.primary(lang) != null)
                .filter(candidate -> texts.add(TextGrader.normalize(candidate.primary(lang).text(), lang, context.variants())))
                .limit(limit).toList();
    }

    private List<Hint> hints(Concept concept, Expression prompt, String answerLang, Context context) {
        if (concept.linkedConceptIds() == null || concept.linkedConceptIds().isEmpty()) {
            return null;
        }
        String haystack = " " + TextGrader.normalize(prompt.text(), prompt.lang(), context.variants()) + " ";
        var available = new ArrayList<>(context.concepts());
        available.addAll(context.pool());
        return available.stream().filter(word -> concept.linkedConceptIds().contains(word.conceptId())).distinct()
                .filter(word -> word.primary(prompt.lang()) != null && word.primary(answerLang) != null)
                .filter(word -> haystack.contains(" " + TextGrader.normalize(
                        word.primary(prompt.lang()).text(), prompt.lang(), context.variants()) + " "))
                .map(word -> new Hint(word.primary(prompt.lang()).text(), word.primary(answerLang).text()))
                .toList();
    }

    private static boolean hasBoth(Concept concept, Course course) {
        return concept.primary(course.learnerLang()) != null && concept.primary(course.targetLang()) != null;
    }

    private String id() {
        char[] chars = new char[12];
        for (int index = 0; index < chars.length; index++) {
            chars[index] = ID_ALPHABET[random.nextInt(ID_ALPHABET.length)];
        }
        return new String(chars);
    }

    private record Context(Course course, List<Concept> concepts, List<Concept> pool, Map<String, String> variants) {}
    private record PredictionKey(UUID concept, String skill) {}

    private record Seed(List<Concept> concepts, String type, String skill, double probability, boolean requiresPrior) {
        Set<UUID> ids() {
            return new HashSet<>(concepts.stream().map(Concept::conceptId).toList());
        }
    }
}
