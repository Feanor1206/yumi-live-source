package dev.bislamalearn.content;

import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

import static dev.bislamalearn.content.ContentJson.object;

@Component
class ContentRecords {
    private final ContentStore store;

    ContentRecords(ContentStore store) {
        this.store = store;
    }

    List<ObjectNode> expressions(Collection<UUID> concepts) {
        if (concepts.isEmpty()) {
            return List.of();
        }
        return store.query("SELECT to_jsonb(e) FROM expression e WHERE concept_id = ANY (?::uuid[]) ORDER BY id",
                ContentStore.uuidArray(concepts));
    }

    static ObjectNode expression(UUID id, UUID conceptId, JsonNode body, Map<String, String> variants) {
        String lang = body.path("lang").asString();
        String text = body.path("text").asString();
        String normalized = ContentText.normalize(text, lang, variants);
        if (normalized.isBlank()) {
            throw ContentProblem.validation("text", "Expression must contain a word or phrase");
        }
        var tokens = body.get("tokens");
        if (tokens != null && tokens.isArray()) {
            String joined = StreamSupport.stream(tokens.spliterator(), false)
                    .map(JsonNode::asString).collect(Collectors.joining(" "));
            if (!ContentText.normalize(joined, lang, variants).equals(normalized)) {
                throw ContentProblem.validation("tokens", "Tokens must reproduce the expression");
            }
        }
        return object("id", id, "concept_id", conceptId, "lang", lang, "text", text,
                "text_norm", normalized, "text_fold", ContentText.fold(normalized),
                "is_primary", body.path("is_primary").asBoolean(false),
                "accepted_variants", body.has("accepted_variants") ? body.get("accepted_variants") : List.of(),
                "tokens", tokens, "register", body.path("register").asString("neutral"), "notes", body.get("notes"));
    }

    static ObjectNode concept(UUID id, String external, JsonNode data, String clock) {
        return object("id", id, "external_id", external, "kind", data.path("kind"),
                "pos", data.get("pos"), "level", data.path("level").asInt(1), "gloss_en", data.get("gloss_en"),
                "tags", data.has("tags") ? data.get("tags") : List.of(),
                "image_key", data.get("image_key"), "status", data.path("status").asString("draft"), "updated_at", clock);
    }

    static String variantToken(String value, String field) {
        String token = value.strip().toLowerCase(Locale.ROOT);
        if (token.isEmpty() || token.codePoints().anyMatch(c -> Character.isWhitespace(c) || Character.isSpaceChar(c))) {
            throw ContentProblem.validation(field, "A single orthography token is required");
        }
        return token;
    }
}
