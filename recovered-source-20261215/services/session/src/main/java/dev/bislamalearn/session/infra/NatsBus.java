package dev.bislamalearn.session.infra;

import dev.bislamalearn.session.config.SessionSettings;
import io.nats.client.Connection;
import io.nats.client.JetStream;
import io.nats.client.JetStreamApiException;
import io.nats.client.JetStreamOptions;
import io.nats.client.Nats;
import io.nats.client.Options;
import io.nats.client.PublishOptions;
import io.nats.client.impl.Headers;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.stereotype.Component;

@Component
public class NatsBus {
    private final Options options;
    private Connection connection;

    public NatsBus(SessionSettings settings) {
        options = new Options.Builder().server(settings.natsUrl()).connectionTimeout(Duration.ofSeconds(2))
                .maxReconnects(-1).reconnectWait(Duration.ofSeconds(1)).build();
    }

    public boolean ready() {
        try {
            return connection().getStatus() == Connection.Status.CONNECTED;
        } catch (RuntimeException unavailable) {
            return false;
        }
    }

    public JetStream jetStream() throws IOException {
        return connection().jetStream(JetStreamOptions.builder().requestTimeout(Duration.ofSeconds(2)).build());
    }

    public void publish(SessionEvents.Pending event) {
        var headers = new Headers().add("ce-type", event.type());
        if (!event.traceparent().isBlank()) {
            headers.add("traceparent", event.traceparent());
        }
        send(event.subject(), headers, event.payload().getBytes(StandardCharsets.UTF_8), event.id().toString());
    }

    public void deadLetter(String consumer, io.nats.client.Message message) {
        var headers = new Headers().add("Original-Subject", message.getSubject());
        send("dlq." + consumer, headers, message.getData(), consumer + "-" + message.metaData().streamSequence());
    }

    private void send(String subject, Headers headers, byte[] message, String id) {
        try {
            jetStream().publish(subject, headers, message, PublishOptions.builder().messageId(id).build());
        } catch (IOException | JetStreamApiException failure) {
            throw new IllegalStateException("JetStream did not acknowledge the event", failure);
        }
    }

    private synchronized Connection connection() {
        if (connection == null || connection.getStatus() == Connection.Status.CLOSED) {
            try {
                connection = Nats.connectReconnectOnConnect(options);
            } catch (IOException failure) {
                throw new IllegalStateException("Could not connect to NATS", failure);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("NATS connection interrupted", interrupted);
            }
        }
        return connection;
    }

    @PreDestroy
    public synchronized void close() throws InterruptedException {
        if (connection != null) {
            connection.close();
        }
    }
}
