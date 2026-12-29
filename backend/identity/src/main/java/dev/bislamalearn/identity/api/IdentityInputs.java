package dev.bislamalearn.identity.api;

import dev.bislamalearn.identity.domain.IdentityCommands.Credentials;
import dev.bislamalearn.identity.domain.IdentityCommands.PasswordChange;
import dev.bislamalearn.identity.domain.IdentityCommands.ProfilePatch;
import dev.bislamalearn.identity.domain.IdentityCommands.Register;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.domain.UsernameIdentity;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Email;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Component
public class IdentityInputs {
    private static final Set<String> LANGUAGES = Set.of("en", "vi");
    private static final Set<Integer> GOALS = Set.of(10, 20, 30, 50);
    private static final Set<String> ROLES = Set.of("learner", "native_speaker", "reviewer", "admin");
    private static final Set<String> ZONES = ZoneId.getAvailableZoneIds();
    private final Validator validator;

    IdentityInputs(Validator validator) {
        this.validator = validator;
    }

    Register register(JsonNode body) {
        requireObject(body);
        String mail = text(body.get("email"), "email", 1, 254);
        if (UsernameIdentity.reservedAddress(mail))
            throw IdentityProblem.validation("email", "This identifier is reserved for username accounts");
        return new Register(email(body.get("email")), text(body.get("password"), "password", 8, 128),
                displayName(body.get("display_name")), language(body.get("ui_lang")), timezone(body.get("timezone")));
    }

    Register registerPublic(JsonNode body) {
        requireObject(body);
        Set<String> fields = Set.of("username", "display_name", "password", "ui_lang", "timezone");
        if (body.size() != fields.size() || fields.stream().anyMatch(field -> !body.has(field)))
            throw IdentityProblem.validation("body", "Supply only username, display_name, password, ui_lang and timezone");
        String alias = UsernameIdentity.alias(text(body.get("username"), "username", 3, 24));
        return new Register(alias, text(body.get("password"), "password", 12, 128),
                displayName(body.get("display_name")), language(body.get("ui_lang")), timezone(body.get("timezone")));
    }

    Credentials login(JsonNode body) {
        requireObject(body);
        String supplied = text(body.get("email"), "email", 1, 254);
        String identifier;
        if (supplied.indexOf('@') >= 0) {
            if (UsernameIdentity.reservedAddress(supplied))
                throw IdentityProblem.validation("email", "Sign in with your username instead");
            identifier = email(body.get("email"));
        } else {
            identifier = UsernameIdentity.alias(supplied);
        }
        return new Credentials(identifier, text(body.get("password"), "password", 1, 128));
    }

    PasswordChange passwordChange(JsonNode body) {
        requireObject(body);
        return new PasswordChange(text(body.get("current_password"), "current_password", 0, 128),
                text(body.get("new_password"), "new_password", 8, 128));
    }

    ProfilePatch patch(JsonNode body) {
        requireObject(body);
        if (body.isEmpty()) {
            throw IdentityProblem.validation("body", "Supply at least one field");
        }
        String name = body.has("display_name") ? displayName(body.get("display_name")) : null;
        String ui = body.has("ui_lang") ? language(body.get("ui_lang")) : null;
        String zone = body.has("timezone") ? timezone(body.get("timezone")) : null;
        Integer goal = body.has("daily_goal_xp") ? dailyGoal(body.get("daily_goal_xp")) : null;
        JsonNode course = body.get("active_course_id");
        UUID courseId = course == null || course.isNull() ? null
                : uuid(text(course, "active_course_id", 36, 36), "active_course_id");
        return new ProfilePatch(name, ui, zone, goal, course != null, courseId);
    }

    Set<String> roles(JsonNode body) {
        requireObject(body);
        JsonNode values = body.get("roles");
        if (values == null || !values.isArray()) {
            throw IdentityProblem.validation("roles", "Expected a list of roles");
        }
        Set<String> roles = new LinkedHashSet<>();
        for (JsonNode item : values) {
            String role = text(item, "roles", 1, 20);
            if (!ROLES.contains(role) || !roles.add(role)) {
                throw IdentityProblem.validation("roles", "Roles must be recognized and unique");
            }
        }
        roles.add("learner");
        return Set.copyOf(roles);
    }

    static UUID uuid(String value, String field) {
        try {
            UUID uuid = UUID.fromString(value);
            if (!uuid.toString().equalsIgnoreCase(value)) {
                throw new IllegalArgumentException();
            }
            return uuid;
        } catch (IllegalArgumentException error) {
            throw IdentityProblem.validation(field, "Expected a UUID");
        }
    }

    private static void requireObject(JsonNode body) {
        if (body == null || !body.isObject()) {
            throw IdentityProblem.validation("body", "Expected an object");
        }
    }

    private String email(JsonNode value) {
        String email = text(value, "email", 1, 254);
        if (!validator.validate(new EmailAddress(email)).isEmpty()) {
            throw IdentityProblem.validation("email", "Enter a valid email address");
        }
        return email.toLowerCase(Locale.ROOT);
    }

    private static String displayName(JsonNode value) {
        String name = text(value, "display_name", 1, 40).strip();
        if (name.isEmpty()) {
            throw IdentityProblem.validation("display_name", "Display name cannot be blank");
        }
        return name;
    }

    private static String language(JsonNode value) {
        String language = text(value, "ui_lang", 2, 2);
        if (!LANGUAGES.contains(language)) {
            throw IdentityProblem.validation("ui_lang", "Choose vi or en");
        }
        return language;
    }

    private static String timezone(JsonNode value) {
        String timezone = text(value, "timezone", 1, 64);
        if (!ZONES.contains(timezone)) {
            throw IdentityProblem.validation("timezone", "Choose an IANA time zone");
        }
        return timezone;
    }

    private static int dailyGoal(JsonNode value) {
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt() || !GOALS.contains(value.intValue())) {
            throw IdentityProblem.validation("daily_goal_xp", "Choose 10, 20, 30 or 50");
        }
        return value.intValue();
    }

    private static String text(JsonNode value, String field, int min, int max) {
        if (value == null || !value.isTextual()) {
            throw IdentityProblem.validation(field, "Expected a string");
        }
        String text = value.stringValue();
        int length = text.codePointCount(0, text.length());
        if (length < min || length > max || text.indexOf(0) >= 0) {
            throw IdentityProblem.validation(field, "String length or characters are invalid");
        }
        return text;
    }

    private record EmailAddress(@Email String value) {}
}
