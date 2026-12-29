package dev.bislamalearn.identity.infra;

import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.domain.TokenSecrets;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;

@Component
public class AuthRateLimiter {
    private static final RedisScript<Long> INCREMENT = RedisScript.of("""
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then
                redis.call('EXPIRE', KEYS[1], 60)
            end
            return count
            """, Long.class);

    /** Check every signup limit before charging the request to any counter. */
    private static final RedisScript<Long> PUBLIC_SIGNUP = RedisScript.of("""
            local ip = tonumber(redis.call('GET', KEYS[1]) or '0')
            local burst = tonumber(redis.call('GET', KEYS[2]) or '0')
            local daily = tonumber(redis.call('GET', KEYS[3]) or '0')
            if ip >= 5 or burst >= 30 or daily >= 200 then return 0 end
            if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 3600) end
            if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 600) end
            if redis.call('INCR', KEYS[3]) == 1 then redis.call('EXPIRE', KEYS[3], 86400) end
            return 1
            """, Long.class);

    private final StringRedisTemplate redis;
    private final int limit;

    AuthRateLimiter(StringRedisTemplate redis, IdentitySettings settings) {
        this.redis = redis;
        this.limit = settings.authLimitPerMinute();
    }

    public void check(String address) {
        String key = "idn:auth:" + HexFormat.of().formatHex(TokenSecrets.digest(address));
        try {
            Long count = redis.execute(INCREMENT, List.of(key));
            if (count != null && count <= limit) {
                return;
            }
            if (count != null) {
                throw new IdentityProblem(429, "RATE_LIMITED", "Too many authentication requests");
            }
        } catch (DataAccessException error) {
            throw unavailable();
        }
        throw unavailable();
    }

    public void checkPublicRegistration(String address) {
        String bucket = canonicalNetwork(address);
        String key = "idn:auth:public-signup:ip:" + HexFormat.of().formatHex(TokenSecrets.digest(bucket));
        try {
            Long allowed = redis.execute(PUBLIC_SIGNUP, List.of(key, "idn:auth:public-signup:global", "idn:auth:public-signup:daily"));
            if (Long.valueOf(1).equals(allowed)) return;
            if (Long.valueOf(0).equals(allowed)) throw new IdentityProblem(429, "RATE_LIMITED", "Too many registration requests; try again later");
        } catch (DataAccessException error) {
            throw unavailable();
        }
        throw unavailable();
    }

    /** The signup adapter supplies the client IP. Accept numeric addresses only. */
    private static String canonicalNetwork(String supplied) {
        if (supplied == null || supplied.length() > 64) throw IdentityProblem.forbidden();
        try {
            InetAddress address;
            if (supplied.matches("(?:0|[1-9][0-9]{0,2})(?:\\.(?:0|[1-9][0-9]{0,2})){3}")) {
                String[] parts = supplied.split("\\.");
                byte[] bytes = new byte[4];
                for (int i = 0; i < 4; i++) {
                    int octet = Integer.parseInt(parts[i]);
                    if (octet > 255) throw IdentityProblem.forbidden();
                    bytes[i] = (byte) octet;
                }
                address = InetAddress.getByAddress(bytes);
            } else if (supplied.indexOf(':') >= 0 && supplied.matches("[0-9A-Fa-f:.]{2,64}")) {
                // The numeric check keeps getByName from making a DNS lookup.
                address = InetAddress.getByName(supplied);
            } else throw IdentityProblem.forbidden();
            if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                    || address.isMulticastAddress() || address.isSiteLocalAddress()) throw IdentityProblem.forbidden();
            byte[] bytes = address.getAddress();
            if (bytes.length == 16) Arrays.fill(bytes, 8, 16, (byte)0); // IPv6 privacy addresses share /64 quota.
            return HexFormat.of().formatHex(bytes);
        } catch (UnknownHostException | NumberFormatException invalid) {
            throw IdentityProblem.forbidden();
        }
    }

    private static IdentityProblem unavailable() {
        return new IdentityProblem(503, "DEPENDENCY_UNAVAILABLE", "Authentication is temporarily unavailable");
    }
}
