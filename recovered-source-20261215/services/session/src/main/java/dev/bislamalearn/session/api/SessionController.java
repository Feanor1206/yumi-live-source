package dev.bislamalearn.session.api;

import dev.bislamalearn.session.app.SessionService;
import dev.bislamalearn.session.domain.SessionFault;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

import static dev.bislamalearn.session.domain.SessionModels.*;

@RestController
public class SessionController {
    private final SessionService sessions;

    public SessionController(SessionService sessions) {
        this.sessions = sessions;
    }

    public record StartRequest(@NotNull UUID courseId, @NotBlank String kind, UUID lessonId,
                               @NotBlank @Size(max = 64) String clientTz, Boolean allowListen, Boolean allowSpeak) {}

    public record AnswerRequest(@NotNull String exerciseId, @NotNull JsonNode response,
                                @NotNull @Min(0) @Max(3_600_000) Integer responseMs, @Min(0) Integer hintsUsed) {}

    @PostMapping("/v1/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    public Session start(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody StartRequest request) {
        return sessions.start(user(jwt), request.courseId(), request.kind(), request.lessonId(), request.clientTz(),
                !Boolean.FALSE.equals(request.allowListen()), !Boolean.FALSE.equals(request.allowSpeak()));
    }

    @GetMapping("/v1/sessions/{session_id}")
    public Session get(@AuthenticationPrincipal Jwt jwt, @PathVariable("session_id") UUID id) {
        return sessions.get(user(jwt), id);
    }

    @PostMapping("/v1/sessions/{session_id}/answers")
    public AnswerResult answer(@AuthenticationPrincipal Jwt jwt, @PathVariable("session_id") UUID id,
                               @Valid @RequestBody AnswerRequest request) {
        return sessions.answer(user(jwt), id, request.exerciseId(), parse(request.response()), request.responseMs(),
                request.hintsUsed() == null ? 0 : request.hintsUsed());
    }

    @PostMapping("/v1/sessions/{session_id}/complete")
    public SessionSummary complete(@AuthenticationPrincipal Jwt jwt, @PathVariable("session_id") UUID id) {
        return sessions.complete(user(jwt), id);
    }

    @GetMapping("/v1/me/sessions")
    public Page history(@AuthenticationPrincipal Jwt jwt, @RequestParam(name = "course_id", required = false) UUID course,
                        @RequestParam(defaultValue = "20") int limit, @RequestParam(required = false) String cursor) {
        return sessions.history(user(jwt), course, limit, cursor);
    }

    private static Answer parse(JsonNode response) {
        if (!response.isObject() || response.size() != 1) {
            throw invalid();
        }
        var field = response.properties().iterator().next();
        var value = field.getValue();
        return switch (field.getKey()) {
            case "text" -> new Answer(text(value, 500), null, null, null, null);
            case "choice_id" -> new Answer(null, text(value, Integer.MAX_VALUE), null, null, null);
            case "tile_ids" -> new Answer(null, null, array(value, 40).stream().map(item -> text(item, Integer.MAX_VALUE)).toList(), null, null);
            case "pairs" -> new Answer(null, null, null, array(value, 10).stream()
                    .map(pair -> new Pair(text(pair.path("left_id"), Integer.MAX_VALUE),
                            text(pair.path("right_id"), Integer.MAX_VALUE))).toList(), null);
            case "audio_key" -> new Answer(null, null, null, null, text(value, 300));
            default -> throw invalid();
        };
    }

    private static List<JsonNode> array(JsonNode node, int max) {
        if (!node.isArray() || node.size() > max) {
            throw invalid();
        }
        var values = new ArrayList<JsonNode>();
        node.forEach(values::add);
        return values;
    }

    private static String text(JsonNode node, int max) {
        if (!node.isString() || node.asString().codePointCount(0, node.asString().length()) > max) {
            throw invalid();
        }
        return node.asString();
    }

    private static SessionFault invalid() {
        return SessionFault.invalid("The answer response is invalid.");
    }

    private static UUID user(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
