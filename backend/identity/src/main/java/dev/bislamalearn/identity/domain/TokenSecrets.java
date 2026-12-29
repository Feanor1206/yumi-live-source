package dev.bislamalearn.identity.domain;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

public final class TokenSecrets {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int NONCE_BYTES = 12;

    private final SecretKeySpec encryptionKey;

    public TokenSecrets(String configuredKey) {
        byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(configuredKey == null ? "" : configuredKey);
        } catch (IllegalArgumentException error) {
            throw invalidKey();
        }
        if (decoded.length != 32) {
            throw invalidKey();
        }
        encryptionKey = new SecretKeySpec(decoded, "AES");
    }

    public static UUID id() {
        long timestamp = System.currentTimeMillis() & 0xffffffffffffL;
        long high = (timestamp << 16) | 0x7000L | RANDOM.nextInt(1 << 12);
        long low = (RANDOM.nextLong() & 0x3fffffffffffffffL) | 0x8000000000000000L;
        return new UUID(high, low);
    }

    public static String refreshToken() {
        byte[] random = new byte[32];
        RANDOM.nextBytes(random);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(random);
    }

    public static byte[] digest(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException(error);
        }
    }

    public String encrypt(String kid, String pem) {
        byte[] nonce = new byte[NONCE_BYTES];
        RANDOM.nextBytes(nonce);
        try {
            Cipher cipher = cipher(Cipher.ENCRYPT_MODE, kid, nonce);
            byte[] encrypted = cipher.doFinal(pem.getBytes(StandardCharsets.UTF_8));
            byte[] combined = ByteBuffer.allocate(nonce.length + encrypted.length).put(nonce).put(encrypted).array();
            return Base64.getEncoder().encodeToString(combined);
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("Could not protect the signing key", error);
        }
    }

    public String decrypt(String kid, String value) {
        try {
            byte[] content = Base64.getDecoder().decode(value);
            if (content.length <= NONCE_BYTES) {
                throw new IllegalArgumentException();
            }
            Cipher cipher = cipher(Cipher.DECRYPT_MODE, kid, content);
            byte[] pem = cipher.doFinal(content, NONCE_BYTES, content.length - NONCE_BYTES);
            return new String(pem, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException error) {
            throw new IllegalStateException("Could not recover the signing key", error);
        }
    }

    private Cipher cipher(int mode, String kid, byte[] nonce) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, encryptionKey, new GCMParameterSpec(128, nonce, 0, NONCE_BYTES));
        cipher.updateAAD(kid.getBytes(StandardCharsets.UTF_8));
        return cipher;
    }

    private static IllegalArgumentException invalidKey() {
        return new IllegalArgumentException("KEY_ENCRYPTION_SECRET must encode exactly 32 bytes in base64");
    }
}
