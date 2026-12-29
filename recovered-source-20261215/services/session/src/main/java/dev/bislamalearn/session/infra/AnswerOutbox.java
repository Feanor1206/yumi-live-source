package dev.bislamalearn.session.infra;

import io.lettuce.core.Consumer;
import io.lettuce.core.RedisBusyException;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.StreamMessage;
import io.lettuce.core.XAutoClaimArgs;
import io.lettuce.core.XGroupCreateArgs;
import io.lettuce.core.XReadArgs;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.api.sync.RedisCommands;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
public class AnswerOutbox {
    private static final Logger LOG = LoggerFactory.getLogger(AnswerOutbox.class);
    private static final String STREAM = RedisSessionStore.OUTBOX;
    private static final int BATCH = 100;
    private static final DefaultRedisScript<Long> TRIM = new DefaultRedisScript<>("""
            local function less(a, b)
                local ax, ay = string.match(a, '^(%d+)-(%d+)$')
                local bx, by = string.match(b, '^(%d+)-(%d+)$')
                if #ax ~= #bx then return #ax < #bx end
                if ax ~= bx then return ax < bx end
                if #ay ~= #by then return #ay < #by end
                return ay < by
            end
            local bound
            local found = 0
            for _, row in ipairs(redis.call('XINFO', 'GROUPS', KEYS[1])) do
                local data = {}
                for i = 1, #row, 2 do data[row[i]] = row[i + 1] end
                if data.name == 'relay' or data.name == 'history' then
                    found = found + 1
                    local pending = redis.call('XPENDING', KEYS[1], data.name)
                    local next = pending[1] > 0 and pending[2] or data['last-delivered-id']
                    if not bound or less(next, bound) then bound = next end
                end
            end
            if found == 2 then return redis.call('XTRIM', KEYS[1], 'MINID', bound) end
            return 0
            """, Long.class);

    private final NatsBus nats;
    private final SessionHistory history;
    private final JsonMapper json;
    private final StringRedisTemplate template;
    private final RedisClient redis;
    private StatefulRedisConnection<String, String> connection;
    private final Group relay = new Group("relay");
    private final Group answers = new Group("history");

    public AnswerOutbox(NatsBus nats, SessionHistory history, JsonMapper json, StringRedisTemplate template,
                        @Value("${spring.data.redis.url}") String url) {
        this.nats = nats;
        this.history = history;
        this.json = json;
        this.template = template;
        var uri = RedisURI.create(url);
        uri.setTimeout(Duration.ofSeconds(2));
        this.redis = RedisClient.create(uri);
    }

    @Scheduled(fixedDelay = 200)
    public void relay() {
        if (!nats.ready()) {
            return;
        }
        try {
            for (var message : next(relay)) {
                JsonNode event = json.readTree(message.getBody().get("payload"));
                String type = event.required("type").asString();
                nats.publish(new SessionEvents.Pending(UUID.fromString(event.required("id").asString()),
                        "evt.session.answer.graded", type, message.getBody().get("payload"),
                        message.getBody().getOrDefault("traceparent", "")));
                commands().xack(STREAM, relay.name, message.getId());
            }
        } catch (RuntimeException problem) {
            LOG.warn("Answer relay unavailable ({})", problem.getClass().getSimpleName());
        }
    }

    @Scheduled(fixedDelay = 200)
    public void record() {
        try {
            var batch = next(answers);
            if (!batch.isEmpty()) {
                history.recordAnswers(batch.stream().map(message -> json.readTree(message.getBody().get("payload"))).toList());
                commands().xack(STREAM, answers.name,
                        batch.stream().map(StreamMessage::getId).toArray(String[]::new));
            }
        } catch (RuntimeException problem) {
            LOG.warn("Answer history writer unavailable ({})", problem.getClass().getSimpleName());
        }
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void trim() {
        if (Boolean.TRUE.equals(template.hasKey(STREAM))) {
            template.execute(TRIM, List.of(STREAM));
        }
    }

    private List<StreamMessage<String, String>> next(Group group) {
        var commands = commands();
        if (!group.initialized) {
            try {
                commands.xgroupCreate(XReadArgs.StreamOffset.from(STREAM, "0-0"), group.name,
                        XGroupCreateArgs.Builder.mkstream());
            } catch (RedisBusyException exists) {
                // Another worker may already have created this durable group.
            }
            group.initialized = true;
        }
        try {
            var claimed = commands.xautoclaim(STREAM,
                    XAutoClaimArgs.Builder.xautoclaim(group.consumer, Duration.ofSeconds(60), group.cursor).count(BATCH));
            group.cursor = claimed.getId();
            var result = new ArrayList<>(claimed.getMessages());
            if (result.size() < BATCH) {
                result.addAll(commands.xreadgroup(group.consumer, XReadArgs.Builder.count(BATCH - result.size()),
                        XReadArgs.StreamOffset.lastConsumed(STREAM)));
            }
            return result;
        } catch (io.lettuce.core.RedisCommandExecutionException failure) {
            if (failure.getMessage().contains("NOGROUP")) {
                group.initialized = false;
            }
            throw failure;
        }
    }

    private synchronized RedisCommands<String, String> commands() {
        if (connection == null || !connection.isOpen()) {
            connection = redis.connect();
        }
        return connection.sync();
    }

    @PreDestroy
    public synchronized void close() {
        if (connection != null) {
            connection.close();
        }
        redis.shutdown();
    }

    private static final class Group {
        private final String name;
        private final Consumer<String> consumer;
        private String cursor = "0-0";
        private boolean initialized;

        private Group(String name) {
            this.name = name;
            this.consumer = Consumer.from(name, UUID.randomUUID().toString());
        }
    }
}
