package dev.bislamalearn.identity.infra;

import dev.bislamalearn.identity.domain.TokenSecrets;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "users")
public class Account {
    public static final Set<String> LEARNER_ROLES = Set.of("learner");
    public static final Set<String> ADMIN_ROLES = Set.of("learner", "native_speaker", "reviewer", "admin");
    private static final List<String> ROLE_ORDER = List.of("learner", "native_speaker", "reviewer", "admin");

    @Id
    private UUID id;
    @Column(columnDefinition = "citext", nullable = false)
    private String email;
    private String passwordHash;
    private String displayName;
    private String uiLang;
    private String timezone;
    private int dailyGoalXp;
    private UUID activeCourseId;
    private Instant createdAt;
    private Instant updatedAt;
    private Instant disabledAt;

    @ElementCollection
    @CollectionTable(name = "user_roles", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "role", nullable = false)
    private Set<String> roles = new HashSet<>();

    protected Account() {}

    public Account(String email, String passwordHash, String displayName, String uiLang, String timezone,
                   Set<String> roles, Instant now) {
        this.id = TokenSecrets.id();
        this.email = email;
        this.passwordHash = passwordHash;
        this.displayName = displayName;
        this.uiLang = uiLang;
        this.timezone = timezone;
        this.dailyGoalXp = 20;
        this.createdAt = now;
        this.updatedAt = now;
        this.roles.addAll(roles);
    }

    public UUID id() { return id; }
    public String passwordHash() { return passwordHash; }
    public boolean active() { return disabledAt == null; }
    public boolean isAdmin() { return roles.contains("admin"); }

    public void updateProfile(String displayName, String language, String zone, Integer goal,
                              boolean courseSupplied, UUID course, Instant now) {
        if (displayName != null) this.displayName = displayName;
        if (language != null) uiLang = language;
        if (zone != null) timezone = zone;
        if (goal != null) dailyGoalXp = goal;
        if (courseSupplied) activeCourseId = course;
        updatedAt = now;
    }

    public void setRoles(Set<String> updated, Instant now) {
        roles.clear();
        roles.addAll(updated);
        roles.add("learner");
        updatedAt = now;
    }

    public void changePassword(String hash, Instant now) {
        passwordHash = hash;
        updatedAt = now;
    }

    public View view() {
        List<String> orderedRoles = ROLE_ORDER.stream().filter(roles::contains).toList();
        return new View(id, email, displayName, orderedRoles, uiLang, timezone, dailyGoalXp, activeCourseId, createdAt);
    }

    public record View(UUID id, String email, String displayName, List<String> roles, String uiLang,
                       String timezone, int dailyGoalXp, UUID activeCourseId, Instant createdAt) {}
}
