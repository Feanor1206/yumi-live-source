"""Create learner cards and their review history."""

from alembic import op

revision = "0001_memory"
down_revision = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE card (
            user_id uuid NOT NULL,
            concept_id uuid NOT NULL,
            skill text NOT NULL CHECK (skill IN ('recognize', 'produce', 'listen')),
            course_id uuid NOT NULL,
            state smallint NOT NULL,
            due timestamptz NOT NULL,
            stability double precision,
            difficulty double precision,
            reps integer NOT NULL DEFAULT 0,
            lapses integer NOT NULL DEFAULT 0,
            last_review timestamptz,
            fsrs_card jsonb NOT NULL,
            updated_at timestamptz NOT NULL,
            PRIMARY KEY (user_id, concept_id, skill)
        )
    """)
    op.execute("CREATE INDEX card_due ON card (user_id, course_id, due)")
    op.execute("""
        CREATE TABLE review_log (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL,
            concept_id uuid NOT NULL,
            skill text NOT NULL,
            course_id uuid NOT NULL,
            grade smallint NOT NULL CHECK (grade BETWEEN 1 AND 4),
            verdict text NOT NULL,
            exercise_type text NOT NULL,
            response_ms integer,
            hints_used integer,
            requeued boolean,
            reviewed_at timestamptz NOT NULL,
            applied boolean NOT NULL,
            card_before jsonb,
            card_after jsonb
        )
    """)
    op.execute("CREATE INDEX review_log_user_time ON review_log (user_id, reviewed_at)")
    op.execute("""
        CREATE TABLE user_params (
            user_id uuid PRIMARY KEY,
            parameters jsonb,
            desired_retention real NOT NULL DEFAULT 0.9,
            optimized_at timestamptz
        )
    """)
    op.execute("""
        CREATE TABLE processed_events (
            event_id uuid PRIMARY KEY,
            consumer text NOT NULL,
            processed_at timestamptz NOT NULL DEFAULT now()
        )
    """)
    op.execute("CREATE INDEX processed_events_age ON processed_events (processed_at)")


def downgrade() -> None:
    for table in ("processed_events", "user_params", "review_log", "card"):
        op.drop_table(table)
