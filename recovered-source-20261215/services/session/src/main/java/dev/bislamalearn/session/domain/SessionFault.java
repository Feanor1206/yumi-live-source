package dev.bislamalearn.session.domain;

public final class SessionFault extends RuntimeException {
    private final int status;
    private final String code;

    public SessionFault(int status, String code, String detail) {
        super(detail);
        this.status = status;
        this.code = code;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }

    public static SessionFault invalid(String detail) {
        return new SessionFault(422, "VALIDATION_FAILED", detail);
    }

    public static SessionFault notFound() {
        return new SessionFault(404, "NOT_FOUND", "The requested resource does not exist.");
    }

    public static SessionFault expired() {
        return new SessionFault(410, "SESSION_EXPIRED", "The session has expired.");
    }

    public static SessionFault nothingToReview() {
        return new SessionFault(409, "NOTHING_TO_REVIEW", "There are no available concepts to review.");
    }

    public static SessionFault contentUnavailable() {
        return new SessionFault(503, "CONTENT_UNAVAILABLE", "Content is temporarily unavailable.");
    }

    public static SessionFault dependencyUnavailable() {
        return new SessionFault(503, "DEPENDENCY_UNAVAILABLE", "A required dependency is temporarily unavailable.");
    }
}
