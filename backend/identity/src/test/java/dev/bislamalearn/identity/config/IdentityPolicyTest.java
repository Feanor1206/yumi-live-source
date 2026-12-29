package dev.bislamalearn.identity.config;

import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.proc.BadJWTException;
import dev.bislamalearn.identity.domain.TokenSecrets;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.MappedJwtClaimSetConverter;

import java.time.Instant;
import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class IdentityPolicyTest {
    private static final Instant NOW = Instant.parse("2026-01-15T00:00:00Z");

    private static IdentitySettings settings(String issuer, String aud, long seconds, long days, boolean secure, int rate) {
        // These tests only read settings, so they need no signing key.
        return new IdentitySettings(issuer, aud, seconds, days, null, secure, "", "", "", rate);
    }

    @Test void secureDefaultsAreBounded() {
        assertDoesNotThrow(() -> settings("issuer", "aud", 900, 30, true, 10));
        assertThrows(IllegalArgumentException.class, () -> settings("issuer", "aud", 900, 30, false, 10));
        assertThrows(IllegalArgumentException.class, () -> settings(" ", "aud", 900, 30, true, 10));
        assertThrows(IllegalArgumentException.class, () -> settings("issuer", "", 900, 30, true, 10));
        assertThrows(IllegalArgumentException.class, () -> settings("issuer", "aud", 901, 30, true, 10));
        assertThrows(IllegalArgumentException.class, () -> settings("issuer", "aud", 900, 31, true, 10));
        assertThrows(IllegalArgumentException.class, () -> settings("issuer", "aud", 900, 30, true, 11));
        assertThrows(IllegalArgumentException.class, () -> settings("issuer", "aud", 0, 30, true, 10));
    }

    @Test void noAccountBootstrapOrMissingKey() {
        assertThrows(IllegalArgumentException.class,
                () -> new IdentitySettings("issuer", "aud", 900, 30, null, true, "set", "", "", 10));
        assertThrows(IllegalArgumentException.class,
                () -> new IdentitySettings("issuer", "aud", 900, 30, null, true, "", "set", "", 10));
        assertThrows(IllegalArgumentException.class, () -> new TokenSecrets(null));
        assertThrows(IllegalArgumentException.class, () -> new TokenSecrets(""));
    }

    // Only the timestamps matter for expiry checks.
    private static JWTClaimsSet lifetime(long start, long ttl) {
        return new JWTClaimsSet.Builder().issueTime(Date.from(NOW.plusSeconds(start)))
                .expirationTime(Date.from(NOW.plusSeconds(start + ttl))).build();
    }

    @Test void timeBudgetAndSkew() {
        assertDoesNotThrow(() -> SecurityConfig.verifyLifetime(lifetime(0, 900), NOW, 900));
        assertDoesNotThrow(() -> SecurityConfig.verifyLifetime(lifetime(30, 30), NOW, 900));
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(lifetime(31, 30), NOW, 900));
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(lifetime(0, 901), NOW, 900));
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(lifetime(0, 0), NOW, 900));
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(lifetime(0, -1), NOW, 900));
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(lifetime(0, 601), NOW, 600));
    }

    @Test void rawIssueAndExpirationTimesAreMandatoryBeforeSpringDefaults() {
        var expOnly = new JWTClaimsSet.Builder().expirationTime(Date.from(NOW.plusSeconds(60))).build();
        var iatOnly = new JWTClaimsSet.Builder().issueTime(Date.from(NOW)).build();
        var mapped = MappedJwtClaimSetConverter.withDefaults(Map.of()).convert(expOnly.getClaims());
        assertEquals(NOW.plusSeconds(59), mapped.get("iat"), "review converter behavior after library upgrades");
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(expOnly, NOW, 900));
        assertThrows(BadJWTException.class, () -> SecurityConfig.verifyLifetime(iatOnly, NOW, 900));
    }
}
