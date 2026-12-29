package dev.bislamalearn.identity.infra;

import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.TokenSecrets;
import io.nats.client.Connection;
import io.nats.client.JetStream;
import io.nats.client.Nats;
import io.nats.client.Options;
import io.nats.client.impl.Headers;
import io.nats.client.impl.NatsMessage;
import io.opentelemetry.api.trace.Span;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Component
public class IdentityOutbox {
    private static final Logger LOG = LoggerFactory.getLogger(IdentityOutbox.class);
    private static final TypeReference<Map<String, String>> HEADER_TYPE = new TypeReference<>() {};

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final Connection nats;

    IdentityOutbox(JdbcTemplate jdbc, ObjectMapper json, IdentitySettings settings)
            throws IOException, InterruptedException {
        this.jdbc = jdbc;
        this.json = json;
        Options options = new Options.Builder()
                .server(settings.natsUrl())
                .connectionTimeout(Duration.ofSeconds(2))
                .reconnectWait(Duration.ofSeconds(1))
                .maxReconnects(-1)
                .build();
        this.nats = Nats.connectReconnectOnConnect(options);
    }

    public boolean ready() {
        return nats.getStatus() == Connection.Status.CONNECTED;
    }

    public void registered(Account.View account, Instant now) {
        enqueue(account, now, "registered");
    }

    public void updated(Account.View account, Instant now) {
        enqueue(account, now, "updated");
    }

    private void enqueue(Account.View account, Instant now, String action) {
        UUID id = TokenSecrets.id();
        String type = "identity.user." + action + ".v1";
        Map<String, Object> data = Map.of(
                "user_id", account.id(), "display_name", account.displayName(), "timezone", account.timezone(),
                "ui_lang", account.uiLang(), "daily_goal_xp", account.dailyGoalXp(), "roles", account.roles(),
                action + "_at", now.toString());
        Map<String, Object> envelope = Map.of(
                "specversion", "1.0", "id", id, "source", "identity", "type", type, "time", now.toString(),
                "subject", account.id().toString(), "datacontenttype", "application/json",
                "dataschema", "contracts/events/" + type + ".schema.json", "data", data);
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("ce-type", type);
        var trace = Span.current().getSpanContext();
        if (trace.isValid()) {
            headers.put("traceparent", "00-" + trace.getTraceId() + "-" + trace.getSpanId() + "-"
                    + trace.getTraceFlags().asHex());
            String state = trace.getTraceState().asMap().entrySet().stream()
                    .map(entry -> entry.getKey() + "=" + entry.getValue()).collect(Collectors.joining(","));
            if (!state.isEmpty()) {
                headers.put("tracestate", state);
            }
        }
        jdbc.update("insert into outbox(id, subject, payload, headers) values (?, ?, ?::jsonb, ?::jsonb)",
                id, "evt.identity.user." + action, json.writeValueAsString(envelope), json.writeValueAsString(headers));
    }

    @Scheduled(fixedDelayString = "${identity.outbox-poll-ms:200}")
    @Transactional
    public void relay() {
        if (!ready()) {
            return;
        }
        var pending = jdbc.query("""
                select id, subject, payload, headers from outbox
                where published_at is null order by created_at limit 100 for update skip locked
                """, (row, index) -> new Event(row.getObject("id", UUID.class), row.getString("subject"),
                row.getString("payload"), row.getString("headers")));
        if (pending.isEmpty()) {
            return;
        }
        JetStream stream;
        try {
            stream = nats.jetStream();
        } catch (IOException error) {
            LOG.warn("JetStream context unavailable: {}", error.getClass().getSimpleName());
            return;
        }
        for (Event event : pending) {
            try {
                Headers headers = new Headers();
                json.readValue(event.headers(), HEADER_TYPE).forEach(headers::add);
                headers.add("Nats-Msg-Id", event.id().toString());
                var message = NatsMessage.builder().subject(event.subject()).headers(headers)
                        .data(event.payload().getBytes(StandardCharsets.UTF_8)).build();
                stream.publish(message);
                jdbc.update("update outbox set published_at = now() where id = ?", event.id());
            } catch (IOException | io.nats.client.JetStreamApiException error) {
                jdbc.update("update outbox set attempts = attempts + 1 where id = ?", event.id());
                LOG.warn("JetStream delivery deferred for {} ({})", event.subject(), error.getClass().getSimpleName());
                break;
            }
        }
    }

    @Scheduled(fixedDelay = 3_600_000)
    public void cleanSentEvents() {
        jdbc.update("delete from outbox where published_at < now() - interval '3 days'");
    }

    @PreDestroy
    void close() {
        try {
            nats.close();
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        }
    }

    private record Event(UUID id, String subject, String payload, String headers) {}
}
