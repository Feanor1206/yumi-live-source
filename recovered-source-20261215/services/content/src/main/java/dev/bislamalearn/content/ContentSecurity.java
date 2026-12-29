package dev.bislamalearn.content;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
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
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.List;

@Configuration
class ContentSecurity {
    private final ObjectMapper json;

    ContentSecurity(ObjectMapper json) {
        this.json = json;
    }

    @Bean
    @Order(1)
    SecurityFilterChain internal(HttpSecurity http, @Value("${content.internal-token}") String secret) throws Exception {
        byte[] expected = secret.getBytes(StandardCharsets.UTF_8);
        return stateless(http.securityMatcher("/internal/**"))
                .authorizeHttpRequests(access -> access.anyRequest().permitAll())
                .addFilterBefore(new OncePerRequestFilter() {
                    @Override
                    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                                    FilterChain chain) throws IOException, ServletException {
                        String header = request.getHeader("X-Internal-Token");
                        if (expected.length == 0 || header == null
                                || !MessageDigest.isEqual(expected, header.getBytes(StandardCharsets.UTF_8))) {
                            writeProblem(request, response, unauthenticated());
                            return;
                        }
                        chain.doFilter(request, response);
                    }
                }, AuthorizationFilter.class)
                .build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain publicApi(HttpSecurity http) throws Exception {
        var roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthoritiesClaimName("roles");
        roles.setAuthorityPrefix("ROLE_");
        var jwt = new JwtAuthenticationConverter();
        jwt.setJwtGrantedAuthoritiesConverter(roles);
        return stateless(http)
                .authorizeHttpRequests(access -> access
                        .requestMatchers("/healthz", "/readyz", "/error").permitAll()
                        .requestMatchers(HttpMethod.GET, "/v1/courses", "/v1/dictionary").permitAll()
                        .requestMatchers("/v1/admin/import", "/v1/admin/export", "/v1/admin/orthography-variants")
                                .hasRole("admin")
                        .requestMatchers(HttpMethod.POST, "/v1/admin/lessons/*/publish").hasAnyRole("reviewer", "admin")
                        .requestMatchers(HttpMethod.PATCH, "/v1/admin/audio/*").hasAnyRole("reviewer", "admin")
                        .requestMatchers(HttpMethod.GET, "/v1/admin/**").hasAnyRole("native_speaker", "reviewer", "admin")
                        .requestMatchers(HttpMethod.PATCH, "/v1/admin/concepts/*", "/v1/admin/courses/*")
                                .hasAnyRole("native_speaker", "reviewer", "admin")
                        .requestMatchers("/v1/admin/**").hasAnyRole("native_speaker", "admin")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth -> oauth
                        .authenticationEntryPoint((request, response, exception) -> writeProblem(request, response, unauthenticated()))
                        .jwt(configurer -> configurer.jwtAuthenticationConverter(jwt)))
                .exceptionHandling(handlers -> handlers
                        .authenticationEntryPoint((request, response, exception) -> writeProblem(request, response, unauthenticated()))
                        .accessDeniedHandler((request, response, exception) -> writeProblem(request, response, ContentProblem.forbidden())))
                .build();
    }

    @Bean
    JwtDecoder decoder(@Value("${content.jwks-url}") String jwksUri,
                       @Value("${content.jwt-issuer}") String issuer,
                       @Value("${content.jwt-audience}") String audience) {
        var decoder = NimbusJwtDecoder.withJwkSetUri(jwksUri).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(Duration.ofSeconds(30)),
                new JwtIssuerValidator(issuer),
                new JwtClaimValidator<List<String>>("aud", values -> values != null && values.contains(audience))));
        return decoder;
    }

    private static HttpSecurity stateless(HttpSecurity http) {
        return http.csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
    }

    private static ContentProblem unauthenticated() {
        return new ContentProblem(401, "UNAUTHENTICATED", "A valid authentication token is required");
    }

    private void writeProblem(HttpServletRequest request, HttpServletResponse response, ContentProblem problem)
            throws IOException {
        response.setStatus(problem.status);
        response.setContentType("application/problem+json");
        json.writeValue(response.getOutputStream(), problem.response(request.getRequestURI(), MDC.get("traceId")));
    }
}
