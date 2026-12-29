package dev.bislamalearn.identity.config;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** An invitation expires and covers one email. Account uniqueness prevents reuse. */
@Component
public final class RegistrationInvite {
    private final byte[] key;
    private final Clock clock;
    public RegistrationInvite(Environment env, Clock clock) {
        String configured = env.getProperty("YUMI_REGISTRATION_KEY", "");
        if (!configured.isEmpty() && !configured.matches("[0-9a-f]{64}")) {
            throw new IllegalStateException("Invalid registration configuration");
        }
        key = configured.isEmpty() ? null : HexFormat.of().parseHex(configured);
        this.clock = clock;
    }
    boolean enabled() { return key != null; }
    public boolean permits(String email, String supplied) {
        if (key == null || email == null || supplied == null ||
                !supplied.matches("[0-9]{10}\\.[0-9a-f]{64}")) return false;
        String expiry = supplied.substring(0, 10);
        long seconds = Long.parseLong(expiry);
        long now = clock.instant().getEpochSecond();
        if (seconds <= now || seconds - now > 86400) return false;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            String payload = "yumi-register-v1\n" + expiry + "\n" + email.strip().toLowerCase(Locale.ROOT);
            byte[] expected = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return MessageDigest.isEqual(expected, HexFormat.of().parseHex(supplied.substring(11)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Registration signer unavailable");
        }
    }
}
