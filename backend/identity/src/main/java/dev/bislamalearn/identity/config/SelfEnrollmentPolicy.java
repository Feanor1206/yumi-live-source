package dev.bislamalearn.identity.config;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Public enrollment needs a separate opt-in and still requires the private invitation settings. */
@Component
public final class SelfEnrollmentPolicy {
    private final boolean enabled;
    public SelfEnrollmentPolicy(Environment environment, InvitePolicy invite) {
        String mode = environment.getProperty("YUMI_SELF_ENROLLMENT_PROFILE", "");
        enabled = !mode.isEmpty();
        if (enabled && (!"learner-username-v1".equals(mode) || !invite.active() || !invite.invite().isEmpty()))
            throw new IllegalStateException("Public learner enrollment configuration rejected");
    }
    public boolean enabled() { return enabled; }
}
