package dev.bislamalearn.identity.domain;

import java.util.Locale;
import java.util.Set;

/** A username account’s internal address is never proof of email ownership. */
public final class UsernameIdentity {
    public static final String SUFFIX = "@learners.yumi.invalid";
    private static final Set<String> RESERVED = Set.of("admin", "administrator", "owner", "root", "support",
            "system", "moderator", "yumi", "staff", "security", "official", "reviewer", "native_speaker", "null", "anonymous");
    private UsernameIdentity() {}

    public static String alias(String supplied) {
        if (supplied == null || !supplied.matches("[A-Za-z0-9][A-Za-z0-9_]{2,23}"))
            throw IdentityProblem.validation("username", "Use 3–24 ASCII letters, digits or underscores, beginning with a letter or digit");
        String name = supplied.toLowerCase(Locale.ROOT);
        if (RESERVED.contains(name) || RESERVED.stream().anyMatch(r -> name.startsWith(r + "_")))
            throw IdentityProblem.validation("username", "Choose another username");
        return name + SUFFIX;
    }
    public static boolean reservedAddress(String value) {
        if (value == null) return false;
        // Compare variants with different case, spaces and trailing dots without changing stored addresses.
        return value.strip().toLowerCase(Locale.ROOT).replaceFirst("\\.+$", "").endsWith(SUFFIX);
    }
    public static boolean exactAlias(String value) {
        if (value == null || !value.endsWith(SUFFIX)) return false;
        try { return alias(value.substring(0, value.length() - SUFFIX.length())).equals(value); }
        catch (IdentityProblem invalid) { return false; }
    }
}
