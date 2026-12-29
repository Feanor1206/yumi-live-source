package dev.bislamalearn.content;

import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

final class ContentProblem extends RuntimeException {
    final int status;
    final String code;
    final ArrayNode errors;

    ContentProblem(int status, String code, String detail) {
        this(status, code, detail, null);
    }

    ContentProblem(int status, String code, String detail, ArrayNode errors) {
        super(detail);
        this.status = status;
        this.code = code;
        this.errors = errors;
    }

    static ContentProblem notFound(String target) {
        return new ContentProblem(404, "NOT_FOUND", target + " was not found");
    }

    static ContentProblem validation(String field, String message) {
        return new ContentProblem(422, "VALIDATION_FAILED", "Request validation failed",
                ContentJson.array(java.util.List.of(ContentJson.object("field", field, "message", message))));
    }

    static ContentProblem forbidden() {
        return new ContentProblem(403, "FORBIDDEN", "This action requires a different role");
    }

    ObjectNode response(String instance, String traceId) {
        return ContentJson.omitNull(ContentJson.object(
                "type", "https://bislama-learn.dev/problems/" + code.toLowerCase(java.util.Locale.ROOT).replace('_', '-'),
                "title", switch (status) {
                    case 401 -> "Authentication required";
                    case 403 -> "Forbidden";
                    case 404 -> "Not found";
                    case 409 -> "Conflict";
                    case 422 -> "Validation failed";
                    case 503 -> "Dependency unavailable";
                    default -> "Internal error";
                },
                "status", status, "code", code, "detail", getMessage(), "instance", instance,
                "errors", errors, "trace_id", traceId),
                "type", "title", "status", "code", "detail", "instance", "errors", "trace_id");
    }
}
