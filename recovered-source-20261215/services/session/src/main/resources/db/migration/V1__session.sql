CREATE TABLE session_summary (
    session_id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    lesson_id uuid,
    kind text NOT NULL CHECK (kind IN ('lesson', 'review', 'practice')),
    correct integer NOT NULL,
    almost integer NOT NULL,
    incorrect integer NOT NULL,
    skipped integer NOT NULL,
    total_answered integer NOT NULL,
    accuracy double precision NOT NULL,
    perfect boolean NOT NULL,
    duration_ms integer NOT NULL,
    xp_preview integer NOT NULL,
    started_at timestamptz NOT NULL,
    completed_at timestamptz NOT NULL
);
CREATE INDEX session_summary_user_date ON session_summary (user_id, completed_at DESC, session_id DESC);
CREATE INDEX session_summary_user_course_date ON session_summary (user_id, course_id, completed_at DESC, session_id DESC);

CREATE TABLE answer (
    event_id uuid PRIMARY KEY,
    session_id uuid NOT NULL,
    user_id uuid NOT NULL,
    exercise_id text NOT NULL,
    exercise_type text NOT NULL,
    verdict text NOT NULL,
    response_ms integer NOT NULL,
    hints_used integer NOT NULL,
    requeued boolean NOT NULL,
    items jsonb NOT NULL,
    answered_at timestamptz NOT NULL
);
CREATE INDEX answer_session ON answer (session_id);

CREATE TABLE outbox (
    id uuid PRIMARY KEY,
    subject text NOT NULL,
    payload jsonb NOT NULL,
    headers jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX outbox_unpublished ON outbox (created_at) WHERE published_at IS NULL;

CREATE TABLE processed_events (
    event_id uuid PRIMARY KEY,
    consumer text NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now()
);
