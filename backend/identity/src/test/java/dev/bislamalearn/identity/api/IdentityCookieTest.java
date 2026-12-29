package dev.bislamalearn.identity.api;

import dev.bislamalearn.identity.config.IdentitySettings;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class IdentityCookieTest {
    @Test void refreshAndClearingHeadersHaveTheSameHostOnlyPolicy() {
        var settings = new IdentitySettings("issuer", "aud", 900, 30, null, true, "", "", "", 10);
        // An empty value is enough to check the cookie attributes.
        var controller = new IdentityController(null, null, settings, null, null, null, null);
        for (Duration age : List.of(Duration.ofDays(30), Duration.ZERO)) {
            String line = ReflectionTestUtils.invokeMethod(controller, "cookie", "", age);
            assertNotNull(line);
            var parts = List.of(line.split("; "));
            assertTrue(parts.containsAll(List.of("bl_refresh=", "Secure", "HttpOnly", "SameSite=Strict",
                    "Path=/api/identity/v1/auth", "Max-Age=" + age.toSeconds())));
            assertFalse(parts.stream().anyMatch(item -> item.startsWith("Domain=")));
        }
    }
}
