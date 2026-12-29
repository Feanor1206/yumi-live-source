package dev.bislamalearn.content;

import com.networknt.schema.Error;
import com.networknt.schema.Schema;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.dialect.Dialects;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

@Component
class ContentSchemas {
    private static final String BASE = "https://bislama-learn.dev/schemas/";
    private final SchemaRegistry registry = SchemaRegistry.withDialect(Dialects.getDraft202012(),
            builder -> builder.schemaIdResolvers(resolvers -> resolvers.mapPrefix(BASE, "classpath:schemas/")));
    private final Map<String, Schema> schemas;
    private final Map<String, Schema> requestBodies;

    ContentSchemas() throws IOException {
        schemas = Map.of(
                "import-format", schema("import-format.schema.json"),
                "content.lesson.published.v1", schema("content.lesson.published.v1.schema.json"),
                "content.concept.updated.v1", schema("content.concept.updated.v1.schema.json"),
                "contribution.reviewed.v1", schema("contribution.reviewed.v1.schema.json")
        );
        var yaml = new YAMLMapper();
        try (var ownStream = ContentSchemas.class.getResourceAsStream("/schemas/content.openapi.yaml");
             var sharedStream = ContentSchemas.class.getResourceAsStream("/schemas/common.openapi.yaml")) {
            var spec = yaml.readTree(ownStream);
            var common = yaml.readTree(sharedStream);
            var operations = new HashMap<String, Schema>();
            for (var path : spec.path("paths")) {
                for (var operation : path) {
                    String id = operation.path("operationId").asString();
                    var body = operation.path("requestBody").path("content").path("application/json").path("schema");
                    if (!body.isMissingNode() && !id.equals("adminImport")) {
                        operations.put(id, registry.getSchema(resolve(body, spec, common)));
                    }
                }
            }
            requestBodies = Map.copyOf(operations);
        }
    }

    ArrayNode errors(String schemaName, JsonNode body) {
        return validate(schemas.get(schemaName), body);
    }

    JsonNode body(String operation, JsonNode body) {
        var errors = validate(requestBodies.get(operation), body);
        if (!errors.isEmpty()) {
            throw new ContentProblem(422, "VALIDATION_FAILED", "Request validation failed", errors);
        }
        return body;
    }

    private static ArrayNode validate(Schema schema, JsonNode body) {
        var failures = schema.validate(body, context -> context.executionConfig(
                configuration -> configuration.formatAssertionsEnabled(true)));
        return ContentJson.array(failures.stream().map(ContentSchemas::describe).toList());
    }

    private Schema schema(String file) {
        return registry.getSchema(SchemaLocation.of(BASE + file));
    }

    private static JsonNode describe(Error error) {
        return ContentJson.object("field", error.getInstanceLocation().toString(), "message", error.getMessage());
    }

    private static JsonNode resolve(JsonNode node, JsonNode own, JsonNode common) {
        if (node.has("$ref")) {
            String ref = node.path("$ref").asString();
            boolean shared = ref.startsWith("./common.yaml#");
            if (!shared && !ref.startsWith("#/")) {
                throw new IllegalArgumentException("Unsupported content request schema reference " + ref);
            }
            JsonNode document = shared ? common : own;
            var target = document.at(ref.substring(ref.indexOf('#') + 1));
            if (target.isMissingNode()) {
                throw new IllegalArgumentException("Missing content request schema reference " + ref);
            }
            return resolve(target, document, common);
        }
        if (node.isObject()) {
            ObjectNode result = ContentJson.object();
            node.properties().forEach(entry -> result.set(entry.getKey(), resolve(entry.getValue(), own, common)));
            return result;
        }
        if (node.isArray()) {
            ArrayNode result = ContentJson.array(java.util.List.of());
            node.forEach(value -> result.add(resolve(value, own, common)));
            return result;
        }
        return node;
    }
}
