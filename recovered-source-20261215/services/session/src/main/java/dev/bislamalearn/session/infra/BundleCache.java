package dev.bislamalearn.session.infra;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import static dev.bislamalearn.session.domain.LearningContent.*;

@Component
public class BundleCache {
    private static final String VERSION = "sess:bundlever:";
    private static final String EPOCH = "sess:bundleepoch";
    private static final String ALL = "sess:bundles";
    private static final String CONCEPT = "sess:concept2bundles:";
    private static final Duration TTL = Duration.ofMinutes(30);

    private static final DefaultRedisScript<Long> PUT = new DefaultRedisScript<>("""
            if (redis.call('GET', KEYS[1]) or '0') ~= ARGV[1] then return 0 end
            local known = redis.call('GET', KEYS[2])
            if known and tonumber(known) > tonumber(ARGV[2]) then return 0 end
            redis.call('SET', KEYS[2], ARGV[2])
            redis.call('SET', KEYS[3], ARGV[3], 'PX', ARGV[4])
            for index = 4, #KEYS do
                redis.call('ZREMRANGEBYSCORE', KEYS[index], '-inf', ARGV[5])
                redis.call('ZADD', KEYS[index], ARGV[6], KEYS[3])
                redis.call('PEXPIRE', KEYS[index], ARGV[4])
            end
            return 1
            """, Long.class);

    private static final DefaultRedisScript<Long> PUBLISHED = new DefaultRedisScript<>("""
            local old = redis.call('GET', KEYS[2])
            if old and tonumber(old) > tonumber(ARGV[2]) then return 0 end
            if old then redis.call('DEL', ARGV[1] .. old) end
            redis.call('SET', KEYS[2], ARGV[2])
            return redis.call('INCR', KEYS[1])
            """, Long.class);

    private static final DefaultRedisScript<Long> INVALIDATE = new DefaultRedisScript<>("""
            for index = 2, #KEYS do
                local bundles = redis.call('ZRANGE', KEYS[index], 0, -1)
                for _, bundle in ipairs(bundles) do redis.call('DEL', bundle) end
                redis.call('DEL', KEYS[index])
            end
            return redis.call('INCR', KEYS[1])
            """, Long.class);

    private final StringRedisTemplate redis;
    private final JsonMapper json;
    private final DependencyClients content;
    private final Cache<UUID, Versioned> local = Caffeine.newBuilder()
            .expireAfterWrite(Duration.ofSeconds(60)).maximumSize(500).build();

    public BundleCache(StringRedisTemplate redis, JsonMapper json, DependencyClients content) {
        this.redis = redis;
        this.json = json;
        this.content = content;
    }

    public Bundle lesson(UUID id) {
        var pointers = redis.opsForValue().multiGet(List.of(VERSION + id, EPOCH));
        String version = pointers.get(0);
        String epoch = pointers.get(1) == null ? "0" : pointers.get(1);
        if (version != null) {
            Versioned existing = local.getIfPresent(id);
            if (existing != null && version.equals(existing.version()) && epoch.equals(existing.epoch())) {
                return existing.bundle();
            }
            String payload = redis.opsForValue().get(bundleKey(id, version));
            if (payload != null) {
                Bundle bundle = json.readValue(payload, Bundle.class);
                local.put(id, new Versioned(version, epoch, bundle));
                return bundle;
            }
        }
        Bundle refreshed = content.lesson(id);
        if (!id.equals(refreshed.lessonId()) || refreshed.lessonVersion() == null || refreshed.lessonVersion() < 1) {
            throw dev.bislamalearn.session.domain.SessionFault.contentUnavailable();
        }
        var identifier = refreshed.lessonVersion().toString();
        var keys = new ArrayList<>(List.of(EPOCH, VERSION + id, bundleKey(id, identifier), ALL));
        Stream.concat(refreshed.concepts().stream(), refreshed.distractorPool().stream())
                .map(concept -> CONCEPT + concept.conceptId()).distinct().forEach(keys::add);
        long now = System.currentTimeMillis();
        Long wrote = redis.execute(PUT, keys, epoch, identifier, json.writeValueAsString(refreshed),
                Long.toString(TTL.toMillis()), Long.toString(now), Long.toString(now + TTL.toMillis()));
        if (Long.valueOf(1).equals(wrote)) {
            local.put(id, new Versioned(identifier, epoch, refreshed));
        }
        return refreshed;
    }

    public void lessonPublished(UUID lessonId, int version) {
        redis.execute(PUBLISHED, List.of(EPOCH, VERSION + lessonId),
                bundleKey(lessonId, ""), Integer.toString(version));
        local.invalidate(lessonId);
    }

    public void conceptsUpdated(List<UUID> concepts, boolean all) {
        var keys = new ArrayList<>(List.of(EPOCH));
        if (all) {
            keys.add(ALL);
        } else {
            concepts.stream().distinct().map(id -> CONCEPT + id).forEach(keys::add);
        }
        redis.execute(INVALIDATE, keys);
        local.invalidateAll();
    }

    private static String bundleKey(UUID id, String version) {
        return "sess:bundle:" + id + ":" + version;
    }

    private record Versioned(String version, String epoch, Bundle bundle) {}
}
