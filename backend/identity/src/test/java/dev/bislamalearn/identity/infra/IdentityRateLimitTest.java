package dev.bislamalearn.identity.infra;

import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.IdentityProblem;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class IdentityRateLimitTest {
    static class Counts extends StringRedisTemplate {
        Long next;
        boolean unavailable;

        @Override public <T> T execute(RedisScript<T> script, List<String> keys, Object... args) {
            if (unavailable) throw new DataAccessResourceFailureException("offline fixture");
            assertEquals(1, keys.size());
            assertTrue(keys.getFirst().matches("idn:auth:[0-9a-f]{64}"));
            return script.getResultType().cast(next);
        }
    }

    @Test void cappedAndFailsClosedOnMissingCounter() {
        var counts = new Counts();
        var settings = new IdentitySettings("issuer", "aud", 900, 30, null, true, "", "", "", 10);
        var limiter = new AuthRateLimiter(counts, settings);
        counts.next = 10L;
        assertDoesNotThrow(() -> limiter.check("unit"));
        counts.next = 11L;
        assertEquals(429, assertThrows(IdentityProblem.class, () -> limiter.check("unit")).status());
        counts.next = null;
        assertEquals(503, assertThrows(IdentityProblem.class, () -> limiter.check("unit")).status());
        counts.unavailable = true;
        assertEquals(503, assertThrows(IdentityProblem.class, () -> limiter.check("unit")).status());
    }
}
