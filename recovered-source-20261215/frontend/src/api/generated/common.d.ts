export type paths = Record<string, never>;
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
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
        /**
         * @description bi = Bislama, vi = Vietnamese
         * @enum {string}
         */
        Lang: "bi" | "vi";
        /** @enum {string} */
        UiLang: "vi" | "en";
        /** @enum {string} */
        Role: "learner" | "native_speaker" | "reviewer" | "admin";
        /** @enum {string} */
        Skill: "recognize" | "produce" | "listen";
        /** @enum {string} */
        ExerciseType: "multiple_choice" | "match_pairs" | "word_bank" | "translate_typing" | "listen_type" | "speak";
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
        Health: {
            /** @enum {string} */
            status: "ok" | "degraded" | "down";
            checks?: {
                [key: string]: "ok" | "down";
            };
        };
    };
    responses: {
        /** @description Missing or invalid token (code UNAUTHENTICATED) */
        Unauthorized: {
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
        /** @description Resource not found (code NOT_FOUND) */
        NotFound: {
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
        /** @description Too many requests (code RATE_LIMITED) */
        RateLimited: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description A required dependency is down (code DEPENDENCY_UNAVAILABLE or service-specific) */
        DependencyUnavailable: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description ETag matched */
        NotModified: {
            headers: {
                [name: string]: unknown;
            };
            content?: never;
        };
        /** @description Health status */
        Healthy: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Health"];
            };
        };
    };
    parameters: {
        Limit: number;
        Cursor: string;
        IfNoneMatch: string;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
