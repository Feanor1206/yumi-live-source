package dev.bislamalearn.progress.infra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.Mockito.mock;

import dev.bislamalearn.progress.domain.ProgressEvent;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

class ProgressEventsTest {
    @Test
    void packagedSchemasMatchCanonicalContracts() throws IOException {
        for (String type : List.of("envelope", "identity.user.registered.v1", "identity.user.updated.v1",
                "session.completed.v1", "contribution.reviewed.v1", "contribution.vote.cast.v1",
                "progress.xp.awarded.v1", "progress.streak.changed.v1")) {
            String file = type + ".schema.json";
            try (var packaged = getClass().getResourceAsStream("/progress-events/" + file)) {
                assertThat(packaged).isNotNull();
                String contract = Files.readString(Path.of("..", "..", "contracts", "events", file)).replace("\r\n", "\n");
                assertThat(new String(packaged.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n")).isEqualTo(contract);
            }
        }
    }

    @Test
    void parsesCanonicalVotesAndRejectsInvalidEnvelopeOrPayload() {
        var json = new JsonMapper();
        var events = new ProgressEvents(mock(JdbcClient.class), json, mock(Tracer.class), mock(Propagator.class), Clock.systemUTC());
        UUID user = UUID.randomUUID();
        UUID vote = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-02T14:20:00Z");
        UUID id = ProgressEvents.newId(now);
        var data = Map.of("vote_id", vote, "contribution_id", UUID.randomUUID(), "voter_id", user, "vote", "up", "cast_at", now.toString());
        var message = Map.of("specversion", "1.0", "datacontenttype", "application/json", "type", ProgressEvents.VOTED,
                "source", "contribution", "id", id, "time", now.toString(), "data", data);
        byte[] encoded = json.writeValueAsBytes(message);
        assertThat(events.parse(ProgressEvents.VOTED, encoded)).isEqualTo(new ProgressEvent.Vote(id, user, vote, now));
        assertThat(id.version()).isEqualTo(7);
        assertThatIllegalArgumentException().isThrownBy(() -> events.parse(ProgressEvents.REVIEWED, encoded));
        assertThatIllegalArgumentException().isThrownBy(() -> events.parse(ProgressEvents.VOTED,
                new String(encoded, StandardCharsets.UTF_8).replace("\"up\"", "\"unknown\"").getBytes(StandardCharsets.UTF_8)));
    }
}
