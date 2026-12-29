package dev.bislamalearn.content;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Repository
class ContentStore {
    static final String COURSE = "course";
    static final String UNIT = "unit";
    static final String LESSON = "lesson";
    static final String CONCEPT = "concept";
    static final String EXPRESSION = "expression";
    static final String AUDIO = "expression_audio";

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    ContentStore(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    List<ObjectNode> query(String sql, Object... args) {
        return jdbc.query(sql, (rs, row) -> (ObjectNode) json.readTree(rs.getString(1)), args);
    }

    Optional<ObjectNode> first(String sql, Object... args) {
        return query(sql, args).stream().findFirst();
    }

    ObjectNode required(String sql, String target, Object... args) {
        return first(sql, args).orElseThrow(() -> ContentProblem.notFound(target));
    }

    ObjectNode row(String table, UUID id) {
        return required("SELECT to_jsonb(r) FROM " + table + " r WHERE id = ?", table, id);
    }

    int execute(String sql, Object... args) {
        return jdbc.update(sql, args);
    }

    void patch(String table, UUID id, ObjectNode row) {
        if (row.isEmpty()) {
            return;
        }
        String updates = row.propertyNames().stream()
                .map(column -> column + " = changes." + column).collect(Collectors.joining(", "));
        execute("UPDATE " + table + " SET " + updates
                + " FROM jsonb_populate_record(NULL::" + table + ", ?::jsonb) AS changes WHERE "
                + table + ".id = ?", row.toString(), id);
    }

    void lockMutations() {
        jdbc.query("SELECT pg_advisory_xact_lock(1142947073)", (rs, row) -> 1);
    }

    void write(String table, ObjectNode row) {
        write(table, List.of(row), "id");
    }

    void write(String table, List<ObjectNode> rows, String key) {
        if (rows.isEmpty()) {
            return;
        }
        List<String> columns = new ArrayList<>(rows.getFirst().propertyNames());
        String selected = String.join(", ", columns);
        List<String> keyColumns = List.of(key.split(", "));
        String updates = columns.stream().filter(column -> !keyColumns.contains(column))
                .map(column -> column + " = EXCLUDED." + column).collect(Collectors.joining(", "));
        String sql = "INSERT INTO " + table + " (" + selected + ") SELECT " + selected
                + " FROM jsonb_populate_recordset(NULL::" + table + ", ?::jsonb) ON CONFLICT ("
                + key + ") " + (updates.isEmpty() ? "DO NOTHING" : "DO UPDATE SET " + updates);
        for (int offset = 0; offset < rows.size(); offset += 500) {
            execute(sql, ContentJson.array(rows.subList(offset, Math.min(rows.size(), offset + 500))).toString());
        }
    }

    long meta(String key) {
        return jdbc.queryForObject("SELECT value FROM content_meta WHERE key = ?", Long.class, key);
    }

    void increment(String key) {
        increment(key, 1);
    }

    void increment(String key, int amount) {
        execute("UPDATE content_meta SET value = value + ? WHERE key = ?", amount, key);
    }

    static String uuidArray(Collection<UUID> ids) {
        return ids.stream().map(UUID::toString).collect(Collectors.joining(",", "{", "}"));
    }
}
