package dev.bislamalearn.session.infra;

import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.dialect.Dialects;
import dev.bislamalearn.session.config.RequestTracing;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

import static dev.bislamalearn.session.domain.SessionModels.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SessionEventsTest {
    private static final Path DIRECTORY = Path.of("..", "..", "contracts", "events");
    private static final String PREFIX = "https://bislama-learn.dev/events/";

    @Test
    void emitsBothPayloadsWithinTheCanonicalEventSchemas() {
        Instant when = Instant.parse("2026-12-02T06:30:45Z");
        var tracing = mock(RequestTracing.class);
        when(tracing.traceparent()).thenReturn("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
        var mapper = JsonMapper.builder().propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE).build();
        var events = new SessionEvents(mapper, tracing);
        UUID user = SessionEvents.newId(when.minusSeconds(60));
        var session = SessionEvents.newId(when.minusSeconds(45));
        UUID course = UUID.randomUUID();
        UUID concept = UUID.randomUUID();
        UUID lesson = UUID.randomUUID();
        var state = new State(session, user, course, lesson, "lesson", "Asia/Ho_Chi_Minh",
                when.minusSeconds(45).toString(), when.plusSeconds(7200).toString(), List.of(), Map.of(), Map.of(), null);
        var exercise = new Exercise("8esABzfB5Y40", "multiple_choice", "recognize", List.of(concept),
                "bi", "vi", "SELECT_MEANING", null, null, null, null, null, null, false);

        var answer = events.answer(state, exercise, "correct", List.of(new GradeItem(concept, "recognize", 3)), 900, 0, when);
        var summary = new SessionSummary(session, "lesson", course, lesson, 12, 0, 0, 0, 12, 1.0, true,
                45_000, 15, when.toString());
        var complete = events.completed(state, summary);
        for (var pending : List.of(answer, complete)) {
            var schema = registry().getSchema(SchemaLocation.of(PREFIX + pending.type() + ".schema.json"));
            assertThat(schema.validate(mapper.readTree(pending.payload()))).isEmpty();
            assertThat(pending.id().version()).isEqualTo(7);
            assertThat(pending.id().variant()).isEqualTo(2);
            assertThat(pending.traceparent()).startsWith("00-4bf92");
        }
    }

    private static SchemaRegistry registry() {
        return SchemaRegistry.withDialect(Dialects.getDraft202012(), builder -> builder.schemas(location -> {
            if (!location.startsWith(PREFIX)) {
                return null;
            }
            try {
                return Files.readString(DIRECTORY.resolve(location.substring(PREFIX.length())));
            } catch (IOException error) {
                throw new UncheckedIOException(error);
            }
        }));
    }
}
