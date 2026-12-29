package dev.bislamalearn.progress.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import dev.bislamalearn.progress.api.Problems;
import java.time.Duration;
import java.util.List;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.client.RestTemplate;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {
    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JsonMapper json) throws Exception {
        AuthenticationEntryPoint unauthorized = (request, response, failure) -> Problems.unauthorized(request, response, json);
        return http.csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/healthz", "/readyz", "/actuator/health", "/actuator/prometheus").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized))
                .oauth2ResourceServer(oauth -> oauth.authenticationEntryPoint(unauthorized).jwt(jwt -> {}))
                .build();
    }

    @Bean
    JwtDecoder jwtDecoder(ProgressSettings settings) {
        var request = new SimpleClientHttpRequestFactory();
        request.setConnectTimeout(Duration.ofSeconds(2));
        request.setReadTimeout(Duration.ofSeconds(2));
        var cache = new CaffeineCache("identity-jwks", Caffeine.newBuilder().expireAfterWrite(Duration.ofHours(1)).build());
        var decoder = NimbusJwtDecoder.withJwkSetUri(settings.getJwksUrl()).jwsAlgorithm(SignatureAlgorithm.RS256)
                .restOperations(new RestTemplate(request)).cache(cache).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtTimestampValidator(Duration.ofSeconds(30)),
                new JwtIssuerValidator(settings.getJwtIssuer()),
                new JwtClaimValidator<List<String>>("aud", values -> values != null && values.contains(settings.getJwtAudience())),
                new JwtClaimValidator<>("exp", value -> value != null),
                new JwtClaimValidator<String>("sub", Problems::isUuid)));
        return decoder;
    }
}
