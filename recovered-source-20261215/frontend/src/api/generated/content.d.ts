export interface paths {
    "/healthz": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["healthz"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/readyz": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["readyz"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/courses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Published courses only. */
        get: operations["listCourses"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/courses/{course_id}/path": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Units and lessons of a course (published only). Supports ETag / If-None-Match. */
        get: operations["getCoursePath"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/lessons/{lesson_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Lesson preview (tips + vocabulary list) shown before starting. */
        get: operations["getLesson"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Resolve published concepts by id (used by the "my words" screen). Unknown ids are omitted. */
        get: operations["lookupConcepts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/dictionary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Search published expressions in both languages (trigram on normalized text, diacritics-insensitive). */
        get: operations["searchDictionary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/courses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["adminListCourses"];
        put?: never;
        post: operations["adminCreateCourse"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/courses/{course_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["adminUpdateCourse"];
        trace?: never;
    };
    "/v1/admin/courses/{course_id}/units": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["adminCreateUnit"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/units/{unit_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["adminUpdateUnit"];
        trace?: never;
    };
    "/v1/admin/units/{unit_id}/lessons": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["adminCreateLesson"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/lessons/{lesson_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["adminGetLesson"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["adminUpdateLesson"];
        trace?: never;
    };
    "/v1/admin/lessons/{lesson_id}/items": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** @description Replace the ordered item list of a draft lesson. */
        put: operations["adminReplaceLessonItems"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/lessons/{lesson_id}/publish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Requires reviewer or admin. All referenced concepts must be published and have a primary expression
         *     in both course languages. Increments lesson version, precomputes distractor pool, emits evt.content.lesson.published.
         */
        post: operations["adminPublishLesson"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["adminListConcepts"];
        put?: never;
        post: operations["adminCreateConcept"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/concepts/{concept_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["adminGetConcept"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * @description Status transitions: draft→in_review (native_speaker+), in_review→published|draft (reviewer+),
         *     published→archived (admin). Invalid transition → 409 INVALID_TRANSITION.
         *     Any change to a published concept emits evt.content.concept.updated.
         */
        patch: operations["adminUpdateConcept"];
        trace?: never;
    };
    "/v1/admin/concepts/{concept_id}/expressions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["adminAddExpression"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/expressions/{expression_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** @description Only allowed while concept is draft; otherwise 409. */
        delete: operations["adminDeleteExpression"];
        options?: never;
        head?: never;
        patch: operations["adminUpdateExpression"];
        trace?: never;
    };
    "/v1/admin/expressions/{expression_id}/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Attach an uploaded source file (uploaded via speech POST /v1/uploads with purpose content_audio_src).
         *     Content calls speech /internal/v1/transcode; audio starts as processing, becomes candidate when done.
         */
        post: operations["adminAttachAudio"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/audio/{audio_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** @description Requires reviewer or admin. Approving audio of a published concept emits evt.content.concept.updated (reason audio_changed). */
        patch: operations["adminReviewAudio"];
        trace?: never;
    };
    "/v1/admin/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Review queue. */
        get: operations["adminListAudio"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/orthography-variants": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["adminGetOrthographyVariants"];
        /** @description Replace the whole table. Emits evt.content.concept.updated with reason orthography_changed and empty concept_ids. */
        put: operations["adminReplaceOrthographyVariants"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/import": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Requires admin. Upsert by external_id in a single transaction. With dry_run=true nothing is written.
         *     Imported concepts/lessons keep the status given in the document (default draft).
         */
        post: operations["adminImport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Export a course in import format (round-trip). */
        get: operations["adminExport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/v1/lessons/{lesson_id}/bundle": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Everything session needs to build exercises for one lesson. Only published data; only approved audio. */
        get: operations["internalGetLessonBundle"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/v1/concepts/batch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description For review sessions (concepts outside any single lesson). Unknown/unpublished ids are omitted. */
        post: operations["internalGetConceptsBatch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/v1/expressions/sample": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Keyset-paginated published expressions, used by contribution to fill its prompt pool. */
        get: operations["internalSampleExpressions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        PublishStatus: "draft" | "in_review" | "published" | "archived";
        /** @enum {string} */
        ConceptKind: "word" | "phrase" | "sentence";
        /** @description At least one of vi/en should be present. */
        LocalizedText: {
            vi?: string;
            en?: string;
        };
        Course: {
            id: components["schemas"]["Uuid"];
            slug: string;
            learner_lang: components["schemas"]["Lang"];
            target_lang: components["schemas"]["Lang"];
            title: components["schemas"]["LocalizedText"];
            description?: components["schemas"]["LocalizedText"];
            status: components["schemas"]["PublishStatus"];
        };
        CourseInput: {
            slug: string;
            learner_lang: components["schemas"]["Lang"];
            target_lang: components["schemas"]["Lang"];
            title: components["schemas"]["LocalizedText"];
            description?: components["schemas"]["LocalizedText"];
        };
        CoursePatch: {
            title?: components["schemas"]["LocalizedText"];
            description?: components["schemas"]["LocalizedText"];
            status?: components["schemas"]["PublishStatus"];
        };
        Unit: {
            id: components["schemas"]["Uuid"];
            course_id: components["schemas"]["Uuid"];
            position: number;
            title: components["schemas"]["LocalizedText"];
            description?: components["schemas"]["LocalizedText"];
        };
        UnitInput: {
            position: number;
            title: components["schemas"]["LocalizedText"];
            description?: components["schemas"]["LocalizedText"];
        };
        CoursePath: {
            course: components["schemas"]["Course"];
            /** @description Increments on every lesson publish in this course */
            version: number;
            units: {
                id: components["schemas"]["Uuid"];
                position: number;
                title: components["schemas"]["LocalizedText"];
                description?: components["schemas"]["LocalizedText"];
                lessons: {
                    id: components["schemas"]["Uuid"];
                    position: number;
                    title: components["schemas"]["LocalizedText"];
                    concept_count: number;
                    has_tip: boolean;
                }[];
            }[];
        };
        LessonDetail: {
            id: components["schemas"]["Uuid"];
            course_id: components["schemas"]["Uuid"];
            unit_id: components["schemas"]["Uuid"];
            title: components["schemas"]["LocalizedText"];
            tip_markdown?: components["schemas"]["LocalizedText"];
            version: number;
            /** @description role=new concepts only */
            vocabulary: components["schemas"]["BundleConcept"][];
        };
        LessonItem: {
            concept_id: components["schemas"]["Uuid"];
            /** @enum {string} */
            role: "new" | "reinforce";
            position: number;
        };
        LessonInput: {
            position: number;
            title: components["schemas"]["LocalizedText"];
            tip_markdown?: components["schemas"]["LocalizedText"];
        };
        AdminLesson: {
            id: components["schemas"]["Uuid"];
            unit_id: components["schemas"]["Uuid"];
            course_id: components["schemas"]["Uuid"];
            position: number;
            title: components["schemas"]["LocalizedText"];
            tip_markdown?: components["schemas"]["LocalizedText"];
            status: components["schemas"]["PublishStatus"];
            version: number;
            /** Format: date-time */
            published_at?: string | null;
            items: components["schemas"]["LessonItem"][];
        };
        ConceptInput: {
            external_id?: string;
            kind: components["schemas"]["ConceptKind"];
            /** @description noun, verb, adj, adv, pron, prep, conj, interj, num, phrase... */
            pos?: string;
            /** @default 1 */
            level?: number;
            gloss_en?: string;
            tags?: string[];
            image_key?: string;
            /** @description For sentences - word concepts contained in it. */
            linked_concept_ids?: components["schemas"]["Uuid"][];
        };
        ConceptPatch: {
            pos?: string;
            level?: number;
            gloss_en?: string;
            tags?: string[];
            image_key?: string | null;
            linked_concept_ids?: components["schemas"]["Uuid"][];
            status?: components["schemas"]["PublishStatus"];
        };
        AdminConcept: {
            id: components["schemas"]["Uuid"];
            external_id?: string | null;
            kind: components["schemas"]["ConceptKind"];
            pos?: string | null;
            level: number;
            gloss_en?: string | null;
            tags: string[];
            image_key?: string | null;
            status: components["schemas"]["PublishStatus"];
            expressions: components["schemas"]["Expression"][];
            linked_concept_ids: components["schemas"]["Uuid"][];
            updated_at: components["schemas"]["Timestamp"];
        };
        ExpressionInput: {
            lang: components["schemas"]["Lang"];
            text: string;
            /** @default false */
            is_primary?: boolean;
            accepted_variants?: string[];
            /** @description Tiles for word_bank. Joined with single spaces must equal text (case/punctuation-insensitive). */
            tokens?: string[];
            /**
             * @default neutral
             * @enum {string}
             */
            register?: "neutral" | "formal" | "informal" | "regional";
            notes?: string;
        };
        Expression: {
            id: components["schemas"]["Uuid"];
            concept_id: components["schemas"]["Uuid"];
            lang: components["schemas"]["Lang"];
            text: string;
            is_primary: boolean;
            accepted_variants: string[];
            tokens?: string[] | null;
            /** @enum {string} */
            register: "neutral" | "formal" | "informal" | "regional";
            notes?: string | null;
            audio: components["schemas"]["ExpressionAudio"][];
        };
        ExpressionAudio: {
            id: components["schemas"]["Uuid"];
            expression_id: components["schemas"]["Uuid"];
            /** @enum {string} */
            status: "processing" | "candidate" | "approved" | "rejected" | "failed";
            /** @description /media/content-audio/<key> when transcoded */
            url?: string | null;
            duration_ms?: number | null;
            speaker_label?: string | null;
            /**
             * @default cms
             * @enum {string}
             */
            origin?: "cms" | "contribution";
            created_at: components["schemas"]["Timestamp"];
        };
        OrthographyVariant: {
            /** @constant */
            lang: "bi";
            /** @description Single token */
            variant: string;
            canonical: string;
        };
        BundleCourse: {
            id: components["schemas"]["Uuid"];
            learner_lang: components["schemas"]["Lang"];
            target_lang: components["schemas"]["Lang"];
        };
        BundleExpression: {
            expression_id: components["schemas"]["Uuid"];
            lang: components["schemas"]["Lang"];
            text: string;
            is_primary: boolean;
            accepted_variants: string[];
            tokens?: string[] | null;
            /** @description Approved audio only */
            audio: {
                audio_id: components["schemas"]["Uuid"];
                url: string;
                duration_ms: number;
            }[];
        };
        BundleConcept: {
            concept_id: components["schemas"]["Uuid"];
            kind: components["schemas"]["ConceptKind"];
            pos?: string | null;
            level: number;
            gloss_en?: string | null;
            image_url?: string | null;
            /** @description For sentences - word concepts it contains (used for hints). Linked concepts that are published are included in the bundle's distractor_pool or concepts. */
            linked_concept_ids?: components["schemas"]["Uuid"][];
            expressions: components["schemas"]["BundleExpression"][];
        };
        LessonBundle: {
            lesson_id: components["schemas"]["Uuid"];
            lesson_version: number;
            course: components["schemas"]["BundleCourse"];
            items: components["schemas"]["LessonItem"][];
            concepts: components["schemas"]["BundleConcept"][];
            /** @description Up to 40 precomputed distractors + linked word concepts of sentences in the lesson */
            distractor_pool: components["schemas"]["BundleConcept"][];
            orthography_variants: components["schemas"]["OrthographyVariant"][];
        };
        ImportReport: {
            dry_run: boolean;
            /** @description Counts per entity type: courses, units, lessons, concepts, expressions */
            created: {
                [key: string]: number;
            };
            updated: {
                [key: string]: number;
            };
            unchanged: {
                [key: string]: number;
            };
            errors: {
                /** @description JSON pointer into the document */
                path: string;
                message: string;
            }[];
        };
        Health: {
            /** @enum {string} */
            status: "ok" | "degraded" | "down";
            checks?: {
                [key: string]: "ok" | "down";
            };
        };
        /**
         * Format: uuid
         * @description UUID v7
         */
        Uuid: string;
        /**
         * @description bi = Bislama, vi = Vietnamese
         * @enum {string}
         */
        Lang: "bi" | "vi";
        FieldError: {
            field: string;
            message: string;
        };
        Problem: {
            type: string;
            title: string;
            status: number;
            /** @description Machine-readable error code, e.g. VALIDATION_FAILED */
            code: string;
            detail?: string;
            instance?: string;
            errors?: components["schemas"]["FieldError"][];
            trace_id?: string;
        };
        /**
         * Format: date-time
         * @description RFC 3339, UTC
         */
        Timestamp: string;
        localized: {
            vi?: string;
            en?: string;
        };
        /**
         * Content import/export document
         * @description Upsert by external_id. Concepts are shared between courses; lessons reference concepts by external_id. See docs/domain.md §1 and §8.
         */
        "import-format.schema": {
            /** @constant */
            format_version: 1;
            note?: string;
            orthography_variants?: {
                /** @constant */
                lang?: "bi";
                variant: string;
                canonical: string;
            }[];
            concepts: {
                external_id: string;
                /** @enum {unknown} */
                kind: "word" | "phrase" | "sentence";
                pos?: string;
                level?: number;
                gloss_en?: string;
                tags?: string[];
                /** @enum {unknown} */
                status?: "draft" | "in_review" | "published";
                /** @description external_ids of word concepts contained in this sentence */
                links?: string[];
                expressions: {
                    /** @enum {unknown} */
                    lang: "bi" | "vi";
                    text: string;
                    is_primary?: boolean;
                    accepted_variants?: string[];
                    tokens?: string[];
                    /** @enum {unknown} */
                    register?: "neutral" | "formal" | "informal" | "regional";
                    notes?: string;
                }[];
            }[];
            courses?: {
                external_id: string;
                slug: string;
                /** @enum {unknown} */
                learner_lang: "bi" | "vi";
                /** @enum {unknown} */
                target_lang: "bi" | "vi";
                title: components["schemas"]["localized"];
                description?: components["schemas"]["localized"];
                /** @enum {unknown} */
                status?: "draft" | "in_review" | "published";
                units: {
                    external_id: string;
                    position: number;
                    title: components["schemas"]["localized"];
                    description?: components["schemas"]["localized"];
                    lessons: {
                        external_id: string;
                        position: number;
                        title: components["schemas"]["localized"];
                        tip_markdown?: components["schemas"]["localized"];
                        /** @enum {unknown} */
                        status?: "draft" | "in_review" | "published";
                        items: {
                            /** @description concept external_id */
                            concept: string;
                            /** @enum {unknown} */
                            role: "new" | "reinforce";
                        }[];
                    }[];
                }[];
            }[];
            $defs: {
                localized: {
                    vi?: string;
                    en?: string;
                };
            };
        };
    };
    responses: {
        /** @description Health status */
        Healthy: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Health"];
            };
        };
        /** @description ETag matched */
        NotModified: {
            headers: {
                [name: string]: unknown;
            };
            content?: never;
        };
        /** @description Missing or invalid token (code UNAUTHENTICATED) */
        Unauthorized: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Resource not found (code NOT_FOUND) */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Authenticated but lacks role (code FORBIDDEN) */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description State conflict (code CONFLICT or service-specific) */
        Conflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Request body or parameters invalid (code VALIDATION_FAILED) */
        ValidationFailed: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        CourseId: components["schemas"]["Uuid"];
        UnitId: components["schemas"]["Uuid"];
        LessonId: components["schemas"]["Uuid"];
        ConceptId: components["schemas"]["Uuid"];
        ExpressionId: components["schemas"]["Uuid"];
        IfNoneMatch: string;
        Limit: number;
        Cursor: string;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    healthz: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: components["responses"]["Healthy"];
        };
    };
    readyz: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: components["responses"]["Healthy"];
            503: components["responses"]["Healthy"];
        };
    };
    listCourses: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Courses */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["Course"][];
                    };
                };
            };
        };
    };
    getCoursePath: {
        parameters: {
            query?: never;
            header?: {
                "If-None-Match"?: components["parameters"]["IfNoneMatch"];
            };
            path: {
                course_id: components["parameters"]["CourseId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Course path */
            200: {
                headers: {
                    ETag?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CoursePath"];
                };
            };
            304: components["responses"]["NotModified"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
        };
    };
    getLesson: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lesson_id: components["parameters"]["LessonId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lesson detail */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LessonDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
        };
    };
    lookupConcepts: {
        parameters: {
            query: {
                ids: components["schemas"]["Uuid"][];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Concepts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["BundleConcept"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    searchDictionary: {
        parameters: {
            query: {
                q: string;
                /** @description Restrict matching to one language; omit for both. */
                lang?: components["schemas"]["Lang"];
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Matches */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["BundleConcept"][];
                    };
                };
            };
        };
    };
    adminListCourses: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description All courses incl. drafts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["Course"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    adminCreateCourse: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CourseInput"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Course"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminUpdateCourse: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                course_id: components["parameters"]["CourseId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CoursePatch"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Course"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminCreateUnit: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                course_id: components["parameters"]["CourseId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UnitInput"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Unit"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminUpdateUnit: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                unit_id: components["parameters"]["UnitId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UnitInput"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Unit"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminCreateLesson: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                unit_id: components["parameters"]["UnitId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LessonInput"];
            };
        };
        responses: {
            /** @description Created (status draft) */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminLesson"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminGetLesson: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lesson_id: components["parameters"]["LessonId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lesson incl. items */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminLesson"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    adminUpdateLesson: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lesson_id: components["parameters"]["LessonId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LessonInput"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminLesson"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminReplaceLessonItems: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lesson_id: components["parameters"]["LessonId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    items: components["schemas"]["LessonItem"][];
                };
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminLesson"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminPublishLesson: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lesson_id: components["parameters"]["LessonId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Published */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminLesson"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            /** @description code LESSON_NOT_PUBLISHABLE; errors[] lists offending concept ids */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminListConcepts: {
        parameters: {
            query?: {
                q?: string;
                status?: components["schemas"]["PublishStatus"];
                kind?: components["schemas"]["ConceptKind"];
                /** @description Only concepts with no primary expression in this language (translation backlog). */
                missing_lang?: components["schemas"]["Lang"];
                limit?: components["parameters"]["Limit"];
                cursor?: components["parameters"]["Cursor"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Page */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["AdminConcept"][];
                        next_cursor: string | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    adminCreateConcept: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConceptInput"];
            };
        };
        responses: {
            /** @description Created (draft) */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminConcept"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminGetConcept: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                concept_id: components["parameters"]["ConceptId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Concept */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminConcept"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    adminUpdateConcept: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                concept_id: components["parameters"]["ConceptId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConceptPatch"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminConcept"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminAddExpression: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                concept_id: components["parameters"]["ConceptId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExpressionInput"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Expression"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminDeleteExpression: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                expression_id: components["parameters"]["ExpressionId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    adminUpdateExpression: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                expression_id: components["parameters"]["ExpressionId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExpressionInput"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Expression"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminAttachAudio: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                expression_id: components["parameters"]["ExpressionId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    source_key: string;
                    /** @description Pseudonymous label, e.g. "native-1" */
                    speaker_label?: string;
                };
            };
        };
        responses: {
            /** @description Accepted */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExpressionAudio"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminReviewAudio: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                audio_id: components["schemas"]["Uuid"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    status: "approved" | "rejected";
                };
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExpressionAudio"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    adminListAudio: {
        parameters: {
            query?: {
                status?: "processing" | "candidate" | "approved" | "rejected";
                limit?: components["parameters"]["Limit"];
                cursor?: components["parameters"]["Cursor"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Page */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["ExpressionAudio"][];
                        next_cursor: string | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    adminGetOrthographyVariants: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Full table */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["OrthographyVariant"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    adminReplaceOrthographyVariants: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    items: components["schemas"]["OrthographyVariant"][];
                };
            };
        };
        responses: {
            /** @description Replaced */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["OrthographyVariant"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    adminImport: {
        parameters: {
            query?: {
                dry_run?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["import-format.schema"];
            };
        };
        responses: {
            /** @description Report */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ImportReport"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            /** @description code IMPORT_INVALID; report included in errors[] */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminExport: {
        parameters: {
            query: {
                course_id: components["schemas"]["Uuid"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Document */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["import-format.schema"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    internalGetLessonBundle: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lesson_id: components["parameters"]["LessonId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Bundle */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LessonBundle"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
        };
    };
    internalGetConceptsBatch: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    concept_ids: components["schemas"]["Uuid"][];
                    course_id: components["schemas"]["Uuid"];
                    /** @default true */
                    include_distractors?: boolean;
                };
            };
        };
        responses: {
            /** @description Concepts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        course: components["schemas"]["BundleCourse"];
                        concepts: components["schemas"]["BundleConcept"][];
                        distractor_pool: components["schemas"]["BundleConcept"][];
                        orthography_variants: components["schemas"]["OrthographyVariant"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    internalSampleExpressions: {
        parameters: {
            query: {
                lang: components["schemas"]["Lang"];
                kind?: components["schemas"]["ConceptKind"];
                after_id?: components["schemas"]["Uuid"];
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Expressions */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: {
                            expression_id: components["schemas"]["Uuid"];
                            concept_id: components["schemas"]["Uuid"];
                            lang: components["schemas"]["Lang"];
                            text: string;
                            kind: components["schemas"]["ConceptKind"];
                        }[];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
}
