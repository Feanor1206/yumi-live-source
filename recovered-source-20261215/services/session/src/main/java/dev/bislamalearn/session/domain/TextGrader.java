package dev.bislamalearn.session.domain;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public final class TextGrader {
    private static final String PUNCTUATION = ".,!?;:\"()…–—-";

    private TextGrader() {}

    public record Result(String verdict, String code, int grade, String matched) {}

    public static Result grade(String answer, List<String> accepted, String lang,
                               String exerciseType, Map<String, String> variants) {
        String normalized = normalize(answer, lang, variants);
        String withoutDiacritics = "vi".equals(lang) ? stripDiacritics(normalized) : null;
        Result best = new Result("incorrect", "WRONG_ANSWER", 1, accepted.getFirst());
        for (String raw : accepted) {
            String expected = normalize(raw, lang, variants);
            if (normalized.equals(expected)) {
                return new Result("correct", null, 3, raw);
            }
            if ("almost".equals(best.verdict())) {
                continue;
            }
            if (withoutDiacritics != null && withoutDiacritics.equals(stripDiacritics(expected))) {
                best = new Result("almost", "WRONG_DIACRITICS", 2, raw);
            } else if ("bi".equals(lang) && !"word_bank".equals(exerciseType)) {
                int size = expected.codePointCount(0, expected.length());
                int budget = size < 4 ? 0 : size <= 9 ? 1 : 2;
                if (budget > 0 && withinEditBudget(normalized, expected, budget)) {
                    best = new Result("almost", "TYPO", 3, raw);
                }
            }
        }
        return best;
    }

    public static String normalize(String source, String lang, Map<String, String> variants) {
        String lower = Normalizer.normalize(source, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        StringBuilder normalized = new StringBuilder(lower.length());
        boolean space = false;
        for (int offset = 0; offset < lower.length();) {
            int cp = lower.codePointAt(offset);
            offset += Character.charCount(cp);
            cp = switch (cp) {
                case '’', '‘', 'ʼ' -> '\'';
                case '“', '”' -> '"';
                default -> cp;
            };
            if (PUNCTUATION.indexOf(cp) >= 0 || Character.isWhitespace(cp) || Character.isSpaceChar(cp) || cp == 0x85) {
                space = !normalized.isEmpty();
            } else {
                if (space) {
                    normalized.append(' ');
                    space = false;
                }
                normalized.appendCodePoint(cp);
            }
        }
        String text = normalized.toString();
        if (!"bi".equals(lang) || variants.isEmpty() || text.isEmpty()) {
            return text;
        }
        String[] tokens = text.split(" ");
        for (int index = 0; index < tokens.length; index++) {
            tokens[index] = variants.getOrDefault(tokens[index], tokens[index]);
        }
        return String.join(" ", tokens);
    }

    private static String stripDiacritics(String source) {
        StringBuilder stripped = new StringBuilder(source.length());
        Normalizer.normalize(source, Normalizer.Form.NFD).codePoints()
                .filter(cp -> Character.getType(cp) != Character.NON_SPACING_MARK)
                .forEach(stripped::appendCodePoint);
        return Normalizer.normalize(stripped.toString().replace('đ', 'd').replace('Đ', 'D'), Normalizer.Form.NFC);
    }

    static boolean withinEditBudget(String left, String right, int budget) {
        if (Math.abs(left.codePointCount(0, left.length()) - right.codePointCount(0, right.length())) > budget) {
            return false;
        }
        int[] a = left.codePoints().toArray();
        int[] b = right.codePoints().toArray();
        int start = 0, endA = a.length, endB = b.length;
        while (start < endA && start < endB && a[start] == b[start]) {
            start++;
        }
        while (endA > start && endB > start && a[endA - 1] == b[endB - 1]) {
            endA--;
            endB--;
        }
        int rows = endA - start, columns = endB - start;
        if (rows == 0 || columns == 0) {
            return Math.max(rows, columns) <= budget;
        }
        // With at most k edits, the row and column indices can differ by at most k.
        int outside = budget + 1;
        int[] previous = new int[columns + 1], current = new int[columns + 1];
        for (int j = 0; j <= Math.min(columns, budget); j++) {
            previous[j] = j;
        }
        if (budget < columns) {
            previous[budget + 1] = outside;
        }
        for (int i = 1; i <= rows; i++) {
            int lo = Math.max(1, i - budget), hi = Math.min(columns, i + budget);
            current[lo - 1] = lo == 1 ? i : outside;
            int rowMin = current[lo - 1];
            for (int j = lo; j <= hi; j++) {
                int substitutionCost = a[start + i - 1] == b[start + j - 1] ? 0 : 1;
                current[j] = Math.min(Math.min(previous[j] + 1, current[j - 1] + 1), previous[j - 1] + substitutionCost);
                rowMin = Math.min(rowMin, current[j]);
            }
            if (rowMin > budget) {
                return false;
            }
            if (hi < columns) {
                current[hi + 1] = outside;
            }
            int[] swap = previous;
            previous = current;
            current = swap;
        }
        return previous[columns] <= budget;
    }
}
