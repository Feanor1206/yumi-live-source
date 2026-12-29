package dev.bislamalearn.content;

import tools.jackson.databind.JsonNode;

import java.util.Set;
import java.util.UUID;

final class ContentValidation {
    private static final Set<String> LANG = Set.of("bi", "vi");
    private static final Set<String> KIND = Set.of("word", "phrase", "sentence");
    private static final Set<String> STATUS = Set.of("draft", "in_review", "published", "archived");

    private ContentValidation() {}

    static String language(String value, boolean optional) {
        if (value == null && optional) {
            return null;
        }
        return oneOf("lang", value, LANG);
    }

    static String kind(String value, boolean optional) {
        if (value == null && optional) {
            return null;
        }
        return oneOf("kind", value, KIND);
    }

    static String status(String value) {
        return oneOf("status", value, STATUS);
    }

    static String oneOf(String name, String value, Set<String> options) {
        if (value == null || !options.contains(value)) {
            throw ContentProblem.validation(name, "Unknown " + name);
        }
        return value;
    }

    static String text(String name, String value, int min, int max) {
        if (value == null || value.codePointCount(0, value.length()) < min || value.codePointCount(0, value.length()) > max) {
            throw ContentProblem.validation(name, name + " must contain " + min + " to " + max + " characters");
        }
        if (value.indexOf(0) >= 0) {
            throw ContentProblem.validation(name, "Text cannot contain a NUL character");
        }
        return value;
    }

    static int range(String name, int value, int min, int max) {
        if (value < min || value > max) {
            throw ContentProblem.validation(name, name + " must be between " + min + " and " + max);
        }
        return value;
    }

    static UUID uuid(String name, JsonNode value) {
        if (value != null && value.isString()) {
            try {
                var id = UUID.fromString(value.asString());
                if (id.toString().equalsIgnoreCase(value.asString())) {
                    return id;
                }
            } catch (IllegalArgumentException ignored) {
                // Report invalid input below.
            }
        }
        throw ContentProblem.validation(name, name + " must be a UUID");
    }
}
