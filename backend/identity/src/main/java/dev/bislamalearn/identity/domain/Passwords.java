package dev.bislamalearn.identity.domain;

import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.stream.Collectors;

@Component
public class Passwords {
    private static final int MEMORY_KIB = 19 * 1024;
    private final Argon2PasswordEncoder encoder = new Argon2PasswordEncoder(16, 32, 1, MEMORY_KIB, 2);
    private final String dummyHash = encoder.encode(TokenSecrets.refreshToken());
    private final Semaphore hashing = new Semaphore(hashCapacity());
    private final Set<String> commonPasswords = readCommonPasswords();

    public String encodeNew(String password, String field) {
        int length = password.codePointCount(0, password.length());
        if (length < 8 || length > 128 || password.indexOf(0) >= 0) {
            throw IdentityProblem.validation(field, "Password must contain 8 through 128 characters");
        }
        byte[] digest = TokenSecrets.digest(password.strip().toLowerCase(Locale.ROOT));
        if (commonPasswords.contains(HexFormat.of().formatHex(digest))) {
            throw IdentityProblem.validation(field, "Choose a password that is not commonly used");
        }
        hashing.acquireUninterruptibly();
        try {
            return encoder.encode(password);
        } finally {
            hashing.release();
        }
    }

    public boolean matches(String password, String storedHash) {
        hashing.acquireUninterruptibly();
        try {
            boolean matched = encoder.matches(password, storedHash == null ? dummyHash : storedHash);
            return storedHash != null && matched;
        } finally {
            hashing.release();
        }
    }

    private static int hashCapacity() {
        Runtime runtime = Runtime.getRuntime();
        // Leave room for Argon2's temporary allocations and the service's live objects.
        long budget = runtime.maxMemory() / 16 / (MEMORY_KIB * 1024L);
        return (int) Math.max(1, Math.min(runtime.availableProcessors(), budget));
    }

    private static Set<String> readCommonPasswords() {
        InputStream resource = Passwords.class.getResourceAsStream("/common-passwords.sha256");
        if (resource == null) {
            throw new IllegalStateException("Common password policy is missing");
        }
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(resource, StandardCharsets.UTF_8))) {
            return reader.lines().collect(Collectors.toUnmodifiableSet());
        } catch (IOException error) {
            throw new IllegalStateException("Common password policy could not be loaded", error);
        }
    }
}
