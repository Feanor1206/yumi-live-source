package dev.bislamalearn.identity.config;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.proc.BadJWTException;
import com.nimbusds.jwt.proc.DefaultJWTProcessor;
import dev.bislamalearn.identity.api.ProblemResponses;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.infra.SigningKeys;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {
    @Bean
    SecurityFilterChain identityHttp(HttpSecurity http, JwtDecoder decoder, ProblemResponses problems,
                                     InvitePolicy gate, RegistrationInvite registration, SelfEnrollmentPolicy enrollment)
            throws Exception {
        var roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthorityPrefix("ROLE_");
        roles.setAuthoritiesClaimName("roles");
        var user = new JwtAuthenticationConverter();
        user.setJwtGrantedAuthoritiesConverter(roles);

        // Cookie-based writes require an exact Origin match even though the API also accepts bearer tokens.
        var blocked = new IdentityBoundary(gate.origin());
        http.csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.GET, "/healthz", "/readyz", "/v1/.well-known/jwks.json").permitAll()
                        .requestMatchers(blocked).denyAll()
                        .requestMatchers(HttpMethod.POST, "/v1/auth/register")
                        .access((auth, context) -> new org.springframework.security.authorization.AuthorizationDecision(gate.active() && registration.enabled()))
                        .requestMatchers(HttpMethod.POST, "/v1/auth/register-public")
                        .access((auth, context) -> new org.springframework.security.authorization.AuthorizationDecision(gate.active() && registration.enabled() && enrollment.enabled()))
                        .requestMatchers(HttpMethod.POST, "/v1/auth/login", "/v1/auth/refresh", "/v1/auth/logout")
                        .access((auth, context) -> new org.springframework.security.authorization.AuthorizationDecision(gate.active()))
                        .requestMatchers(HttpMethod.GET, "/v1/me").authenticated()
                        .requestMatchers(HttpMethod.PATCH, "/v1/me").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/v1/me/password").authenticated()
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, error) -> {
                            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
                            problems.write(IdentityProblem.unauthenticated(), request, response);
                        })
                        .accessDeniedHandler((request, response, error) ->
                                problems.write(IdentityProblem.forbidden(), request, response)))
                .oauth2ResourceServer(oauth -> oauth
                        .jwt(jwt -> jwt.decoder(decoder).jwtAuthenticationConverter(user))
                        .authenticationEntryPoint((request, response, error) -> {
                            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
                            problems.write(IdentityProblem.unauthenticated(), request, response);
                        }));
        return http.build();
    }

    @Bean
    JwtDecoder localDecoder(SigningKeys keys, IdentitySettings settings, Clock clock) {
        var processor = new DefaultJWTProcessor<SecurityContext>();
        var selector = new JWSVerificationKeySelector<SecurityContext>(JWSAlgorithm.RS256,
                new ImmutableJWKSet<>(keys.publicKeys()));
        processor.setJWSKeySelector((header, context) ->
                header.getKeyID() == null || header.getKeyID().isBlank()
                        ? List.of() : selector.selectJWSKeys(header, context));
        var defaults = processor.getJWTClaimsSetVerifier();
        processor.setJWTClaimsSetVerifier((claims, context) -> {
            defaults.verify(claims, context);
            verifyLifetime(claims, clock.instant(), settings.accessTtlSeconds());
        });
        var decoder = new NimbusJwtDecoder(processor);
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(Duration.ofSeconds(30)),
                new JwtIssuerValidator(settings.issuer()),
                new JwtClaimValidator<List<String>>("aud", audience ->
                        audience != null && audience.contains(settings.audience())),
                new JwtClaimValidator<String>("sub", SecurityConfig::validSubject),
                new JwtClaimValidator<Instant>("exp", Objects::nonNull)));
        return decoder;
    }

    // Validate the signed iat first. Spring can fill in a missing value with exp minus one second.
    static void verifyLifetime(JWTClaimsSet claims, Instant now, long maxSeconds) throws BadJWTException {
        var issued = claims.getIssueTime();
        var expires = claims.getExpirationTime();
        if (issued == null || expires == null || issued.toInstant().isAfter(now.plusSeconds(30))
                || !expires.after(issued) || expires.toInstant().isAfter(issued.toInstant().plusSeconds(maxSeconds))) {
            throw new BadJWTException("Invalid access token lifetime");
        }
    }

    private static boolean validSubject(String subject) {
        if (subject == null) {
            return false;
        }
        try {
            return UUID.fromString(subject).toString().equalsIgnoreCase(subject);
        } catch (IllegalArgumentException error) {
            return false;
        }
    }
}
