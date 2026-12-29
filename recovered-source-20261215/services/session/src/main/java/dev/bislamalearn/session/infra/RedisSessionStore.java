package dev.bislamalearn.session.infra;

import dev.bislamalearn.session.config.SessionSettings;
import dev.bislamalearn.session.domain.SessionModels.State;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

@Repository
public class RedisSessionStore {
    public static final String OUTBOX = "sess:outbox";
    private static final String GZIP_PREFIX = "gz:";
    private static final int COMPRESSION_THRESHOLD = 4096;

    private static final DefaultRedisScript<Long> CREATE = new DefaultRedisScript<>("""
            redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
            redis.call('SET', KEYS[2], ARGV[3], 'PX', ARGV[2])
            return 1
            """, Long.class);

    private static final DefaultRedisScript<Long> UPDATE = new DefaultRedisScript<>("""
            if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
            if ARGV[5] ~= '' then
                redis.call('XADD', KEYS[3], '*', 'payload', ARGV[5], 'traceparent', ARGV[6])
            end
            redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
            if redis.call('GET', KEYS[2]) == ARGV[4] then
                redis.call('PEXPIRE', KEYS[2], ARGV[3])
            end
            return 1
            """, Long.class);

    private static final DefaultRedisScript<Long> CLEAR_ACTIVE = new DefaultRedisScript<>("""
            if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
            return redis.call('DEL', KEYS[1])
            """, Long.class);

    private final StringRedisTemplate redis;
    private final JsonMapper json;
    private final String ttlMillis;

    public RedisSessionStore(StringRedisTemplate redis, JsonMapper json, SessionSettings settings) {
        this.redis = redis;
        this.json = json;
        if (settings.ttlMinutes() <= 0) {
            throw new IllegalArgumentException("SESSION_TTL_MINUTES must be positive");
        }
        this.ttlMillis = Long.toString(Duration.ofMinutes(settings.ttlMinutes()).toMillis());
    }

    public record Versioned(State state, String raw) {}

    public void create(State state) {
        redis.execute(CREATE, List.of(key(state.sessionId()), active(state)), encode(state), ttlMillis, state.sessionId().toString());
    }

    public Versioned find(UUID sessionId) {
        String raw = redis.opsForValue().get(key(sessionId));
        return raw == null ? null : new Versioned(json.readValue(uncompress(raw), State.class), raw);
    }

    public boolean replace(Versioned previous, State updated, SessionEvents.Pending event) {
        var result = redis.execute(UPDATE, List.of(key(updated.sessionId()), active(updated), OUTBOX),
                previous.raw(), encode(updated), ttlMillis, updated.sessionId().toString(),
                event == null ? "" : event.payload(), event == null ? "" : event.traceparent());
        return Long.valueOf(1).equals(result);
    }

    public void clearActive(State state) {
        redis.execute(CLEAR_ACTIVE, List.of(active(state)), state.sessionId().toString());
    }

    public boolean ready() {
        return "PONG".equals(redis.execute((RedisCallback<String>) connection -> connection.ping()));
    }

    private String encode(State state) {
        byte[] bytes = json.writeValueAsBytes(state);
        if (bytes.length <= COMPRESSION_THRESHOLD) {
            return new String(bytes, StandardCharsets.UTF_8);
        }
        try (var compressed = new ByteArrayOutputStream()) {
            try (var stream = new GZIPOutputStream(compressed)) {
                stream.write(bytes);
            }
            return GZIP_PREFIX + Base64.getEncoder().encodeToString(compressed.toByteArray());
        } catch (IOException error) {
            throw new IllegalStateException("Could not encode session", error);
        }
    }

    private String uncompress(String stored) {
        if (!stored.startsWith(GZIP_PREFIX)) {
            return stored;
        }
        byte[] bytes = Base64.getDecoder().decode(stored.substring(GZIP_PREFIX.length()));
        try (var stream = new GZIPInputStream(new ByteArrayInputStream(bytes))) {
            return new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException error) {
            throw new IllegalStateException("Could not decode session", error);
        }
    }

    private static String active(State state) {
        return "sess:active:" + state.userId() + ":" + state.courseId();
    }

    private static String key(UUID id) {
        return "sess:" + id;
    }
}
