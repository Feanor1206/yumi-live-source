package dev.bislamalearn.content;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "course")
class CourseRow {
    @Id UUID id;
    String slug;
    @Column(name = "learner_lang") String learnerLang;
    @Column(name = "target_lang") String targetLang;
    String status;
    @JdbcTypeCode(SqlTypes.JSON) Map<String, String> title;
    @JdbcTypeCode(SqlTypes.JSON) Map<String, String> description;

    protected CourseRow() {}

    private static tools.jackson.databind.node.ObjectNode localized(Map<String, String> text) {
        if (text == null) {
            return null;
        }
        var result = ContentJson.object();
        text.forEach(result::put);
        return result;
    }

    tools.jackson.databind.node.ObjectNode view() {
        return ContentJson.omitNull(ContentJson.object(
                "id", id, "slug", slug, "learner_lang", learnerLang, "target_lang", targetLang,
                "title", localized(title), "description", localized(description), "status", status),
                "id", "slug", "learner_lang", "target_lang", "title", "description", "status");
    }
}
