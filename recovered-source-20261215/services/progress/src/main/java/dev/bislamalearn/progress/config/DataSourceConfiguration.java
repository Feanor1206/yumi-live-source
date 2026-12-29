package dev.bislamalearn.progress.config;

import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
class DataSourceConfiguration {
    @Bean
    @ConfigurationProperties("spring.datasource.hikari")
    HikariDataSource progressDataSource(Environment environment) {
        var dataSource = new HikariDataSource();
        String jdbcUrl = environment.getProperty("spring.datasource.url");
        String fallbackUser = "progress_user";
        String fallbackPassword = "";
        if (jdbcUrl == null) {
            URI url = URI.create(environment.getProperty("DATABASE_URL", "postgresql://localhost:5432/progress_db"));
            if (!"postgresql".equals(url.getScheme()) || url.getHost() == null || url.getRawPath().length() <= 1) {
                throw new IllegalArgumentException("DATABASE_URL must be a PostgreSQL database URI");
            }
            jdbcUrl = "jdbc:postgresql://" + url.getHost() + (url.getPort() < 0 ? "" : ":" + url.getPort())
                    + url.getRawPath() + (url.getRawQuery() == null ? "" : "?" + url.getRawQuery());
            if (url.getRawUserInfo() != null) {
                String[] credentials = url.getRawUserInfo().split(":", 2);
                fallbackUser = decode(credentials[0]);
                if (credentials.length == 2) {
                    fallbackPassword = decode(credentials[1]);
                }
            }
        }
        dataSource.setJdbcUrl(jdbcUrl);
        dataSource.setUsername(environment.getProperty("spring.datasource.username", fallbackUser));
        dataSource.setPassword(environment.getProperty("spring.datasource.password", fallbackPassword));
        return dataSource;
    }

    private static String decode(String value) {
        return URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8);
    }
}
