package dev.bislamalearn.identity.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("identity")
public record IdentitySettings(String issuer, String audience, long accessTtlSeconds, long refreshTtlDays,
                               String keyEncryptionSecret, boolean cookieSecure, String adminEmail,
                               String adminPassword, String natsUrl, int authLimitPerMinute) {
    public IdentitySettings {
        if (!cookieSecure || issuer == null || issuer.isBlank() || audience == null || audience.isBlank()
                || accessTtlSeconds < 1 || accessTtlSeconds > 900 || refreshTtlDays < 1 || refreshTtlDays > 30
                || authLimitPerMinute < 1 || authLimitPerMinute > 10) {
            throw new IllegalArgumentException("Unsafe identity policy");
        }
        if ((adminEmail != null && !adminEmail.isBlank()) || (adminPassword != null && !adminPassword.isBlank())) {
            throw new IllegalArgumentException("Admin bootstrap is disabled in the Android profile");
        }
    }

    @Override
    public String toString() {
        return "IdentitySettings";
    }
}
