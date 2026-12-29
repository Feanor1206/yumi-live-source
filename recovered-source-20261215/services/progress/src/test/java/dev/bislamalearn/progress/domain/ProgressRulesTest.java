package dev.bislamalearn.progress.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class ProgressRulesTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 2);

    @Test
    void awardsXpForEachSessionKindAndCapsReviewXp() {
        assertThat(ProgressRules.sessionXp("lesson", true, 8)).isEqualTo(15);
        assertThat(ProgressRules.sessionXp("lesson", false, 15)).isEqualTo(10);
        assertThat(ProgressRules.sessionXp("review", false, 9)).isEqualTo(8);
        assertThat(ProgressRules.sessionXp("practice", false, 18)).isEqualTo(10);
        assertThatIllegalArgumentException().isThrownBy(() -> ProgressRules.sessionXp("other", false, 9));
    }

    @Test
    void sharesOneDailyCapAcrossContributionActivities() {
        assertThat(ProgressRules.contributionXp("translate")).isEqualTo(3);
        assertThat(ProgressRules.contributionXp("record")).isEqualTo(5);
        assertThat(ProgressRules.capContribution(5, 48)).isEqualTo(2);
        assertThat(ProgressRules.capContribution(1, 50)).isZero();
        assertThat(ProgressRules.capContribution(3, 0)).isEqualTo(3);
    }

    @Test
    void eventZoneWinsAndInvalidZonesUseProfileOrDefault() {
        Instant session = Instant.parse("2026-12-02T16:30:00Z");
        assertThat(ProgressRules.localDay(session, "Asia/Ho_Chi_Minh", "Pacific/Efate")).isEqualTo(TODAY);
        assertThat(ProgressRules.localDay(session, "invalid", "Pacific/Efate")).isEqualTo(TODAY.plusDays(1));
        assertThat(ProgressRules.localDay(session, "", "invalid")).isEqualTo(TODAY);
    }

    @Test
    void startsExtendsAndResetsAStreakOnlyForNewLearningDays() {
        var started = ProgressRules.Streak.empty().learn(TODAY);
        assertThat(started.change()).isEqualTo("started");
        assertThat(started.streak()).isEqualTo(new ProgressRules.Streak(1, 1, TODAY));
        var extended = started.streak().learn(TODAY.plusDays(1));
        assertThat(extended.change()).isEqualTo("extended");
        assertThat(extended.streak()).isEqualTo(new ProgressRules.Streak(2, 2, TODAY.plusDays(1)));
        var reset = extended.streak().learn(TODAY.plusDays(3));
        assertThat(reset.change()).isEqualTo("reset");
        assertThat(reset.streak()).isEqualTo(new ProgressRules.Streak(1, 2, TODAY.plusDays(3)));
    }

    @Test
    void sameDayAndLateCompletionCannotRewriteStreakAndStreakExpires() {
        var streak = new ProgressRules.Streak(2, 3, TODAY);
        assertThat(streak.learn(TODAY)).isEqualTo(new ProgressRules.StreakUpdate(streak, null));
        assertThat(streak.learn(TODAY.minusDays(1))).isEqualTo(new ProgressRules.StreakUpdate(streak, null));
        assertThat(streak.currentOn(TODAY.plusDays(1))).isEqualTo(2);
        assertThat(streak.currentOn(TODAY.plusDays(2))).isZero();
    }

    @Test
    void usesUtcIsoWeekAndRejectsImpossibleWeeks() {
        Instant instant = Instant.parse("2027-01-01T23:30:00Z");
        LocalDate monday = ProgressRules.weekOf(instant);
        assertThat(monday).isEqualTo(LocalDate.of(2026, 12, 28));
        assertThat(ProgressRules.formatWeek(monday)).isEqualTo("2026-W53");
        assertThat(ProgressRules.parseWeek("2026-W53")).isEqualTo(monday);
        assertThatIllegalArgumentException().isThrownBy(() -> ProgressRules.parseWeek("2027-W53"));
        assertThat(instant.atOffset(ZoneOffset.UTC).toLocalDate()).isEqualTo(LocalDate.of(2027, 1, 1));
    }
}
