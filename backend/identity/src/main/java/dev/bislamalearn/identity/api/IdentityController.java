package dev.bislamalearn.identity.api;

import dev.bislamalearn.identity.app.IdentityService;
import dev.bislamalearn.identity.app.IdentityService.AuthTokens;
import dev.bislamalearn.identity.app.IdentityService.SessionTokens;
import dev.bislamalearn.identity.app.IdentityService.UserPage;
import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.config.SelfEnrollmentPolicy;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.domain.UsernameIdentity;
import dev.bislamalearn.identity.infra.Account;
import dev.bislamalearn.identity.infra.AuthRateLimiter;
import dev.bislamalearn.identity.infra.SigningKeys;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UrlPathHelper;
import org.springframework.web.util.WebUtils;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.util.UUID;

@RestController
@RequestMapping("/v1")
public class IdentityController {
    private static final String REFRESH_COOKIE = "bl_refresh";
    private static final String COOKIE_PATH = "/api/identity/v1/auth";

    private final dev.bislamalearn.identity.config.RegistrationInvite registration;
    private final SelfEnrollmentPolicy enrollment;
    private final IdentityInputs inputs;
    private final IdentityService identity;
    private final IdentitySettings settings;
    private final SigningKeys keys;
    private final AuthRateLimiter limiter;

    IdentityController(IdentityInputs inputs, IdentityService identity, IdentitySettings settings,
                       SigningKeys keys, AuthRateLimiter limiter, dev.bislamalearn.identity.config.RegistrationInvite registration,
                       SelfEnrollmentPolicy enrollment) {
        this.registration = registration;
        this.enrollment = enrollment;
        this.inputs = inputs;
        this.identity = identity;
        this.settings = settings;
        this.keys = keys;
        this.limiter = limiter;
    }

