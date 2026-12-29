package dev.bislamalearn.content;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
class ContentCache {
    private static final Logger LOG = LoggerFactory.getLogger(ContentCache.class);
    private static final Duration TTL = Duration.ofHours(1);
    private static final DefaultRedisScript<Long> VERSION_WRITE = new DefaultRedisScript<>("""
            local current = redis.call('GET', KEYS[1])
            local currentVersion = current and tonumber(string.match(current, '^[0-9]+')) or -1
            if tonumber(ARGV[1]) >= currentVersion then
              redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
              return 1
            end
            return 0
            """, Long.class);

    private final StringRedisTemplate redis;
    private final ObjectMapper json;

    ContentCache(StringRedisTemplate redis, ObjectMapper json) {
        this.redis = redis;
        this.json = json;
    }

    Optional<ObjectNode> object(String key) {
        return get(key).map(value -> (ObjectNode) json.readTree(value));
    }

    void put(String key, ObjectNode value) {
        try {
            redis.opsForValue().set(key, value.toString(), TTL);
        } catch (DataAccessException failure) {
            LOG.debug("Content cache write failed", failure);
        }
    }

    Optional<String> get(String key) {
        try {
            return Optional.ofNullable(redis.opsForValue().get(key));
        } catch (DataAccessException failure) {
            LOG.debug("Content cache read failed", failure);
            return Optional.empty();
        }
    }

    void pathVersion(UUID id, int version, String status) {
        try {
            redis.execute(VERSION_WRITE, List.of("cnt:pathv:" + id), Integer.toString(version),
                    version + ":" + status, Long.toString(TTL.toSeconds()));
        } catch (DataAccessException failure) {
            LOG.debug("Course version cache write failed", failure);
        }
    }

    void afterCommit(UUID id, int version, String status) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                pathVersion(id, version, status);
            }
        });
    }

    boolean ready() {
        try (var connection = redis.getConnectionFactory().getConnection()) {
            return "PONG".equals(connection.ping());
        } catch (RuntimeException unavailable) {
            return false;
        }
    }
}
