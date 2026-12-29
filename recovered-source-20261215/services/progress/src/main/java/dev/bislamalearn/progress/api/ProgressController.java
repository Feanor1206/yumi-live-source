package dev.bislamalearn.progress.api;

import dev.bislamalearn.progress.app.ProgressQueries;
import dev.bislamalearn.progress.domain.ProgressRules;
import dev.bislamalearn.progress.domain.ProgressViews.Board;
import dev.bislamalearn.progress.domain.ProgressViews.Completion;
import dev.bislamalearn.progress.domain.ProgressViews.HistoryDay;
import dev.bislamalearn.progress.domain.ProgressViews.Items;
import dev.bislamalearn.progress.domain.ProgressViews.Summary;
import dev.bislamalearn.progress.infra.Leaderboards;
import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ProgressController {
    private final ProgressQueries queries;
    private final Leaderboards boards;
    private final Clock clock;

    ProgressController(ProgressQueries queries, Leaderboards boards, Clock clock) {
        this.queries = queries;
        this.boards = boards;
        this.clock = clock;
    }

    @GetMapping("/v1/me/summary")
    Summary summary(@AuthenticationPrincipal Jwt actor) {
        return queries.summary(UUID.fromString(actor.getSubject()));
    }

    @GetMapping("/v1/me/history")
    Items<HistoryDay> history(@AuthenticationPrincipal Jwt actor, @RequestParam(name = "days", required = false) Integer days) {
        return queries.history(UUID.fromString(actor.getSubject()), bounded(days, 30, 365));
    }

    @GetMapping("/v1/me/courses/{course_id}/completions")
    Items<Completion> completions(@AuthenticationPrincipal Jwt actor, @PathVariable("course_id") String courseId) {
        if (!Problems.isUuid(courseId)) {
            throw new Problems.InvalidRequest();
        }
        return queries.completions(UUID.fromString(actor.getSubject()), UUID.fromString(courseId));
    }

    @GetMapping("/v1/leaderboards/weekly")
    Board weekly(@AuthenticationPrincipal Jwt actor, @RequestParam(name = "week", required = false) String week,
                 @RequestParam(name = "limit", required = false) Integer limit) {
        LocalDate start;
        try {
            start = week == null ? ProgressRules.weekOf(clock.instant()) : ProgressRules.parseWeek(week);
        } catch (IllegalArgumentException invalid) {
            throw new Problems.InvalidRequest();
        }
        return boards.weekly(start, bounded(limit, 50, 100), UUID.fromString(actor.getSubject()));
    }

    private static int bounded(Integer value, int fallback, int maximum) {
        if (value == null) {
            return fallback;
        }
        if (value < 1 || value > maximum) {
            throw new Problems.InvalidRequest();
        }
        return value;
    }
}
