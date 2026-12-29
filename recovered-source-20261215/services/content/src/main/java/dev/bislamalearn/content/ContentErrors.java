package dev.bislamalearn.content;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingRequestValueException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.databind.node.ObjectNode;

@RestControllerAdvice
class ContentErrors {
    @ExceptionHandler(ContentProblem.class)
    ResponseEntity<ObjectNode> contractError(ContentProblem problem, HttpServletRequest request) {
        return ResponseEntity.status(problem.status)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem.response(request.getRequestURI(), MDC.get("traceId")));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MissingRequestValueException.class,
            MethodArgumentTypeMismatchException.class})
    ResponseEntity<ObjectNode> invalidRequest(Exception failure, HttpServletRequest request) {
        String field = failure instanceof MethodArgumentTypeMismatchException mismatch ? mismatch.getName() : "request";
        return contractError(ContentProblem.validation(field, "Invalid or missing request value"), request);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ObjectNode> invalidState(HttpServletRequest request) {
        return contractError(ContentProblem.validation("request", "Duplicate or invalid content relationship"), request);
    }

    @ExceptionHandler(TransientDataAccessException.class)
    ResponseEntity<ObjectNode> dataUnavailable(HttpServletRequest request) {
        return contractError(new ContentProblem(503, "DEPENDENCY_UNAVAILABLE", "Content storage is temporarily unavailable"),
                request);
    }
}
