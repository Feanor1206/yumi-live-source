package dev.bislamalearn.progress.infra;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class LeaderboardReadsTest {
    private static final LocalDate WEEK = LocalDate.of(2026, 1, 5);
    private static final String KEY = "prg:lb:2026-W02";
    private final UUID me = UUID.randomUUID();
    private final UUID winner = UUID.randomUUID();
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    private final Leaderboards boards = new Leaderboards(mock(JdbcClient.class, RETURNS_DEEP_STUBS), redis);

    @Test
    void warmRankAndTopUseOneRedisCallIncludingWhenIAmOutsideTheTop() {
        doReturn(List.of(4L, "12", winner.toString(), "21")).when(redis)
                .execute(any(RedisScript.class), eq(List.of(KEY)), eq("1"), eq(me.toString()));
        var board = boards.weekly(WEEK, 1, me);
        assertThat(board.items()).hasSize(1);
        assertThat(board.items().getFirst().userId()).isEqualTo(winner);
        assertThat(board.items().getFirst().xp()).isEqualTo(21);
        assertThat(board.me().rank()).isEqualTo(4);
        assertThat(board.me().xp()).isEqualTo(12);
        verify(redis).execute(any(RedisScript.class), eq(List.of(KEY)), eq("1"), eq(me.toString()));
        verifyNoMoreInteractions(redis);
    }

    @Test
    void missRechecksUnderTheLockAndReadsTheRestoredScores() {
        doReturn(List.of(), Arrays.asList(null, null, winner.toString(), "21")).when(redis)
                .execute(any(RedisScript.class), eq(List.of(KEY)), eq("1"), eq(me.toString()));
        when(redis.hasKey(KEY)).thenReturn(true); // A competing restore finished under the lock.
        var board = boards.weekly(WEEK, 1, me);
        assertThat(board.items().getFirst().userId()).isEqualTo(winner);
        assertThat(board.me()).isNull();
        verify(redis, times(2)).execute(any(RedisScript.class), eq(List.of(KEY)), eq("1"), eq(me.toString()));
        verify(redis).hasKey(KEY);
        verifyNoMoreInteractions(redis);
    }

    @Test
    void aWeekWithoutLedgerRowsStillReturnsAnEmptyBoard() {
        doReturn(List.of()).when(redis)
                .execute(any(RedisScript.class), eq(List.of(KEY)), eq("1"), eq(me.toString()));
        var board = boards.weekly(WEEK, 1, me);
        assertThat(board.items()).isEmpty();
        assertThat(board.me()).isNull();
    }
}
