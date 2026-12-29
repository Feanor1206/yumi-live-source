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
    "/v1/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Creates a session. lesson_id is required when kind=lesson.
         *     Returns all exercises at once; client prefetches audio. Answers are kept server-side.
         */
        post: operations["startSession"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sessions/{session_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Resume an active session (owner only). Includes results of already answered exercises. */
        get: operations["getSession"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sessions/{session_id}/answers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Grades one answer. Idempotent per exercise_id: re-submitting returns the stored result (200) without re-grading.
         *     A wrong answer appends a requeued exercise (once per original exercise).
         */
        post: operations["submitAnswer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sessions/{session_id}/complete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Finalizes the session (needs >= 80% of original exercises answered). Idempotent: completing twice returns the same summary.
         *     Emits evt.session.completed. xp_preview uses the formula in docs/domain.md §6.
         */
        post: operations["completeSession"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Completed sessions, newest first. */
        get: operations["listMySessions"];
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
        SessionKind: "lesson" | "review" | "practice";
        StartSessionRequest: {
            course_id: components["schemas"]["Uuid"];
            kind: components["schemas"]["SessionKind"];
            lesson_id?: components["schemas"]["Uuid"];
            /** @description IANA zone of the device */
            client_tz: string;
            /**
             * @description false = user cannot listen now; no listen_type
             * @default true
             */
            allow_listen?: boolean;
            /**
             * @description false = no speak exercises
             * @default true
             */
            allow_speak?: boolean;
        };
        PromptBlock: {
            text?: string;
            audio_url?: string;
            image_url?: string;
        };
        Choice: {
            choice_id: string;
            text: string;
            audio_url?: string;
            image_url?: string;
        };
        PairItem: {
            item_id: string;
            text: string;
            audio_url?: string;
        };
        Tile: {
            tile_id: string;
            text: string;
        };
        Hint: {
            /** @description Token of the prompt text */
            token: string;
            /** @description Short meaning in the answer language */
            gloss: string;
        };
        /**
         * @description Fields present per type:
         *     - multiple_choice: prompt, choices
         *     - match_pairs: left_items (target lang), right_items (learner lang)
         *     - word_bank: prompt, tiles
         *     - translate_typing: prompt, hints?
         *     - listen_type: prompt.audio_url (prompt.text absent)
         *     - speak: prompt.text + prompt.audio_url
         *     Never contains the answer.
         */
        Exercise: {
            exercise_id: string;
            type: components["schemas"]["ExerciseType"];
            skill: components["schemas"]["Skill"];
            concept_ids: components["schemas"]["Uuid"][];
            prompt_lang: components["schemas"]["Lang"];
            answer_lang: components["schemas"]["Lang"];
            /** @description UI instruction key, e.g. SELECT_MEANING, TRANSLATE_THIS, TYPE_WHAT_YOU_HEAR, SAY_THIS, MATCH_PAIRS, BUILD_SENTENCE */
            instruction_code?: string;
            prompt?: components["schemas"]["PromptBlock"];
            choices?: components["schemas"]["Choice"][];
            left_items?: components["schemas"]["PairItem"][];
            right_items?: components["schemas"]["PairItem"][];
            tiles?: components["schemas"]["Tile"][];
            hints?: components["schemas"]["Hint"][];
            /** @description true if this is a retry of an earlier wrong exercise */
            requeued: boolean;
        };
        Session: {
            session_id: components["schemas"]["Uuid"];
            kind: components["schemas"]["SessionKind"];
            course_id: components["schemas"]["Uuid"];
            /** Format: uuid */
            lesson_id?: string | null;
            /** @enum {string} */
            status: "active" | "completed";
            created_at: components["schemas"]["Timestamp"];
            expires_at: components["schemas"]["Timestamp"];
            exercises: components["schemas"]["Exercise"][];
            /** @description Results of exercises already answered (for resume) */
            results: components["schemas"]["AnswerResult"][];
        };
        PairAnswer: {
            left_id: string;
            right_id: string;
        };
        SubmitAnswerRequest: {
            exercise_id: string;
            /** @description Exactly one field matching the exercise type: text (translate_typing, listen_type), choice_id, tile_ids (ordered), pairs, audio_key (speak) */
            response: {
                text?: string;
                choice_id?: string;
                tile_ids?: string[];
                pairs?: components["schemas"]["PairAnswer"][];
                audio_key?: string;
            };
            response_ms: number;
            /** @default 0 */
            hints_used?: number;
        };
        DiffSegment: {
            /** @enum {string} */
            op: "equal" | "insert" | "delete";
            text: string;
        };
        AnswerResult: {
            exercise_id: string;
            verdict: components["schemas"]["Verdict"];
            /** @description FSRS rating; null when skipped */
            grade: number | null;
            feedback?: {
                /** @enum {string} */
                code?: "WRONG_ANSWER" | "WRONG_DIACRITICS" | "TYPO" | "PRONUNCIATION_CLOSE" | "PRONUNCIATION_FAR" | "SPEECH_UNAVAILABLE";
                message_vi?: string;
                message_en?: string;
            };
            /** @description Best matching accepted answer (primary preferred) */
            correct_answer?: {
                text?: string;
                choice_id?: string;
                pairs?: components["schemas"]["PairAnswer"][];
            };
            /** @description For almost/incorrect typing answers - user answer vs correct_answer.text */
            diff?: components["schemas"]["DiffSegment"][];
            pronunciation?: {
                score?: number;
                transcript?: string;
            };
            requeued_exercise?: components["schemas"]["Exercise"] | null;
            progress: {
                answered: number;
                /** @description Includes requeued exercises */
                total: number;
            };
        };
        SessionSummary: {
            session_id: components["schemas"]["Uuid"];
            kind: components["schemas"]["SessionKind"];
            course_id: components["schemas"]["Uuid"];
            /** Format: uuid */
            lesson_id?: string | null;
            correct: number;
            almost: number;
            incorrect: number;
            skipped: number;
            total_answered: number;
            /** @description (correct + almost) / (total_answered - skipped) */
            accuracy: number;
            /** @description No incorrect answer among original (non-requeued) exercises */
            perfect: boolean;
            duration_ms: number;
            xp_preview: number;
            completed_at: components["schemas"]["Timestamp"];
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
         * Format: date-time
         * @description RFC 3339, UTC
         */
        Timestamp: string;
        /** @enum {string} */
        ExerciseType: "multiple_choice" | "match_pairs" | "word_bank" | "translate_typing" | "listen_type" | "speak";
        /** @enum {string} */
        Skill: "recognize" | "produce" | "listen";
        /**
         * @description bi = Bislama, vi = Vietnamese
         * @enum {string}
         */
        Lang: "bi" | "vi";
        /** @enum {string} */
        Verdict: "correct" | "almost" | "incorrect" | "skipped";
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
        SessionId: components["schemas"]["Uuid"];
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
    startSession: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StartSessionRequest"];
            };
        };
        responses: {
            /** @description Session created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Session"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            /** @description code NOTHING_TO_REVIEW (kind=review and no due cards) */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            422: components["responses"]["ValidationFailed"];
            /** @description code CONTENT_UNAVAILABLE */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSession: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: components["parameters"]["SessionId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Session */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Session"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            /** @description code SESSION_EXPIRED */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    submitAnswer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: components["parameters"]["SessionId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SubmitAnswerRequest"];
            };
        };
        responses: {
            /** @description Result */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AnswerResult"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            /** @description code SESSION_COMPLETED */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description code SESSION_EXPIRED */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            422: components["responses"]["ValidationFailed"];
        };
    };
    completeSession: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: components["parameters"]["SessionId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Summary */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionSummary"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            /** @description code NOT_ENOUGH_ANSWERS */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description code SESSION_EXPIRED */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listMySessions: {
        parameters: {
            query?: {
                course_id?: components["schemas"]["Uuid"];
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
                        items: components["schemas"]["SessionSummary"][];
                        next_cursor: string | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
}
