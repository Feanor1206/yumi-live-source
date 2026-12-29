package dev.bislamalearn.content;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

final class ContentText {
    private static final Pattern PUNCTUATION = Pattern.compile("[.,!?;:\"()…–—-]");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    private static final Pattern DIACRITICS = Pattern.compile("\\p{Mn}");

    private ContentText() {}

    static String normalize(String text, String lang, Map<String, String> variants) {
        String normalized = normalize(text);
        return "bi".equals(lang) ? applyVariants(normalized, variants) : normalized;
    }

    static String normalize(String text) {
        String normalized = Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT)
                .replace('’', '\'').replace('‘', '\'').replace('ʼ', '\'')
                .replace('“', '"').replace('”', '"');
        return WHITESPACE.matcher(PUNCTUATION.matcher(normalized).replaceAll(" ")).replaceAll(" ").strip();
    }

    static String applyVariants(String normalized, Map<String, String> variants) {
        if (variants.isEmpty()) {
            return normalized;
        }
        return Arrays.stream(normalized.split(" "))
                .map(token -> variants.getOrDefault(token, token))
                .collect(Collectors.joining(" "));
    }

    static String fold(String text) {
        String decomposed = Normalizer.normalize(text, Normalizer.Form.NFD).replace('đ', 'd').replace('Đ', 'D');
        return Normalizer.normalize(DIACRITICS.matcher(decomposed).replaceAll(""), Normalizer.Form.NFC);
    }

    static UUID id() {
        var random = ThreadLocalRandom.current();
        long most = (System.currentTimeMillis() << 16) | 0x7000L | random.nextLong(1L << 12);
        long least = (random.nextLong() & 0x3fff_ffff_ffff_ffffL) | 0x8000_0000_0000_0000L;
        return new UUID(most, least);
    }
}
