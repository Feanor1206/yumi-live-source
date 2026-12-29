package dev.bislamalearn.identity.config;

import dev.bislamalearn.identity.app.IdentityService;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
class SeedAdministrator implements ApplicationRunner {
    private final IdentityService identity;
    private final IdentitySettings settings;
    private final Validator validator;

    SeedAdministrator(IdentityService identity, IdentitySettings settings, Validator validator) {
        this.identity = identity;
        this.settings = settings;
        this.validator = validator;
    }

    @Override
    public void run(ApplicationArguments args) {
        String email = settings.adminEmail();
        String password = settings.adminPassword();
        if (email.isBlank() && password.isBlank()) {
            return;
        }
        if (!validator.validate(new AdminEmail(email)).isEmpty() || password.isBlank()) {
            throw new IllegalArgumentException("Set a valid ADMIN_EMAIL and ADMIN_PASSWORD together");
        }
        identity.seedAdmin(email, password);
    }

    private record AdminEmail(@NotBlank @Email @Size(max = 254) String value) {}
}