    @GetMapping(value = "/.well-known/jwks.json", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> jwks() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic())
                .body(keys.jwksJson());
    }

    @PostMapping("/auth/register")
    public ResponseEntity<AuthTokens> register(@RequestBody(required = false) JsonNode body,
                                               HttpServletRequest request) {
        limiter.check("register:" + request.getRemoteAddr());
        JsonNode email = body == null ? null : body.get("email");
        JsonNode invite = body == null ? null : body.get("invite_code");
        if (email == null || !email.isString() || email.asString().length() > 254 ||
                invite == null || !invite.isString() || !registration.permits(email.asString(), invite.asString())) {
            throw new IdentityProblem(403, "INVITE_INVALID", "The invitation is invalid or expired");
        }
        var input = inputs.register(body);
        if (input.password().codePointCount(0, input.password().length()) < 12) {
            throw IdentityProblem.validation("password", "Choose at least 12 characters");
        }
        return authResponse(HttpStatus.CREATED, identity.register(input, userAgent(request)));
    }

    @PostMapping("/auth/register-public")
    public ResponseEntity<AuthTokens> registerPublic(@RequestBody(required = false) JsonNode body,
                                                     HttpServletRequest request) {
        if (!enrollment.enabled()) throw IdentityProblem.forbidden();
        limiter.checkPublicRegistration(request.getRemoteAddr());
        var input = inputs.registerPublic(body);
        try {
            return authResponse(HttpStatus.CREATED, identity.registerPublic(input, userAgent(request)));
        } catch (IdentityProblem error) {
            if (error.status() == 409 && "EMAIL_TAKEN".equals(error.code()))
                throw new IdentityProblem(409, "USERNAME_TAKEN", "Choose another username");
            throw error;
        }
    }

    @PostMapping("/auth/login")
    public ResponseEntity<AuthTokens> login(@RequestBody(required = false) JsonNode body,
                                             HttpServletRequest request) {
        limiter.check(request.getRemoteAddr());
        return authResponse(HttpStatus.OK, identity.login(inputs.login(body), userAgent(request)));
    }

    @PostMapping("/auth/refresh")
    public ResponseEntity<AuthTokens> refresh(HttpServletRequest request) {
        limiter.check("refresh:" + request.getRemoteAddr());
        return authResponse(HttpStatus.OK, identity.refresh(refreshToken(request), userAgent(request)));
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        identity.logout(refreshToken(request));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO)).build();
    }

    @GetMapping("/me")
    public ResponseEntity<Account.View> profile(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(publicView(identity.profile(userId(jwt))));
    }

    @PatchMapping("/me")
    public ResponseEntity<Account.View> updateProfile(@AuthenticationPrincipal Jwt jwt,
                                                       @RequestBody(required = false) JsonNode body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(publicView(identity.updateProfile(userId(jwt), inputs.patch(body))));
    }

    @PutMapping("/me/password")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal Jwt jwt,
                                                @RequestBody(required = false) JsonNode body,
                                                HttpServletRequest request) {
        limiter.check("password:" + userId(jwt));
        String token = identity.changePassword(userId(jwt), inputs.passwordChange(body), userAgent(request));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, refreshCookie(token)).build();
    }

    @GetMapping("/admin/users")
    public ResponseEntity<UserPage> listUsers(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "20") String limit,
            @RequestParam(required = false) String cursor) {
        if (q.codePointCount(0, q.length()) > 100 || q.indexOf(0) >= 0) {
            throw IdentityProblem.validation("q", "Search must contain at most 100 characters");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(publicPage(identity.listUsers(userId(jwt), q, readLimit(limit), cursor)));
    }

    @PutMapping("/admin/users/{user_id}/roles")
    public ResponseEntity<Account.View> setRoles(@AuthenticationPrincipal Jwt jwt,
                                                  @PathVariable("user_id") String target,
                                                  @RequestBody(required = false) JsonNode body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(publicView(identity.replaceRoles(userId(jwt), IdentityInputs.uuid(target, "user_id"), inputs.roles(body))));
    }

    private ResponseEntity<AuthTokens> authResponse(HttpStatus status, SessionTokens tokens) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, refreshCookie(tokens.refreshToken())).body(publicTokens(tokens.body()));
    }

    // Older clients still expect this field. Hide the generated address.
    // Accounts registered with a real email keep their original value.
    static Account.View publicView(Account.View user) {
        String email = user.email();
        if (!UsernameIdentity.exactAlias(email)) return user;
        return new Account.View(user.id(), email.substring(0,email.length() - UsernameIdentity.SUFFIX.length()),
                user.displayName(), user.roles(), user.uiLang(), user.timezone(), user.dailyGoalXp(),
                user.activeCourseId(), user.createdAt());
    }

    static AuthTokens publicTokens(AuthTokens tokens) {
        return new AuthTokens(tokens.accessToken(), tokens.tokenType(), tokens.expiresIn(), publicView(tokens.user()));
    }

    private static UserPage publicPage(UserPage page) {
        return new UserPage(page.items().stream().map(IdentityController::publicView).toList(), page.nextCursor());
    }

    private String refreshCookie(String token) {
        return cookie(token, Duration.ofDays(settings.refreshTtlDays()));
    }

    private static String refreshToken(HttpServletRequest request) {
        Cookie cookie = WebUtils.getCookie(request, REFRESH_COOKIE);
        if (cookie == null) {
            return null;
        }
        try {
            return UrlPathHelper.defaultInstance.decodeRequestString(request, cookie.getValue());
        } catch (IllegalArgumentException invalidEncoding) {
            return null;
        }
    }

    private String cookie(String value, Duration age) {
        return ResponseCookie.from(REFRESH_COOKIE, value).path(COOKIE_PATH).httpOnly(true)
                .sameSite("Strict").secure(settings.cookieSecure()).maxAge(age).build().toString();
    }

    private static String userAgent(HttpServletRequest request) {
        return request.getHeader(HttpHeaders.USER_AGENT);
    }

    private static UUID userId(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    private static int readLimit(String value) {
        try {
            int limit = Integer.parseInt(value);
            if (limit > 0 && limit <= 100) {
                return limit;
            }
        } catch (NumberFormatException error) {
            // Invalid numbers and out-of-range values share the same API error.
        }
        throw IdentityProblem.validation("limit", "Use a limit from 1 through 100");
    }
}
