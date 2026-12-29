package dev.bislamalearn.identity.infra;

import dev.bislamalearn.identity.domain.TokenSecrets;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Repository
public class AuthStore {
    private static final int MAX_USER_AGENT_LENGTH = 512;
    private final JdbcTemplate jdbc;

    AuthStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void lockEmail(String email) {
        jdbc.queryForList("select pg_advisory_xact_lock(hashtextextended(?, 6291))", email);
    }

    public int loginFailures(String email, Instant since) {
        Integer count = jdbc.queryForObject("select count(*) from login_failures where email = ?::citext and at >= ?",
                Integer.class, email, Timestamp.from(since));
        return count == null ? 0 : count;
    }

    public void recordFailure(String email, Instant now) {
        jdbc.update("insert into login_failures(email, at) values (?, ?)", email, Timestamp.from(now));
    }

    public void clearFailures(String email) {
        jdbc.update("delete from login_failures where email = ?::citext", email);
    }

    public Optional<Refresh> findRefresh(byte[] hash) {
        return jdbc.query("""
                select id, user_id, family_id, token_hash, expires_at,
                       rotated_at is not null as rotated, revoked_at is not null as revoked
                from refresh_tokens where token_hash = ?
                """, (row, index) -> new Refresh(row.getObject("id", UUID.class),
                row.getObject("user_id", UUID.class), row.getObject("family_id", UUID.class),
                row.getBytes("token_hash"), row.getTimestamp("expires_at").toInstant(),
                row.getBoolean("rotated"), row.getBoolean("revoked")), hash).stream().findFirst();
    }

    public String createRefresh(UUID user, UUID family, Duration ttl, Instant now, String userAgent) {
        String token = TokenSecrets.refreshToken();
        String agent = userAgent == null ? null : userAgent.replace('\0', ' ');
        if (agent != null && agent.length() > MAX_USER_AGENT_LENGTH) {
            agent = agent.substring(0, MAX_USER_AGENT_LENGTH);
        }
        jdbc.update("""
                insert into refresh_tokens(id, user_id, family_id, token_hash, expires_at, created_at, user_agent)
                values (?, ?, ?, ?, ?, ?, ?)
                """, TokenSecrets.id(), user, family, TokenSecrets.digest(token), Timestamp.from(now.plus(ttl)),
                Timestamp.from(now), agent);
        return token;
    }

    public void rotate(UUID id, Instant now) {
        jdbc.update("update refresh_tokens set rotated_at = ? where id = ?", Timestamp.from(now), id);
    }

    public void revokeFamily(UUID family, Instant now) {
        jdbc.update("update refresh_tokens set revoked_at = ? where family_id = ? and revoked_at is null",
                Timestamp.from(now), family);
    }

    public void revokeUser(UUID user, Instant now) {
        jdbc.update("update refresh_tokens set revoked_at = ? where user_id = ? and revoked_at is null",
                Timestamp.from(now), user);
    }

    @Scheduled(fixedDelay = 300_000)
    public void cleanFailures() {
        jdbc.update("delete from login_failures where at < now() - interval '15 minutes'");
    }

    public record Refresh(UUID id, UUID userId, UUID familyId, byte[] hash, Instant expiresAt,
                          boolean rotated, boolean revoked) {}
}
