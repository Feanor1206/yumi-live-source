package dev.bislamalearn.session.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.bislamalearn.session.domain.SessionFault;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Locale;
import org.slf4j.MDC;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.databind.json.JsonMapper;

@RestControllerAdvice
public class Problems {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Problem(String type, String title, int status, String code, String detail, String instance,
                          String traceId) {}

    @ExceptionHandler(SessionFault.class)
    public ResponseEntity<Problem> sessionError(SessionFault failure, HttpServletRequest request) {
        return response(failure, request);
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class,
            HandlerMethodValidationException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Problem> invalidRequest(Exception error, HttpServletRequest request) {
        return response(SessionFault.invalid("A request field is missing or invalid."), request);
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Problem> storageError(DataAccessException error, HttpServletRequest request) {
        return response(SessionFault.dependencyUnavailable(), request);
    }

    public static void unauthorized(HttpServletRequest request, HttpServletResponse response, JsonMapper json) throws IOException {
        var problem = problem(new SessionFault(401, "UNAUTHENTICATED", "A valid bearer token is required."), request);
        response.setStatus(problem.status());
        response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), problem);
    }

    private static ResponseEntity<Problem> response(SessionFault failure, HttpServletRequest request) {
        return ResponseEntity.status(failure.status()).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem(failure, request));
    }

    private static Problem problem(SessionFault failure, HttpServletRequest request) {
        String slug = failure.code().toLowerCase(Locale.ROOT).replace('_', '-');
        return new Problem("https://bislama-learn.dev/problems/" + slug,
                HttpStatus.valueOf(failure.status()).getReasonPhrase(), failure.status(), failure.code(),
                failure.getMessage(), request.getRequestURI(), MDC.get("traceId"));
    }
}
