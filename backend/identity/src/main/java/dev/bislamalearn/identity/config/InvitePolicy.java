package dev.bislamalearn.identity.config;

import org.springframework.core.env.Environment;

import java.net.URI;
import java.util.List;

/** Keep public access disabled until a deployment profile is set. */
public final class InvitePolicy {
    public static final String SITE = "https://yumi.dieppie.id.vn";
    public static final String ISSUER = SITE + "/identity";
    public static final String AUDIENCE = "bislama-learn";
    static final String ROLE = "identity_user";
    static final String DB = "identity_prod";
    static final String DB_MARK = "yumi-identity-prod-v1";
    static final String URL = "jdbc:postgresql://127.0.0.1:15433/" + DB;
    private final boolean active;
    private final String invite;

    public InvitePolicy(Environment env) {
        String mode = env.getProperty("YUMI_IDENTITY_PROFILE", "");
        invite = env.getProperty("YUMI_OWNER_INVITE_FILE", "");
        active = !mode.isEmpty();
        if (!active) {
            require(invite.isEmpty());
            return;
        }
        require("invite-only-v1".equals(mode));
        require(SITE.equals(env.getProperty("PUBLIC_ORIGIN")));
        require("127.0.0.1".equals(env.getProperty("server.address")));
        require("18081".equals(env.getProperty("server.port")));
        require("true".equals(env.getProperty("identity.cookie-secure")));
        require(ISSUER.equals(env.getProperty("identity.issuer")));
        require(AUDIENCE.equals(env.getProperty("identity.audience")));
        require(URL.equals(env.getProperty("spring.datasource.url")));
        require(ROLE.equals(env.getProperty("spring.datasource.username")));
        require(env.getProperty("identity.admin-email", "").isBlank()
                && env.getProperty("identity.admin-password", "").isBlank());
        for (String key : List.of("spring.flyway.url", "spring.flyway.user", "spring.flyway.password",
                "spring.datasource.hikari.jdbc-url", "spring.datasource.jndi-name",
                "spring.datasource.hikari.data-source-class-name", "spring.datasource.hikari.data-source-properties.serverName")) {
            require(env.getProperty(key, "").isEmpty());
        }
        local(env.getProperty("spring.data.redis.url"), "redis", 16380, "/0", "");
        local(env.getProperty("identity.nats-url"), "nats", 14223, "", "yumi_prod");
    }

    private static void local(String value, String scheme, int port, String path, String user) {
        URI uri;
        try {
            uri = URI.create(value);
        } catch (RuntimeException error) {
            throw bad();
        }
        String info = uri.getUserInfo();
        require(scheme.equals(uri.getScheme()) && "127.0.0.1".equals(uri.getHost())
                && uri.getPort() == port && path.equals(uri.getPath()) && uri.getQuery() == null
                && uri.getFragment() == null && info != null && info.startsWith(user + ":")
                && info.length() > user.length() + 16);
    }

    public boolean active() { return active; }
    public String origin() { return active ? SITE : ""; }
    String invite() { return invite; }
    static void require(boolean ok) { if (!ok) throw bad(); }
    static IllegalStateException bad() {
        return new IllegalStateException("Yumi production invitation profile rejected; sensitive details withheld");
    }
}
