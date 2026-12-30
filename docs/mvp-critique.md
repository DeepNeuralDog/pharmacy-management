# Codebase Critique: Pathway from POC to MVP

This document outlines the architectural and code-level issues identified in the current POC codebase and provides recommendations for addressing them before scaling to a Minimum Viable Product (MVP).

## 1. Queue Reliability & Error Handling
**Location:** `workers/prescription-processor.ts`

- **Aggressive Retries:** Currently, `RETRY_DELAY_SECONDS` is set to 5 seconds and `MAX_RETRIES` is 1 (resulting in a maximum of 2 delivery attempts). LLM providers (OpenAI, Anthropic) frequently throw transient errors like `429 Too Many Requests` or `529 Overloaded`. Two attempts spaced 5 seconds apart are insufficient.
  * **MVP Fix:** Implement exponential backoff for retries and increase `MAX_RETRIES` to at least 3-5 to gracefully handle API rate limits.
- **Race Condition in Job Claiming:** If `claimProcessingJob` returns false (e.g., if a job is concurrently claimed by another worker), the system invokes `retryOrFail` with the reason "Another extraction attempt is still active." This consumes a retry attempt and can lead to immediate failure of perfectly valid jobs if queues distribute work concurrently.
- **Stuck Jobs Go Straight to DLQ:** The `scheduled` cron job pulls jobs that have been processing for >15 minutes and immediately sends them to the Dead Letter Queue (DLQ), which then marks them as permanently failed. In an MVP, a worker crash should result in a retry, not an immediate permanent failure.

## 2. Database & Asset Storage Constraints
**Location:** `workers/processor-db.ts`

- **Database Blobs vs Object Storage:** The system stores the raw file data (images/PDFs) directly in PostgreSQL (`original_data` column) and reads it back as Base64. Storing binary assets in PostgreSQL is an anti-pattern that bloats database size and severely degrades performance.
  * **MVP Fix:** Migrate file storage to Cloudflare R2 or AWS S3. The database should only store a lightweight URL/reference to the object, and the worker should fetch the file from R2/S3 prior to processing.
- **Fragile CTE Updates:** The `claimProcessingJob` and `markProcessingCompleted` functions use Common Table Expressions (CTEs) to update both `prescription_versions` and `prescription_uploads` in tandem. If the `current_version` on the upload record falls out of sync, the upload record's status will silently fail to update, leaving the UI perpetually "processing".

## 3. AI Provider Integration & Output Parsing
**Location:** `src/lib/server/ai.ts`

- **Prompt Duplication:** `SYSTEM_PROMPT` and `ANTHROPIC_SYSTEM_PROMPT` are ~95% identical, diverging only on how to handle `null` vs `""`. This introduces a maintenance burden where updates to clinical rules might be missed in one prompt.
  * **MVP Fix:** Refactor to use a single prompt template and dynamically inject the rule regarding null/empty strings based on the active provider.
- **Naive JSON Parsing:** The code uses `JSON.parse(text)` directly. While OpenAI's Structured Outputs usually guarantee JSON, Anthropic and OpenRouter models can occasionally wrap valid JSON inside Markdown blocks (e.g., \`\`\`json ... \`\`\`).
  * **MVP Fix:** Add a sanitization step to strip Markdown code blocks or leading/trailing whitespace before parsing the JSON to prevent catastrophic processing failures.

## 4. Dispatch and Synchronous Fallback
**Location:** `src/lib/server/dispatch.ts`

- **Synchronous Bottleneck:** When the Cloudflare Queue binding is unavailable, `dispatchProcessing` falls back to synchronous processing. LLM extractions can easily take 10-30+ seconds. On edge/serverless environments (like Cloudflare Pages), HTTP requests often timeout after 10-30 seconds, which will sever the connection before processing is complete.
  * **MVP Fix:** Even in a single-node or local environment, processing should be asynchronous. Consider using a local background task runner or immediate pseudo-queue for local dev to mirror production behavior and avoid HTTP timeouts.
