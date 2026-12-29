CREATE TABLE learner (
    user_id uuid PRIMARY KEY,
    display_name text NOT NULL,
    timezone text NOT NULL,
    daily_goal_xp integer NOT NULL DEFAULT 20 CHECK (daily_goal_xp IN (10, 20, 30, 50)),
    xp_total integer NOT NULL DEFAULT 0,
    streak_current integer NOT NULL DEFAULT 0,
    streak_longest integer NOT NULL DEFAULT 0,
    streak_last_day date,
    updated_at timestamptz NOT NULL,
    profile_updated_at timestamptz
);

CREATE TABLE daily_xp (
    user_id uuid NOT NULL REFERENCES learner(user_id),
    day date NOT NULL,
    xp integer NOT NULL DEFAULT 0,
    xp_learning integer NOT NULL DEFAULT 0,
    xp_contribution integer NOT NULL DEFAULT 0 CHECK (xp_contribution BETWEEN 0 AND 50),
    PRIMARY KEY (user_id, day)
);

CREATE TABLE xp_ledger (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES learner(user_id),
    amount integer NOT NULL CHECK (amount > 0),
    source text NOT NULL CHECK (source IN ('session', 'contribution', 'vote')),
    source_id uuid NOT NULL,
    day date NOT NULL,
    awarded_at timestamptz NOT NULL,
    UNIQUE (source, source_id, user_id)
);

CREATE INDEX xp_ledger_awarded_user ON xp_ledger (awarded_at, user_id) INCLUDE (amount);

CREATE TABLE lesson_completion (
    user_id uuid NOT NULL REFERENCES learner(user_id),
    lesson_id uuid NOT NULL,
    course_id uuid NOT NULL,
    times_completed integer NOT NULL,
    best_accuracy real NOT NULL CHECK (best_accuracy BETWEEN 0 AND 1),
    last_completed_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, lesson_id)
);

CREATE INDEX lesson_completion_course ON lesson_completion (user_id, course_id);

CREATE TABLE leaderboard_pending (
    week_start date NOT NULL,
    user_id uuid NOT NULL,
    PRIMARY KEY (week_start, user_id)
);

CREATE TABLE processed_events (
    event_id uuid PRIMARY KEY,
    consumer text NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX processed_events_at ON processed_events (processed_at);

CREATE TABLE outbox (
    id uuid PRIMARY KEY,
    subject text NOT NULL,
    payload jsonb NOT NULL,
    headers jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    attempts integer NOT NULL DEFAULT 0
);

CREATE INDEX outbox_unpublished ON outbox (created_at) WHERE published_at IS NULL;
CREATE INDEX outbox_published ON outbox (published_at) WHERE published_at IS NOT NULL;
