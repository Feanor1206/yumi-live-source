package dev.bislamalearn.identity.domain;

import java.util.UUID;

public final class IdentityCommands {
    private IdentityCommands() {}

    public record Register(String email, String password, String displayName, String uiLang, String timezone) {}

    public record Credentials(String email, String password) {}

    public record PasswordChange(String currentPassword, String newPassword) {}

    public record ProfilePatch(String displayName, String uiLang, String timezone, Integer dailyGoalXp,
                               boolean courseSupplied, UUID activeCourseId) {}
}
