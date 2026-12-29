package dev.bislamalearn.content;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static dev.bislamalearn.content.ContentJson.object;
import static org.assertj.core.api.Assertions.assertThat;

class ContentImportBatchTest {
    @Test
    void importedChangesKeepOneSchemaValidEventPerIdWithBoundedWritesAndUnchangedRevisionDelta() throws IOException {
        var store = new CapturingStore();
        var trace = new ContentTrace(null, null) {
            @Override ObjectNode headers() { return object("request_id", "test-parent"); }
        };
        var publishing = new ContentPublishing(store, null, null, new ContentEvents(store, null, trace));
        var ids = IntStream.range(0, 1001).mapToObj(i -> ContentText.id()).toList();

        publishing.importedConceptsChanged(List.of());
        assertThat(store.revisions).isEmpty();
        assertThat(store.batches).isEmpty();
        publishing.importedConceptsChanged(ids);

        assertThat(store.revisions).containsExactly(ids.size());
        assertThat(store.batches).extracting(List::size).containsExactly(500, 500, 1);
        var events = store.batches.stream().flatMap(List::stream).toList();
        var uniqueIds = new HashSet<UUID>();
        var schemas = new ContentSchemas();
        for (int i = 0; i < ids.size(); i++) {
            var row = events.get(i);
            var data = row.path("payload").path("data");
            String eventId = row.path("id").asString();
            assertThat(uniqueIds.add(UUID.fromString(eventId))).isTrue();
            assertThat(row.path("subject").asString()).isEqualTo("evt.content.concept.updated");
            assertThat(row.path("payload").path("id").asString()).isEqualTo(eventId);
            assertThat(row.path("payload").path("subject").asString()).isEqualTo(ids.get(i).toString());
            assertThat(row.path("headers").path("ce-type").asString()).isEqualTo("content.concept.updated.v1");
            assertThat(row.path("headers").path("request_id").asString()).isEqualTo("test-parent");
            assertThat(ContentJson.ids(data.path("concept_ids"))).containsExactly(ids.get(i));
            assertThat(data.path("reason").asString()).isEqualTo("updated");
            Instant.parse(data.path("updated_at").asString());
        }
        assertThat(schemas.errors("content.concept.updated.v1", events.getLast().path("payload")).isEmpty()).isTrue();
    }

    private static final class CapturingStore extends ContentStore {
        final List<Integer> revisions = new ArrayList<>();
        final List<List<ObjectNode>> batches = new ArrayList<>();

        CapturingStore() { super(null, null); }

        @Override void increment(String key, int amount) {
            assertThat(key).isEqualTo("bundle_version");
            revisions.add(amount);
        }

        @Override void write(String table, List<ObjectNode> rows, String key) {
            assertThat(table).isEqualTo("outbox");
            assertThat(key).isEqualTo("id");
            batches.add(List.copyOf(rows));
        }
    }
}
