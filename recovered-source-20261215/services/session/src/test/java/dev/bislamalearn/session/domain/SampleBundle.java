package dev.bislamalearn.session.domain;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static dev.bislamalearn.session.domain.LearningContent.*;

public final class SampleBundle {
    private SampleBundle() {}

    public static Bundle read() {
        var path = Path.of("..", "..", "contracts", "fixtures", "sample-import.json");
        JsonNode sample = new JsonMapper().readTree(path.toFile());
        var course = sample.path("courses").get(0);
        var lesson = course.path("units").get(0).path("lessons").get(0);
        var items = new ArrayList<Item>();
        for (JsonNode item : lesson.path("items")) {
            items.add(new Item(id(item.path("concept").asString()), item.path("role").asString(), items.size()));
        }
        var concepts = new ArrayList<Concept>();
        for (JsonNode node : sample.path("concepts")) {
            String reference = node.path("external_id").asString();
            var expressions = new ArrayList<Expression>();
            for (JsonNode expression : node.path("expressions")) {
                expressions.add(new Expression(id(reference + expressions.size()), expression.path("lang").asString(),
                        expression.path("text").asString(), expression.path("is_primary").asBoolean(false),
                        strings(expression.path("accepted_variants")), strings(expression.path("tokens")), List.of()));
            }
            concepts.add(new Concept(id(reference), node.path("kind").asString(), node.path("pos").asString(null),
                    node.path("level").asInt(1), null, List.of(), expressions));
        }
        var variants = new ArrayList<Variant>();
        for (JsonNode node : sample.path("orthography_variants")) {
            variants.add(new Variant(node.path("variant").asString(), node.path("canonical").asString()));
        }
        var ids = items.stream().map(Item::conceptId).toList();
        return new Bundle(id(lesson.path("external_id").asString()), 1,
                new Course(id(course.path("external_id").asString()), course.path("learner_lang").asString(),
                        course.path("target_lang").asString()),
                items, concepts.stream().filter(concept -> ids.contains(concept.conceptId())).toList(),
                concepts.stream().filter(concept -> !ids.contains(concept.conceptId())).toList(), variants);
    }

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8));
    }

    private static List<String> strings(JsonNode node) {
        var values = new ArrayList<String>();
        node.forEach(item -> values.add(item.asString()));
        return values;
    }
}
