package dev.bislamalearn.content;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;

import static dev.bislamalearn.content.ContentJson.object;
import static org.assertj.core.api.Assertions.assertThat;

class ContentDictionaryTest {
    private final RecordingStore store = new RecordingStore();
    private final ContentReads reads = new ContentReads(store, null, null);

    @Test
    void vietnameseSearchUsesOneReadAndEscapesLikeMetacharacters() {
        assertThat(reads.search(" Nước_% ", "vi", 7)).containsExactly(store.hit);
        assertThat(store.calls).hasSize(1);
        assertThat(store.calls.getFirst()).containsExactly("", "%", "nuoc_%", "nuoc!_!%%", 7);
    }

    @Test
    void searchesBislamaWithOnlyTheCurrentTokensAndDoesNotRewriteVietnamese() {
        assertThat(reads.search(" TANGKYU, tumas! ", null, 2)).containsExactly(store.hit);
        assertThat(store.calls).hasSize(2);
        assertThat(store.calls.getFirst()).containsExactly("tangkyu tumas");
        assertThat(store.calls.getLast()).containsExactly("tankyu tumas", "tankyu tumas%", "tangkyu tumas", "tangkyu tumas%", 2);

        store.calls.clear();
        assertThat(reads.search("tangkyu", "bi", 1)).containsExactly(store.hit);
        assertThat(store.calls).hasSize(2);
        assertThat(store.calls.getLast()).containsExactly("tankyu", "tankyu%", "", "%", 1);
    }

    @Test
    void punctuationOnlyQueriesDoNotReadTheDatabase() {
        assertThat(reads.search(" .!? ", null, 20)).isEmpty();
        assertThat(store.calls).isEmpty();
    }

    private static final class RecordingStore extends ContentStore {
        final List<Object[]> calls = new ArrayList<>();
        final ObjectNode hit = object("concept_id", "01900000-0000-7000-8000-000000000001");

        RecordingStore() {
            super(null, null);
        }

        @Override
        List<ObjectNode> query(String sql, Object... args) {
            calls.add(args);
            return sql.contains("FROM orthography_variant")
                    ? List.of(object("variant", "tangkyu", "canonical", "tankyu")) : List.of(hit);
        }
    }
}
