package dev.bislamalearn.content;

import org.junit.jupiter.api.Test;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ContentTextTest {
    @Test
    void normalizesWithTheSharedOrthographyRules() {
        assertThat(ContentText.normalize("  PIKININI!  ", "bi", Map.of("pikinini", "pikinin")))
                .isEqualTo("pikinin");
        assertThat(ContentText.normalize("  Nước\u00A0 \u2014 nước  ", "vi", Map.of()))
                .isEqualTo("nước nước");
        assertThat(ContentText.fold("đồ uống có nước")).isEqualTo("do uong co nuoc");
    }

    @Test
    void generatesVersionSevenIdentifiers() {
        var first = ContentText.id();
        assertThat(first.version()).isEqualTo(7);
        assertThat(first.variant()).isEqualTo(2);
        assertThat(first).isNotEqualTo(ContentText.id());
    }
}
