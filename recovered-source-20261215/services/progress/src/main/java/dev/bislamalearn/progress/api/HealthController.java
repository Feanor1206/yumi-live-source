package dev.bislamalearn.progress.api;

import dev.bislamalearn.progress.infra.EventWorker;
import java.util.Map;
import java.util.function.BooleanSupplier;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {
    private final JdbcClient db;
    private final StringRedisTemplate redis;
    private final EventWorker worker;

    HealthController(JdbcClient db, StringRedisTemplate redis, EventWorker worker) {
        this.db = db;
        this.redis = redis;
        this.worker = worker;
    }

    @GetMapping("/healthz")
    Map<String, String> live() {
        return Map.of("status", "ok");
    }

    @GetMapping("/readyz")
    ResponseEntity<Map<String, Object>> ready() {
        var checks = Map.of("postgres", check(() -> db.sql("SELECT EXISTS (SELECT 1 FROM flyway_schema_history WHERE success)")
                        .query(Boolean.class).single()),
                "redis", check(() -> "PONG".equals(redis.execute((RedisCallback<String>) connection -> connection.ping()))),
                "nats", check(worker::ready));
        boolean healthy = checks.values().stream().allMatch("ok"::equals);
        return ResponseEntity.status(healthy ? 200 : 503).body(Map.of("status", healthy ? "ok" : "down", "checks", checks));
    }

    private static String check(BooleanSupplier operation) {
        try {
            return operation.getAsBoolean() ? "ok" : "down";
        } catch (RuntimeException unavailable) {
            return "down";
        }
    }
}
