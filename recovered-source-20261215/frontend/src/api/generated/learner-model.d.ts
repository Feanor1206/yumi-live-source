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
    "/v1/me/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getMyStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/words": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Concepts the learner has met, with per-skill strength. Text is resolved by the client via content GET /v1/concepts?ids=. */
        get: operations["listMyWords"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/v1/select": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description kind=lesson: returns up to max_reviews due cards of the course (lowest retrievability first) + predictions for new_concept_ids.
         *     kind=review: due cards only (max_reviews, default 15).
         *     kind=practice: lowest-retrievability cards even if not due (max_reviews).
         *     One row per concept (the weakest skill of that concept).
         */
        post: operations["internalSelect"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/v1/predict": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["internalPredict"];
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
        ReviewItem: {
            concept_id: components["schemas"]["Uuid"];
            skill: components["schemas"]["Skill"];
            due: components["schemas"]["Timestamp"];
            retrievability: number;
            p_correct: number;
        };
        Prediction: {
            concept_id: components["schemas"]["Uuid"];
            skill: components["schemas"]["Skill"];
            p_correct: number;
            /**
             * @description Which estimator produced p_correct
             * @enum {string}
             */
            model: "prior" | "fsrs_r" | "learned";
        };
        WordStrength: {
            concept_id: components["schemas"]["Uuid"];
            last_review: components["schemas"]["Timestamp"];
            skills: {
                skill: components["schemas"]["Skill"];
                retrievability: number;
                stability_days: number;
                due: components["schemas"]["Timestamp"];
                reps: number;
                lapses: number;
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
        /** @enum {string} */
        Skill: "recognize" | "produce" | "listen";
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
    getMyStats: {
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
            /** @description Memory stats */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @description Concepts with at least one card due now */
                        due_now: number;
                        /** @description Due before end of local day */
                        due_today: number;
                        /** @description Concepts with at least one reviewed card */
                        learned: number;
                        /** @description Concepts whose produce card has stability >= 21 days */
                        mature: number;
                        reviews_7d: number;
                        /** @description Share of reviews with grade >= 2 over last 7 days; null if fewer than 20 reviews */
                        retention_7d: number | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    listMyWords: {
        parameters: {
            query: {
                course_id: components["schemas"]["Uuid"];
                sort?: "weakest" | "recent";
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
                        items: components["schemas"]["WordStrength"][];
                        next_cursor: string | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    internalSelect: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    user_id: components["schemas"]["Uuid"];
                    course_id: components["schemas"]["Uuid"];
                    /** @enum {string} */
                    kind: "lesson" | "review" | "practice";
                    new_concept_ids?: components["schemas"]["Uuid"][];
                    /** @default 5 */
                    max_reviews?: number;
                    /** @default true */
                    include_predictions?: boolean;
                    now?: components["schemas"]["Timestamp"];
                };
            };
        };
        responses: {
            /** @description Selection */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        reviews: components["schemas"]["ReviewItem"][];
                        /** @description For new_concept_ids x every skill (empty if include_predictions=false) */
                        predictions: components["schemas"]["Prediction"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    internalPredict: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    user_id: components["schemas"]["Uuid"];
                    items: {
                        concept_id: components["schemas"]["Uuid"];
                        skill: components["schemas"]["Skill"];
                    }[];
                    now?: components["schemas"]["Timestamp"];
                };
            };
        };
        responses: {
            /** @description Predictions in request order */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["Prediction"][];
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            422: components["responses"]["ValidationFailed"];
        };
    };
}
