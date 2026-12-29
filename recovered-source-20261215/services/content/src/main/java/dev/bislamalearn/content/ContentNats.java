package dev.bislamalearn.content;

import io.nats.client.Connection;
import io.nats.client.Nats;
import io.nats.client.Options;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.Duration;

@Component
class ContentNats {
    private final Options options;
    private Connection connection;

    ContentNats(@Value("${content.nats-url}") String url) {
        options = new Options.Builder().server(url).connectionName("content")
                .connectionTimeout(Duration.ofMillis(700)).maxReconnects(-1).build();
    }

    synchronized Connection connection() throws IOException, InterruptedException {
        if (connection == null || connection.getStatus() == Connection.Status.CLOSED) {
            connection = Nats.connect(options);
        }
        if (connection.getStatus() != Connection.Status.CONNECTED) {
            throw new IOException("NATS is not connected");
        }
        return connection;
    }

    boolean ready() {
        try {
            return connection().getStatus() == Connection.Status.CONNECTED;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return false;
        } catch (IOException unavailable) {
            return false;
        }
    }

    @PreDestroy
    synchronized void close() throws InterruptedException {
        if (connection != null) {
            connection.close();
        }
    }
}
