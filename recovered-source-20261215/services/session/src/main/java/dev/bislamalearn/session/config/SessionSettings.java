package dev.bislamalearn.session.config;

import java.net.URI;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("session")
public record SessionSettings(URI contentBaseUrl, URI learnerBaseUrl, URI speechBaseUrl, boolean speechEnabled,
                              int ttlMinutes, int sizeMin, int sizeMax, double reviewShareMax, String internalApiToken,
                              String natsUrl, String jwksUrl, String jwtIssuer, String jwtAudience) {}
