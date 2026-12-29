package dev.bislamalearn.identity.app;

import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.IdentityCommands.Credentials;
import dev.bislamalearn.identity.domain.IdentityCommands.PasswordChange;
import dev.bislamalearn.identity.domain.IdentityCommands.ProfilePatch;
import dev.bislamalearn.identity.domain.IdentityCommands.Register;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.domain.UsernameIdentity;
import dev.bislamalearn.identity.domain.Passwords;
import dev.bislamalearn.identity.domain.TokenSecrets;
import dev.bislamalearn.identity.infra.Account;
import dev.bislamalearn.identity.infra.Accounts;
import dev.bislamalearn.identity.infra.AuthStore;
import dev.bislamalearn.identity.infra.IdentityOutbox;
import dev.bislamalearn.identity.infra.SigningKeys;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class IdentityService {
    private static final int MAX_LOGIN_FAILURES = 10;
    private static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);
    private static final UUID ZERO_CURSOR = new UUID(0L, 0L);

    private final Accounts accounts;
    private final AuthStore auth;
    private final Passwords passwords;
    private final SigningKeys signingKeys;
    private final IdentityOutbox outbox;
    private final TransactionTemplate registrationTransaction;
    private final Clock clock;
    private final long accessTtl;
    private final Duration refreshTtl;

    IdentityService(Accounts accounts, AuthStore auth, Passwords passwords, SigningKeys signingKeys,
                    IdentityOutbox outbox, PlatformTransactionManager transactions, Clock clock, IdentitySettings settings) {
        this.accounts = accounts;
        this.auth = auth;
        this.passwords = passwords;
        this.signingKeys = signingKeys;
        this.outbox = outbox;
        this.registrationTransaction = new TransactionTemplate(transactions);
        this.clock = clock;
        this.accessTtl = settings.accessTtlSeconds();
        this.refreshTtl = Duration.ofDays(settings.refreshTtlDays());
    }

    public SessionTokens register(Register request, String userAgent) {
        if (UsernameIdentity.reservedAddress(request.email()))
            throw IdentityProblem.validation("email", "This identifier is reserved for username accounts");
        return registerLearner(request, userAgent, false);
    }

    public SessionTokens registerPublic(Register request, String userAgent) {
        if (!UsernameIdentity.exactAlias(request.email())) throw IdentityProblem.forbidden();
        // Reserve the first account for the approved owner.
        if (accounts.count() == 0) throw IdentityProblem.forbidden();
        return registerLearner(request, userAgent, true);
    }

    private SessionTokens registerLearner(Register request, String userAgent, boolean publicEnrollment) {
        String hash = passwords.encodeNew(request.password(), "password");
        Instant now = clock.instant();
        Account account = new Account(request.email(), hash, request.displayName(),
                request.uiLang(), request.timezone(), Account.LEARNER_ROLES, now);
        Account.View view = account.view();
        AuthTokens access = accessToken(view, now);

        String refresh = registrationTransaction.execute(status -> {
            if (publicEnrollment && accounts.count() == 0) throw IdentityProblem.forbidden();
            auth.lockEmail(request.email());
            if (accounts.findIdByEmail(request.email()).isPresent()) {
                throw new IdentityProblem(409, "EMAIL_TAKEN", "An account already uses this email");
            }
            accounts.saveAndFlush(account);
            outbox.registered(view, now);
            return auth.createRefresh(view.id(), TokenSecrets.id(), refreshTtl, now, userAgent);
        });
        return new SessionTokens(access, refresh);
    }

    @Transactional(noRollbackFor = IdentityProblem.Rejection.class)
    public SessionTokens login(Credentials request, String userAgent) {
        auth.lockEmail(request.email());
        Instant now = clock.instant();
        int failures = auth.loginFailures(request.email(), now.minus(FAILURE_WINDOW));
        if (failures >= MAX_LOGIN_FAILURES) {
            throw locked();
        }
        var user = accounts.findIdByEmail(request.email());
        Account account = user.flatMap(accounts::lockById).filter(Account::active).orElse(null);
        if (!passwords.matches(request.password(), account == null ? null : account.passwordHash())) {
            auth.recordFailure(request.email(), now);
            if (failures + 1 >= MAX_LOGIN_FAILURES) {
                throw locked();
            }
            throw new IdentityProblem.Rejection(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
        }
        auth.clearFailures(request.email());
        return issue(account.view(), TokenSecrets.id(), now, userAgent);
    }

    @Transactional(noRollbackFor = IdentityProblem.Rejection.class)
    public SessionTokens refresh(String rawToken, String userAgent) {
        byte[] hash = refreshHash(rawToken);
        AuthStore.Refresh beforeLock = findRefresh(hash).orElseThrow(IdentityService::invalidRefresh);
        Account account = accounts.lockById(beforeLock.userId()).filter(Account::active)
                .orElseThrow(IdentityService::invalidRefresh);
        AuthStore.Refresh previous = findRefresh(hash).orElseThrow(IdentityService::invalidRefresh);
        Instant now = clock.instant();
        if (previous.rotated() || previous.revoked()) {
            auth.revokeFamily(previous.familyId(), now);
            throw new IdentityProblem.Rejection(401, "REFRESH_TOKEN_REUSED", "This refresh token was already used");
        }
        if (!previous.expiresAt().isAfter(now)) {
            throw invalidRefresh();
        }
        auth.rotate(previous.id(), now);
        return issue(account.view(), previous.familyId(), now, userAgent);
    }

    @Transactional
    public void logout(String rawToken) {
        findRefresh(refreshHash(rawToken)).ifPresent(token -> {
            if (accounts.lockById(token.userId()).isPresent()) {
                auth.revokeFamily(token.familyId(), clock.instant());
            }
        });
    }

    @Transactional(readOnly = true)
    public Account.View profile(UUID id) {
        return requireCurrent(id).view();
    }

    @Transactional
    public Account.View updateProfile(UUID id, ProfilePatch patch) {
        Account account = lockCurrent(id);
        Instant now = clock.instant();
        account.updateProfile(patch.displayName(), patch.uiLang(), patch.timezone(), patch.dailyGoalXp(),
                patch.courseSupplied(), patch.activeCourseId(), now);
        Account.View view = account.view();
        outbox.updated(view, now);
        return view;
    }

    @Transactional
    public String changePassword(UUID id, PasswordChange change, String userAgent) {
        Account account = lockCurrent(id);
        if (!passwords.matches(change.currentPassword(), account.passwordHash())) {
            throw new IdentityProblem(403, "WRONG_PASSWORD", "Current password is incorrect");
        }
        String encoded = passwords.encodeNew(change.newPassword(), "new_password");
        Instant now = clock.instant();
        account.changePassword(encoded, now);
        auth.revokeUser(id, now);
        return auth.createRefresh(id, TokenSecrets.id(), refreshTtl, now, userAgent);
    }

    @Transactional(readOnly = true)
    public UserPage listUsers(UUID caller, String q, int limit, String cursor) {
        requireAdmin(caller);
        String prefix = q.toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        List<Account> results = accounts.page(prefix, decodeCursor(cursor), PageRequest.of(0, limit + 1));
        boolean hasMore = results.size() > limit;
        List<Account.View> items = results.stream().limit(limit).map(Account::view).toList();
        return new UserPage(items, hasMore ? encodeCursor(items.getLast().id()) : null);
    }

    @Transactional
    public Account.View replaceRoles(UUID caller, UUID id, Set<String> roles) {
        requireAdmin(caller);
        Account account = accounts.lockById(id)
                .orElseThrow(() -> new IdentityProblem(404, "NOT_FOUND", "User was not found"));
        Instant now = clock.instant();
        account.setRoles(roles, now);
        Account.View view = account.view();
        outbox.updated(view, now);
        return view;
    }

    @Transactional
    public void seedAdmin(String email, String password) {
        String normalizedEmail = email.toLowerCase(Locale.ROOT);
        auth.lockEmail(normalizedEmail);
        if (accounts.findIdByEmail(normalizedEmail).isPresent()) {
            return;
        }
        Instant now = clock.instant();
        String hash = passwords.encodeNew(password, "ADMIN_PASSWORD");
        Account account = accounts.saveAndFlush(new Account(normalizedEmail, hash, "Administrator",
                "vi", "UTC", Account.ADMIN_ROLES, now));
        outbox.registered(account.view(), now);
    }

    private Account requireCurrent(UUID id) {
        return accounts.findById(id).filter(Account::active).orElseThrow(IdentityProblem::unauthenticated);
    }

    private Account lockCurrent(UUID id) {
        return accounts.lockById(id).filter(Account::active).orElseThrow(IdentityProblem::unauthenticated);
    }

    private void requireAdmin(UUID caller) {
        if (!requireCurrent(caller).isAdmin()) {
            throw IdentityProblem.forbidden();
        }
    }

    private SessionTokens issue(Account.View user, UUID family, Instant now, String userAgent) {
        String refresh = auth.createRefresh(user.id(), family, refreshTtl, now, userAgent);
        return new SessionTokens(accessToken(user, now), refresh);
    }

    private AuthTokens accessToken(Account.View user, Instant now) {
        return new AuthTokens(signingKeys.issue(user, now), "Bearer", accessTtl, user);
    }

    private Optional<AuthStore.Refresh> findRefresh(byte[] hash) {
        if (hash == null) {
            return Optional.empty();
        }
        return auth.findRefresh(hash).filter(stored -> MessageDigest.isEqual(stored.hash(), hash));
    }

    private static byte[] refreshHash(String rawToken) {
        return rawToken != null && rawToken.length() == 43 ? TokenSecrets.digest(rawToken) : null;
    }

    private static IdentityProblem invalidRefresh() {
        return new IdentityProblem(401, "INVALID_REFRESH_TOKEN", "The refresh token is missing or invalid");
    }

    private static IdentityProblem.Rejection locked() {
        return new IdentityProblem.Rejection(429, "ACCOUNT_LOCKED", "Too many unsuccessful sign-in attempts");
    }

    private static String encodeCursor(UUID id) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(id.toString().getBytes(StandardCharsets.US_ASCII));
    }

    private static UUID decodeCursor(String cursor) {
        if (cursor == null) {
            return ZERO_CURSOR;
        }
        try {
            if (cursor.length() != 48) {
                throw new IllegalArgumentException();
            }
            String decoded = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.US_ASCII);
            UUID id = UUID.fromString(decoded);
            if (!encodeCursor(id).equals(cursor)) {
                throw new IllegalArgumentException();
            }
            return id;
        } catch (IllegalArgumentException error) {
            throw IdentityProblem.validation("cursor", "Use a cursor returned from the previous page");
        }
    }

    public record AuthTokens(String accessToken, String tokenType, long expiresIn, Account.View user) {}

    public record SessionTokens(AuthTokens body, String refreshToken) {}

    public record UserPage(List<Account.View> items, String nextCursor) {}
}
