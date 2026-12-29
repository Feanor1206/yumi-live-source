package dev.bislamalearn.identity.config;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RegistrationInviteTest {
    static final String KEY = "28".repeat(32);
    static final long NOW = 1800000000;
    static final String MAIL = "learner@example.invalid";
    static final Clock CLOCK = Clock.fixed(Instant.ofEpochSecond(NOW), ZoneOffset.UTC);
    private String sign(String email, long expiry) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(HexFormat.of().parseHex(KEY), "HmacSHA256"));
        String signed = "yumi-register-v1\n" + expiry + "\n" + email;
        return expiry + "." + HexFormat.of().formatHex(mac.doFinal(signed.getBytes(StandardCharsets.UTF_8)));
    }
    @Test void failsClosedWithoutKey() throws Exception {
        var g = new RegistrationInvite(new MockEnvironment(), CLOCK);
        assertFalse(g.enabled());
        assertFalse(g.permits(MAIL, sign(MAIL, NOW+120)));
        assertThrows(IllegalStateException.class, () ->
            new RegistrationInvite(new MockEnvironment().withProperty("YUMI_REGISTRATION_KEY", "invalid"), CLOCK));
    }
    @Test void onlyIntendedRecipientAndWindow() throws Exception {
        var g = new RegistrationInvite(new MockEnvironment().withProperty("YUMI_REGISTRATION_KEY", KEY), CLOCK);
        String code = sign(MAIL, NOW+120);
        assertTrue(g.enabled());
        assertTrue(g.permits("  LEARNER@example.invalid ", code));
        assertFalse(g.permits("different@example.invalid", code));
        assertFalse(g.permits(MAIL, sign(MAIL,NOW)));
        assertFalse(g.permits(MAIL, sign(MAIL,NOW+86401)));
        assertFalse(g.permits(MAIL, code.substring(0, 12)));
        assertFalse(g.permits(MAIL, null));
        assertFalse(g.permits(MAIL, code.substring(0,12) + (code.charAt(12)=='a'?'b':'a') + code.substring(13)));
    }
}
