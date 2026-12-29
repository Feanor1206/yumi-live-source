package dev.bislamalearn.identity.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.bislamalearn.identity.domain.IdentityProblem;
import io.opentelemetry.api.trace.Span;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.util.List;
import java.util.Locale;

@RestControllerAdvice
public class ProblemResponses {
    private static final Logger LOG = LoggerFactory.getLogger(ProblemResponses.class);
    private final ObjectMapper json;

    ProblemResponses(ObjectMapper json) {
        this.json = json;
    }

    @ExceptionHandler(IdentityProblem.class)
    ResponseEntity<Body> applicationProblem(IdentityProblem problem, HttpServletRequest request) {
        return ResponseEntity.status(problem.status()).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(body(problem, request));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, HttpMediaTypeNotSupportedException.class})
    ResponseEntity<Body> invalidJsonBody(HttpServletRequest request) {
        return applicationProblem(IdentityProblem.validation("body", "Expected a valid JSON object"), request);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Body> unexpected(Exception error, HttpServletRequest request) {
        if (error instanceof ErrorResponse spring && spring.getStatusCode().is4xxClientError()) {
            return applicationProblem(new IdentityProblem(spring.getStatusCode().value(),
                    "REQUEST_REJECTED", "The HTTP request was rejected"), request);
        }
        LOG.error("Unhandled identity request failure: {}", error.getClass().getSimpleName());
        return applicationProblem(new IdentityProblem(500, "INTERNAL", "The request could not be completed"), request);
    }

    public void write(IdentityProblem problem, HttpServletRequest request, HttpServletResponse response)
            throws IOException {
        response.setStatus(problem.status());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        json.writeValue(response.getOutputStream(), body(problem, request));
    }

    private static Body body(IdentityProblem problem, HttpServletRequest request) {
        String code = problem.code();
        var trace = Span.current().getSpanContext();
        return new Body("urn:bislama:problem:" + code.toLowerCase(Locale.ROOT),
                HttpStatus.valueOf(problem.status()).getReasonPhrase(), problem.status(), code, problem.getMessage(),
                request.getRequestURI(), problem.errors().isEmpty() ? null : problem.errors(),
                trace.isValid() ? trace.getTraceId() : null);
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Body(String type, String title, int status, String code, String detail, String instance,
                List<IdentityProblem.FieldError> errors, String traceId) {}
}
