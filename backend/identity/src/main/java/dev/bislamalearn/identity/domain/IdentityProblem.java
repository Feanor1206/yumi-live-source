package dev.bislamalearn.identity.domain;

import java.util.List;

public class IdentityProblem extends RuntimeException {
    private final int status;
    private final String code;
    private final List<FieldError> errors;

    public IdentityProblem(int status, String code, String detail) {
        this(status, code, detail, List.of());
    }

    private IdentityProblem(int status, String code, String detail, List<FieldError> errors) {
        super(detail);
        this.status = status;
        this.code = code;
        this.errors = errors;
    }

    public int status() { return status; }

    public String code() { return code; }

    public List<FieldError> errors() { return errors; }

    public static IdentityProblem validation(String field, String message) {
        return new IdentityProblem(422, "VALIDATION_FAILED", "The request is invalid",
                List.of(new FieldError(field, message)));
    }

    public static IdentityProblem unauthenticated() {
        return new IdentityProblem(401, "UNAUTHENTICATED", "Valid authentication is required");
    }

    public static IdentityProblem forbidden() {
        return new IdentityProblem(403, "FORBIDDEN", "This action is not permitted");
    }

    public record FieldError(String field, String message) {}

    // Keep failure counts and revocations even when authentication fails.
    public static final class Rejection extends IdentityProblem {
        public Rejection(int status, String code, String detail) {
            super(status, code, detail);
        }
    }
}
