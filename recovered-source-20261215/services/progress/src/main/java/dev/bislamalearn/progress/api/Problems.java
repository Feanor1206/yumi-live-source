package dev.bislamalearn.progress.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.databind.json.JsonMapper;

@RestControllerAdvice
public class Problems {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Problem(String type, String title, int status, String code, String detail, String instance,
                          String traceId) {}

    @ExceptionHandler({InvalidRequest.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<Problem> invalidRequest(Exception failure, HttpServletRequest request) {
        return respond(problem(422, "VALIDATION_FAILED", "A request parameter is invalid.", request));
    }

    @ExceptionHandler(DataAccessException.class)
    ResponseEntity<Problem> storageUnavailable(DataAccessException failure, HttpServletRequest request) {
        return respond(problem(503, "DEPENDENCY_UNAVAILABLE", "Progress storage is unavailable.", request));
    }

    public static void unauthorized(HttpServletRequest request, HttpServletResponse response, JsonMapper json) throws IOException {
        response.setStatus(401);
        response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), problem(401, "UNAUTHENTICATED", "A valid bearer token is required.", request));
    }

    public static boolean isUuid(String value) {
        try {
            return value != null && UUID.fromString(value).toString().equalsIgnoreCase(value);
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private static Problem problem(int status, String code, String detail, HttpServletRequest request) {
        String slug = code.toLowerCase(Locale.ROOT).replace('_', '-');
        return new Problem("https://bislama-learn.dev/problems/" + slug, HttpStatus.valueOf(status).getReasonPhrase(),
                status, code, detail, request.getRequestURI(), MDC.get("traceId"));
    }

    private static ResponseEntity<Problem> respond(Problem problem) {
        return ResponseEntity.status(problem.status()).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(problem);
    }

    static final class InvalidRequest extends RuntimeException {}
}
