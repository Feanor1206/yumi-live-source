package dev.bislamalearn.session.api;

import dev.bislamalearn.session.infra.NatsBus;
import dev.bislamalearn.session.infra.RedisSessionStore;
import dev.bislamalearn.session.infra.SessionHistory;
import java.util.Map;
import java.util.function.BooleanSupplier;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final SessionHistory history;
    private final RedisSessionStore redis;
    private final NatsBus nats;

    public HealthController(SessionHistory history, RedisSessionStore redis, NatsBus nats) {
        this.history = history;
        this.redis = redis;
        this.nats = nats;
    }

    @GetMapping("/healthz")
    public Map<String, String> live() {
        return Map.of("status", "ok");
    }

    @GetMapping("/readyz")
    public ResponseEntity<Map<String, Object>> ready() {
        var checks = Map.of("postgres", check(history::ready), "redis", check(redis::ready), "nats", check(nats::ready));
        boolean ready = checks.values().stream().allMatch("ok"::equals);
        return ResponseEntity.status(ready ? 200 : 503).body(Map.of("status", ready ? "ok" : "down", "checks", checks));
    }

    private static String check(BooleanSupplier health) {
        try {
            return health.getAsBoolean() ? "ok" : "down";
        } catch (RuntimeException unavailable) {
            return "down";
        }
    }
}
