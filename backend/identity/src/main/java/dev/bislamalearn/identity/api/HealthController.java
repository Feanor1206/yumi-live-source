package dev.bislamalearn.identity.api;

import dev.bislamalearn.identity.infra.IdentityOutbox;
import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.BooleanSupplier;

@RestController
class HealthController {
    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;
    private final IdentityOutbox outbox;
    private final ApplicationAvailability availability;

    HealthController(JdbcTemplate jdbc, StringRedisTemplate redis, IdentityOutbox outbox,
                     ApplicationAvailability availability) {
        this.jdbc = jdbc;
        this.redis = redis;
        this.outbox = outbox;
        this.availability = availability;
    }

    @GetMapping("/healthz")
    Map<String, String> liveness() {
        return Map.of("status", "ok");
    }

    @GetMapping("/readyz")
    ResponseEntity<Map<String, Object>> readiness() {
        Map<String, String> checks = new LinkedHashMap<>();
        checks.put("db", check(() -> Integer.valueOf(1).equals(jdbc.queryForObject("select 1", Integer.class))));
        checks.put("redis", check(() -> "PONG".equals(redis.execute((RedisCallback<String>) connection ->
                connection.commands().ping()))));
        checks.put("nats", check(outbox::ready));
        if (availability.getReadinessState() != ReadinessState.ACCEPTING_TRAFFIC) {
            checks.put("startup", "down");
        }
        boolean ready = !checks.containsValue("down");
        return ResponseEntity.status(ready ? 200 : 503)
                .body(Map.of("status", ready ? "ok" : "down", "checks", checks));
    }

    private static String check(BooleanSupplier check) {
        try {
            return check.getAsBoolean() ? "ok" : "down";
        } catch (RuntimeException error) {
            return "down";
        }
    }
}
