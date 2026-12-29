package dev.bislamalearn.content;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.NullNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

final class ContentJson {
    private static final JsonNodeFactory FACTORY = JsonNodeFactory.instance;

    private ContentJson() {}

    static ObjectNode object(Object... fields) {
        var result = FACTORY.objectNode();
        for (int i = 0; i < fields.length; i += 2) {
            result.set((String) fields[i], node(fields[i + 1]));
        }
        return result;
    }

    static ArrayNode array(Collection<?> values) {
        var result = FACTORY.arrayNode();
        values.forEach(value -> result.add(node(value)));
        return result;
    }

    static JsonNode node(Object value) {
        return switch (value) {
            case null -> NullNode.getInstance();
            case JsonNode json -> json;
            case UUID uuid -> FACTORY.textNode(uuid.toString());
            case String string -> FACTORY.textNode(string);
            case Integer number -> FACTORY.numberNode(number);
            case Long number -> FACTORY.numberNode(number);
            case Boolean bool -> FACTORY.booleanNode(bool);
            case Collection<?> list -> array(list);
            default -> throw new IllegalArgumentException("Unsupported JSON value type " + value.getClass());
        };
    }

    static ObjectNode pick(JsonNode input, String... fields) {
        var output = object();
        for (String field : fields) {
            if (input.has(field)) {
                output.set(field, input.get(field));
            }
        }
        return output;
    }

    static ObjectNode omitNull(JsonNode input, String... fields) {
        var output = pick(input, fields);
        for (String field : fields) {
            if (output.get(field) instanceof NullNode) {
                output.remove(field);
            }
        }
        return output;
    }

    static UUID uuid(JsonNode input, String field) {
        return UUID.fromString(input.path(field).asString());
    }

    static ObjectNode withItems(Collection<?> rows) {
        return object("items", rows);
    }

    static List<UUID> ids(JsonNode items) {
        var values = new ArrayList<UUID>();
        items.forEach(item -> values.add(UUID.fromString(item.asString())));
        return values;
    }
}
