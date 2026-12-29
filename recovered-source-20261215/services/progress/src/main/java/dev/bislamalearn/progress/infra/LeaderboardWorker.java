package dev.bislamalearn.progress.infra;

import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class LeaderboardWorker {
    private static final Logger LOG = LoggerFactory.getLogger(LeaderboardWorker.class);
    private final Leaderboards boards;
    private final Clock clock;
    private boolean restored;

    LeaderboardWorker(Leaderboards boards, Clock clock) {
        this.boards = boards;
        this.clock = clock;
    }

    @Scheduled(fixedDelay = 200)
    void refresh() {
        try {
            if (!restored) {
                boards.restoreCurrent(clock);
                restored = true;
            }
            boards.flushPending();
        } catch (DataAccessException unavailable) {
            LOG.debug("Leaderboard refresh deferred", unavailable);
        }
    }
}
