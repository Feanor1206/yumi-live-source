package dev.bislamalearn.session.domain;

import com.github.difflib.DiffUtils;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import static dev.bislamalearn.session.domain.SessionModels.*;

public final class ExerciseGrader {
    public record Judgement(String verdict, Integer grade, Feedback feedback, CorrectAnswer correctAnswer,
                            List<Diff> diff, Pronunciation pronunciation, List<GradeItem> items) {}

    private ExerciseGrader() {}

    public static Judgement grade(PlannedExercise plan, Answer answer, int responseMs, int hintsUsed,
                                  Map<String, String> variants, Pronunciation pronunciation) {
        Exercise exercise = plan.exercise();
        if ("match_pairs".equals(exercise.type())) {
            return gradePairs(plan, answer.pairs(), hintsUsed);
        }
        var key = plan.answerKey();
        var primary = key.accepted().getFirst();
        String answerText = null;
        TextGrader.Result result;
        switch (exercise.type()) {
            case "multiple_choice" -> {
                boolean correct = key.choiceId().equals(answer.choiceId());
                result = new TextGrader.Result(correct ? "correct" : "incorrect", correct ? null : "WRONG_ANSWER",
                        correct ? 3 : 1, primary);
            }
            case "speak" -> {
                if (pronunciation == null) {
                    return new Judgement("skipped", null, feedback("SPEECH_UNAVAILABLE"), null, null, null, List.of());
                }
                boolean correct = pronunciation.score() >= 0.8;
                boolean near = pronunciation.score() >= 0.6;
                result = new TextGrader.Result(correct ? "correct" : near ? "almost" : "incorrect",
                        correct ? null : near ? "PRONUNCIATION_CLOSE" : "PRONUNCIATION_FAR",
                        correct ? 3 : near ? 2 : 1, primary);
            }
            default -> {
                answerText = "word_bank".equals(exercise.type()) ? tiledText(exercise.tiles(), answer.tileIds()) : answer.text();
                result = TextGrader.grade(answerText, key.accepted(), exercise.answerLang(), exercise.type(), variants);
            }
        }
        int grade = adjustedGrade(result.grade(), "correct".equals(result.verdict()), exercise.skill(), primary, responseMs, hintsUsed);
        var correct = new CorrectAnswer("almost".equals(result.verdict()) ? result.matched() : primary, key.choiceId(), null);
        var diff = answerText != null && !"word_bank".equals(exercise.type()) && !"correct".equals(result.verdict())
                ? diff(answerText, correct.text()) : null;
        return new Judgement(result.verdict(), grade, feedback(result.code()), correct, diff, pronunciation,
                List.of(new GradeItem(exercise.conceptIds().getFirst(), exercise.skill(), grade)));
    }

    private static Judgement gradePairs(PlannedExercise plan, List<Pair> pairs, int hintsUsed) {
        var exercise = plan.exercise();
        var left = exercise.leftItems().stream().map(PairItem::itemId).collect(Collectors.toSet());
        var right = exercise.rightItems().stream().map(PairItem::itemId).collect(Collectors.toSet());
        var usedLeft = new HashSet<String>();
        var usedRight = new HashSet<String>();
        for (Pair pair : pairs) {
            if (!left.contains(pair.leftId()) || !right.contains(pair.rightId())
                    || !usedLeft.add(pair.leftId()) || !usedRight.add(pair.rightId())) {
                throw SessionFault.invalid("Pair IDs must be unique and belong to the exercise.");
            }
        }

        var supplied = new HashSet<>(pairs);
        var expected = plan.answerKey().pairs();
        var grades = new ArrayList<GradeItem>(expected.size());
        for (int i = 0; i < expected.size(); i++) {
            int grade = supplied.contains(expected.get(i)) ? (hintsUsed > 0 ? 2 : 3) : 1;
            grades.add(new GradeItem(exercise.conceptIds().get(i), exercise.skill(), grade));
        }
        boolean correct = supplied.containsAll(expected);
        return new Judgement(correct ? "correct" : "incorrect", correct ? hintsUsed > 0 ? 2 : 3 : 1,
                correct ? null : feedback("WRONG_ANSWER"), new CorrectAnswer(null, null, expected), null, null, grades);
    }

    private static int adjustedGrade(int rating, boolean correct, String skill, String primary, int responseMs, int hintsUsed) {
        if (hintsUsed > 0) {
            return Math.min(rating, 2);
        }
        if (correct && rating == 3 && !"recognize".equals(skill) &&
                responseMs <= 1500L + 250L * primary.codePointCount(0, primary.length())) {
            return 4;
        }
        return rating;
    }

    private static String tiledText(List<Tile> tiles, List<String> ids) {
        var byId = tiles.stream().collect(Collectors.toMap(Tile::tileId, Function.identity()));
        var unique = new HashSet<String>();
        var words = new ArrayList<String>();
        for (String id : ids) {
            var tile = byId.get(id);
            if (tile == null || !unique.add(id)) {
                throw SessionFault.invalid("Tile IDs must be unique and belong to the exercise.");
            }
            words.add(tile.text());
        }
        return String.join(" ", words);
    }

    private static List<Diff> diff(String actual, String expected) {
        var before = actual.codePoints().boxed().toList();
        var after = expected.codePoints().boxed().toList();
        var deltas = DiffUtils.diff(before, after).getDeltas();
        int offset = 0;
        List<Diff> pieces = new ArrayList<>();
        for (var delta : deltas) {
            int start = delta.getSource().getPosition();
            addPiece(pieces, "equal", before.subList(offset, start));
            addPiece(pieces, "delete", delta.getSource().getLines());
            addPiece(pieces, "insert", delta.getTarget().getLines());
            offset = start + delta.getSource().size();
        }
        addPiece(pieces, "equal", before.subList(offset, before.size()));
        return pieces;
    }

    private static void addPiece(List<Diff> target, String op, List<Integer> codePoints) {
        if (!codePoints.isEmpty()) {
            var text = new StringBuilder();
            codePoints.forEach(text::appendCodePoint);
            target.add(new Diff(op, text.toString()));
        }
    }

    private static Feedback feedback(String code) {
        return switch (Objects.toString(code, "")) {
            case "WRONG_ANSWER" -> new Feedback(code, "Câu trả lời chưa đúng.", "This answer is incorrect.");
            case "WRONG_DIACRITICS" -> new Feedback(code, "Hãy kiểm tra dấu tiếng Việt.", "Check the Vietnamese diacritics.");
            case "TYPO" -> new Feedback(code, "Câu trả lời có lỗi chính tả nhỏ.", "There is a small spelling mistake.");
            case "PRONUNCIATION_CLOSE" -> new Feedback(code, "Cách phát âm gần đúng.", "Your pronunciation is close.");
            case "PRONUNCIATION_FAR" -> new Feedback(code, "Hãy nghe mẫu và thử lại.", "Listen to the example and try again.");
            case "SPEECH_UNAVAILABLE" -> new Feedback(code, "Tạm thời chưa thể chấm phát âm.", "Pronunciation scoring is temporarily unavailable.");
            default -> null;
        };
    }
}
