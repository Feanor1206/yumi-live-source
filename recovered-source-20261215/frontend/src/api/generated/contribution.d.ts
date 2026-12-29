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
    "/v1/consent/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getCurrentConsent"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/consent": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getMyConsent"];
        put?: never;
        post: operations["giveConsent"];
        /** @description Withdraws consent. Pending contributions are discarded; future exports exclude this contributor. Already exported releases are not recalled. */
        delete: operations["withdrawConsent"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/contributor-profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["updateContributorProfile"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/tasks/next": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description translate: prompt in source lang, translation INTO the contributor's L1 only.
         *     record: prompt to read aloud (lang chosen by caller, default contributor L1 if bi/vi).
         *     validate: a pending contribution from someone else that the caller has not voted on.
         *     Prompts are distributed by least served_count first.
         */
        get: operations["getNextTask"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/contributions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["submitContribution"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/contributions/{contribution_id}/votes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["voteContribution"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/contributions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["listMyContributions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Cached 60 s. */
        get: operations["getPublicStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/review/queue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Requires reviewer, native_speaker or admin. Pending contributions oldest first. */
        get: operations["getReviewQueue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/review/{contribution_id}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Requires reviewer or admin. Overrides voting. Emits evt.contribution.reviewed. */
        post: operations["decideContribution"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/prompts/import": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Requires admin. Dedupe by (lang, normalized text). */
        post: operations["importPrompts"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/exports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Requires admin. Async job producing manifest.jsonl (+ audio files) in bucket exports. */
        post: operations["createExport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/exports/{export_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getExport"];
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
        ContributionType: "translate" | "record" | "validate";
        /** @enum {string} */
        ContributionStatus: "pending" | "accepted" | "rejected" | "discarded";
        ConsentDocument: {
            /** @example 2026-12-v1 */
            version: string;
            text_markdown: {
                vi: string;
                en: string;
            };
            licenses: {
                /** @example CC-BY-4.0 */
                text: string;
                /** @example CC-BY-4.0 */
                audio: string;
            };
        };
        ContributorProfile: {
            /**
             * @description First language. Determines translate direction.
             * @enum {string}
             */
            l1_language?: "bi" | "vi" | "other";
            /** @description If other - e.g. a Vanuatu vernacular, French, English */
            l1_other?: string;
            home_island?: string;
            /** @enum {string} */
            age_range?: "18-24" | "25-34" | "35-44" | "45-54" | "55-64" | "65+";
            /** @enum {string} */
            gender?: "female" | "male" | "other" | "prefer_not_to_say";
        };
        MyConsent: {
            accepted_version: string | null;
            /** Format: date-time */
            accepted_at: string | null;
            current_version: string;
            profile: components["schemas"]["ContributorProfile"];
        };
        PromptView: {
            prompt_id: components["schemas"]["Uuid"];
            text: string;
            lang: components["schemas"]["Lang"];
            domain?: string | null;
        };
        /** @description translate: prompt + target_lang. record: prompt (read it aloud). validate: contribution (with its prompt) to judge. */
        Task: {
            type: components["schemas"]["ContributionType"];
            prompt?: components["schemas"]["PromptView"];
            target_lang?: components["schemas"]["Lang"];
            contribution?: components["schemas"]["Contribution"];
        };
        Contribution: {
            id: components["schemas"]["Uuid"];
            /** @enum {string} */
            type: "translate" | "record";
            status: components["schemas"]["ContributionStatus"];
            prompt: components["schemas"]["PromptView"];
            lang: components["schemas"]["Lang"];
            text?: string | null;
            /** @description Presigned GET (15 min) for record contributions */
            audio_url?: string | null;
            duration_ms?: number | null;
            score?: number;
            created_at: components["schemas"]["Timestamp"];
            /** Format: date-time */
            decided_at?: string | null;
        };
        ExportJob: {
            id: components["schemas"]["Uuid"];
            /** @enum {string} */
            status: "queued" | "running" | "done" | "failed";
            created_at: components["schemas"]["Timestamp"];
            /** Format: date-time */
            finished_at?: string | null;
            /** @description Presigned GET of the zip (24 h) */
            download_url?: string | null;
            stats?: {
                pairs?: number;
                recordings?: number;
                audio_minutes?: number;
                contributors?: number;
            };
            error?: string | null;
        };
        Health: {
            /** @enum {string} */
            status: "ok" | "degraded" | "down";
            checks?: {
                [key: string]: "ok" | "down";
            };
        };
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
         * @description bi = Bislama, vi = Vietnamese
         * @enum {string}
         */
        Lang: "bi" | "vi";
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
    };
    parameters: {
        ContributionId: components["schemas"]["Uuid"];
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
    getCurrentConsent: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Current consent text */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsentDocument"];
                };
            };
        };
    };
    getMyConsent: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description My consent state */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyConsent"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    giveConsent: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    version: string;
                    /** @constant */
                    accept: true;
                    profile: components["schemas"]["ContributorProfile"];
                };
            };
        };
        responses: {
            /** @description Stored */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyConsent"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description code CONSENT_VERSION_OUTDATED */
            409: {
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
    withdrawConsent: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Withdrawn */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    updateContributorProfile: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ContributorProfile"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ContributorProfile"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description code CONSENT_REQUIRED */
            403: {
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
    getNextTask: {
        parameters: {
            query: {
                type: components["schemas"]["ContributionType"];
                /** @description For record - language to read. For validate - language of the contribution. Ignored for translate. */
                lang?: components["schemas"]["Lang"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A task */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Task"];
                };
            };
            /** @description No task available */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            /** @description code CONSENT_REQUIRED or L1_REQUIRED (translate needs profile.l1_language in bi|vi) */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    submitContribution: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    type: "translate" | "record";
                    prompt_id: components["schemas"]["Uuid"];
                    lang: components["schemas"]["Lang"];
                    /** @description Required for translate */
                    text?: string;
                    /** @description Required for record (recordings bucket) */
                    audio_key?: string;
                };
            };
        };
        responses: {
            /** @description Stored as pending. Emits evt.contribution.submitted. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Contribution"];
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description code CONSENT_REQUIRED or WRONG_TARGET_LANG */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            404: components["responses"]["NotFound"];
            /** @description code VALIDATION_FAILED or QUALITY_CHECK_FAILED (detail tells which rule) */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description code DAILY_LIMIT (200 per user per day) */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    voteContribution: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                contribution_id: components["parameters"]["ContributionId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    vote: "up" | "down";
                    /** @enum {string} */
                    reason?: "wrong_meaning" | "spelling" | "unnatural" | "audio_quality" | "wrong_text" | "other";
                };
            };
        };
        responses: {
            /** @description Vote stored; status may have changed (emits evt.contribution.reviewed when it did) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        contribution_id: components["schemas"]["Uuid"];
                        status: components["schemas"]["ContributionStatus"];
                        score: number;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            /** @description code OWN_CONTRIBUTION or CONSENT_REQUIRED */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            404: components["responses"]["NotFound"];
            /** @description code ALREADY_VOTED or NOT_PENDING */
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
    listMyContributions: {
        parameters: {
            query?: {
                status?: components["schemas"]["ContributionStatus"];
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
                        items: components["schemas"]["Contribution"][];
                        next_cursor: string | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    getPublicStats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Corpus counters */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        translations_accepted: {
                            bi: number;
                            vi: number;
                        };
                        recorded_minutes_accepted: {
                            bi: number;
                            vi: number;
                        };
                        contributors: number;
                    };
                };
            };
        };
    };
    getReviewQueue: {
        parameters: {
            query?: {
                type?: "translate" | "record";
                lang?: components["schemas"]["Lang"];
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
                        items: components["schemas"]["Contribution"][];
                        next_cursor: string | null;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    decideContribution: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                contribution_id: components["parameters"]["ContributionId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    decision: "accept" | "reject";
                    /** @description Optional fix for translate (stored separately; original kept) */
                    corrected_text?: string;
                    note?: string;
                };
            };
        };
        responses: {
            /** @description Decided */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Contribution"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            /** @description code NOT_PENDING */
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
    importPrompts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    prompts: {
                        text: string;
                        lang: components["schemas"]["Lang"];
                        /** @description e.g. daily, news, health, parliament */
                        domain?: string;
                        source_ref?: string;
                        expression_id?: components["schemas"]["Uuid"];
                    }[];
                };
            };
        };
        responses: {
            /** @description Counts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        inserted: number;
                        duplicates: number;
                    };
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["ValidationFailed"];
        };
    };
    createExport: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    since?: components["schemas"]["Timestamp"];
                    /** @default true */
                    include_audio?: boolean;
                    /**
                     * @default accepted
                     * @enum {string}
                     */
                    status?: "accepted";
                };
            };
        };
        responses: {
            /** @description Job queued */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExportJob"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    getExport: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                export_id: components["schemas"]["Uuid"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Job */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExportJob"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
}
