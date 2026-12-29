package dev.bislamalearn.identity;

import dev.bislamalearn.identity.config.IdentitySettings;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.Clock;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(IdentitySettings.class)
public class IdentityApplication {
    public static void main(String[] args) {
        var app = new SpringApplication(IdentityApplication.class);
        app.addInitializers(context -> {
            var gate = new dev.bislamalearn.identity.config.InvitePolicy(context.getEnvironment());
            context.getBeanFactory().registerSingleton("invitePolicy", gate);
        });
        app.run(args);
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
