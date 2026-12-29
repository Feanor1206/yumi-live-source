CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE course (
    id uuid PRIMARY KEY,
    external_id text UNIQUE,
    slug text NOT NULL UNIQUE,
    learner_lang text NOT NULL CHECK (learner_lang IN ('bi', 'vi')),
    target_lang text NOT NULL CHECK (target_lang IN ('bi', 'vi')),
    title jsonb NOT NULL,
    description jsonb,
    status text NOT NULL CHECK (status IN ('draft', 'in_review', 'published', 'archived')),
    path_version integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (learner_lang <> target_lang)
);

CREATE TABLE unit (
    id uuid PRIMARY KEY,
    external_id text UNIQUE,
    course_id uuid NOT NULL REFERENCES course(id),
    position integer NOT NULL CHECK (position > 0),
    title jsonb NOT NULL,
    description jsonb,
    UNIQUE (course_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE lesson (
    id uuid PRIMARY KEY,
    external_id text UNIQUE,
    unit_id uuid NOT NULL REFERENCES unit(id),
    position integer NOT NULL CHECK (position > 0),
    title jsonb NOT NULL,
    tip_markdown jsonb,
    status text NOT NULL CHECK (status IN ('draft', 'in_review', 'published', 'archived')),
    version integer NOT NULL DEFAULT 0,
    published_at timestamptz,
    distractor_concept_ids uuid[] NOT NULL DEFAULT '{}',
    UNIQUE (unit_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE concept (
    id uuid PRIMARY KEY,
    external_id text UNIQUE,
    kind text NOT NULL CHECK (kind IN ('word', 'phrase', 'sentence')),
    pos text,
    level integer NOT NULL CHECK (level BETWEEN 1 AND 10),
    gloss_en text,
    tags text[] NOT NULL DEFAULT '{}',
    image_key text,
    status text NOT NULL CHECK (status IN ('draft', 'in_review', 'published', 'archived')),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX concept_status_kind_id_idx ON concept (status, kind, id);

CREATE TABLE lesson_item (
    lesson_id uuid NOT NULL REFERENCES lesson(id) ON DELETE CASCADE,
    concept_id uuid NOT NULL REFERENCES concept(id),
    role text NOT NULL CHECK (role IN ('new', 'reinforce')),
    position integer NOT NULL CHECK (position > 0),
    PRIMARY KEY (lesson_id, position)
);
CREATE INDEX lesson_item_concept_idx ON lesson_item (concept_id);

CREATE TABLE concept_link (
    sentence_id uuid NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
    word_id uuid NOT NULL REFERENCES concept(id),
    PRIMARY KEY (sentence_id, word_id),
    CHECK (sentence_id <> word_id)
);
CREATE INDEX concept_link_reverse_idx ON concept_link (word_id);

CREATE TABLE expression (
    id uuid PRIMARY KEY,
    concept_id uuid NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
    lang text NOT NULL CHECK (lang IN ('bi', 'vi')),
    text text NOT NULL,
    text_norm text NOT NULL,
    text_fold text NOT NULL,
    is_primary boolean NOT NULL,
    accepted_variants text[] NOT NULL DEFAULT '{}',
    tokens text[],
    register text NOT NULL CHECK (register IN ('neutral', 'formal', 'informal', 'regional')),
    notes text,
    UNIQUE (concept_id, lang, text)
);
CREATE UNIQUE INDEX expression_primary_idx ON expression (concept_id, lang) WHERE is_primary;
CREATE INDEX expression_lang_norm_idx ON expression (lang, text_norm);
CREATE INDEX expression_fold_trgm_idx ON expression USING gin (text_fold gin_trgm_ops);

CREATE TABLE expression_audio (
    id uuid PRIMARY KEY,
    expression_id uuid NOT NULL REFERENCES expression(id) ON DELETE CASCADE,
    source_key text NOT NULL,
    audio_key text,
    url text,
    duration_ms integer CHECK (duration_ms > 0),
    speaker_label text,
    origin text NOT NULL CHECK (origin IN ('cms', 'contribution')),
    status text NOT NULL CHECK (status IN ('processing', 'candidate', 'approved', 'rejected', 'failed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    attempts integer NOT NULL DEFAULT 0,
    trace_headers jsonb NOT NULL DEFAULT '{}',
    UNIQUE (expression_id, source_key)
);
CREATE INDEX expression_audio_queue_idx ON expression_audio (status, id);
CREATE INDEX expression_audio_retry_idx ON expression_audio (updated_at) WHERE status IN ('processing', 'failed');

CREATE TABLE orthography_variant (
    lang text NOT NULL CHECK (lang = 'bi'),
    variant text NOT NULL,
    canonical text NOT NULL,
    PRIMARY KEY (lang, variant)
);

CREATE TABLE content_meta (
    key text PRIMARY KEY,
    value bigint NOT NULL
);
INSERT INTO content_meta (key, value) VALUES ('orthography_version', 0), ('bundle_version', 0);

CREATE TABLE outbox (
    id uuid PRIMARY KEY,
    subject text NOT NULL,
    payload jsonb NOT NULL,
    headers jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX outbox_unpublished_idx ON outbox (created_at, id) WHERE published_at IS NULL;

CREATE TABLE processed_events (
    event_id uuid PRIMARY KEY,
    consumer text NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now()
);
