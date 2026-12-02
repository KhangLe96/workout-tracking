---
stepsCompleted:
  - step-01-validate-prerequisites
  - step-02-design-epics
  - step-03-create-stories
  - step-04-final-validation
inputDocuments:
  - '_bmad-output/planning-artifacts/prd.md'
  - '_bmad-output/planning-artifacts/architecture.md'
  - '/Users/khangle/Downloads/Everfit_Test for Backend Engineer.pdf'
---

# workout-logging - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for workout-logging, decomposing the requirements from the PRD, UX Design if it exists, and Architecture requirements into implementable stories.

## Requirements Inventory

### Functional Requirements

**Workout Logging**

FR1: API consumer can log a workout entry for a user consisting of a date, an exercise name, and one or more sets, where each set has reps, weight, and weight unit.
FR2: API consumer can log multiple exercise entries for a user in a single request (bulk logging).
FR3: API consumer can specify, per entry, a workout date that overrides the request-level date.
FR4: System stores each set's original weight and unit exactly as submitted, alongside a weight normalized to kilograms.
FR5: System persists a bulk request atomically — either all entries in the request are stored or none are.
FR6: API consumer receives the stored entries in the response, including identifiers, original values, and normalized values.
FR7: System rejects logged exercise names that are not present in the exercise catalog with a field-level validation error, so every stored entry references a catalog exercise.
FR8: System associates a logged entry with exercise metadata by trimmed, case-insensitive name matching (inner whitespace is significant).
FR9: System correctly stores entries when the same user logs the same exercise concurrently, without losing or corrupting any submitted set.

**Workout History**

FR10: API consumer can retrieve a user's workout entries.
FR11: API consumer can filter workout history by exercise name using case-insensitive partial matching.
FR12: API consumer can filter workout history by an inclusive date range.
FR13: API consumer can filter workout history by muscle group, returning only entries whose exercise is mapped to that muscle group.
FR14: API consumer can combine exercise-name, date-range, and muscle-group filters in one request.
FR15: API consumer can request that all weights in the response be expressed in a specified supported unit; when none is specified, each set is returned in its original unit.
FR16: API consumer can page through workout history by page number, with a configurable page size up to a defined maximum, and sees the total number of matching entries.
FR17: System returns workout history in a stable, deterministic order (most recent first).
FR18: System returns an empty result (`200`, `data: []`, `total: 0`) — not an error — when no entries match the filters.

**Personal Records**

FR19: API consumer can retrieve a user's personal records for a given exercise.
FR20: System reports the heaviest single set (maximum weight) as a personal record.
FR21: System reports the highest-volume set (reps × weight) as a personal record.
FR22: System reports the best estimated one-rep max using the Epley formula (weight × (1 + reps / 30)) as a personal record.
FR23: System reports, for each personal record, the date it was achieved and the set that produced it (reps, weight, unit, entry reference).
FR24: System computes personal records across all units logged for the exercise, using normalized weights so mixed-unit history yields correct results.
FR25: System resolves ties between equal personal-record values deterministically by selecting the earliest achievement.
FR26: API consumer can restrict personal-record calculation to a date range.
FR27: API consumer can compare personal records between two date ranges (e.g., this month vs last month) and receive the records for each range plus the absolute and percentage difference.
FR28: API consumer can request personal records expressed in a specified supported unit.
FR29: System returns empty (null) personal-record values with an explanatory message — not an error — when the user has no entries for the exercise in a requested range.

**Units & Exercise Metadata**

FR30: System supports kilograms and pounds as weight units.
FR31: Operator can add a new weight unit by registering its code and conversion factor to kilograms, without changing request handling, business logic, or queries.
FR32: Operator can define and change the exercise → muscle-group mapping through configuration/data, without changing business logic.
FR33: System supports mapping one exercise to multiple muscle groups.

**Validation & Error Handling**

FR34: System rejects requests with unsupported weight units, identifying the offending field and listing supported units.
FR35: System rejects requests with missing or malformed fields — including null or invalid dates, negative weight, non-positive or non-integer reps, empty sets arrays, and empty entries arrays — identifying each offending field.
FR36: System rejects date ranges where the start is after the end.
FR37: System rejects bulk requests that exceed defined size limits (entries per request, sets per entry).
FR38: System rejects out-of-range pagination parameters (page number or page size).
FR39: System returns all errors in a single consistent structure containing a machine-readable code, a human-readable message, per-field details where applicable, and a request identifier.
FR40: System never exposes internal error details (e.g., stack traces, SQL) in error responses.

**Time & Dates**

FR41: API consumer can supply workout dates as a local calendar date with an optional IANA timezone, or as an ISO-8601 timestamp with offset.
FR42: System records each entry's calendar workout date as experienced by the user, so date filters and PR dates reflect the user's local day regardless of UTC offset.
FR43: System stores all timestamps in UTC.

**Operations & Developer Experience**

FR44: Operator can start the complete system (API and database, with schema applied) with a single command.
FR45: Operator can configure the service (database connection, port, log level, limits) through environment variables, with invalid configuration rejected at startup.
FR46: Operator can check service health, including database connectivity, via a health endpoint.
FR47: System emits structured logs for every request, including a request identifier, method, path, status, latency, and `userId` when present.
FR48: API consumer can access machine-readable API documentation describing all endpoints, schemas, and error codes.
FR49: Operator can seed the database with exercise metadata and with a large synthetic dataset (≥ 50,000 entries for a single user) for performance verification.

**Submission Deliverables**

FR50: Reviewer can read a README covering architecture overview (with diagram), setup, API documentation, database schema and design decisions, timezone strategy, and trade-offs at scale.
FR51: Reviewer can read an AI_WORKFLOW.md documenting AI tools used and their purposes, at least two corrected AI outputs, at least one rejected AI suggestion with rationale, and the prompting strategy.
FR52: Reviewer can run unit tests for conversion and personal-record calculations and integration tests for every endpoint with a single command.

### NonFunctional Requirements

**Performance** (reference env: `docker compose` on a laptop, ≥ 4 cores, ≥ 8 GB RAM, single API instance, ≥ 50,000 entries for one user plus background users)

NFR1: Workout history requests return with p95 latency < 300 ms for any combination of supported filters, page size ≤ 100, at any page depth.
NFR2: Personal-record requests (single range or two-range comparison) return with p95 latency < 300 ms.
NFR3: A bulk log request with 50 entries × 20 sets completes with p95 latency < 500 ms.
NFR4: History and PR query latency does not grow linearly with a user's total entry count; latency at page N is within 20% of latency at page 1.
NFR5: Personal records are computed by the database over indexed data; the service never loads a user's full history into application memory to compute results.
NFR6: Performance results are reproducible via a committed seed + benchmark script, and measured numbers are recorded in the README.

**Scalability (Data Volume)**

NFR7: The system supports ≥ 50,000 entries per user and ≥ 1,000,000 total entries without schema or query changes while meeting NFR1–NFR3.
NFR8: The API is stateless; multiple instances can run behind a load balancer without shared in-process state. Pagination holds no server-side state, so any instance can serve any page.

**Reliability & Data Integrity**

NFR9: Bulk writes are transactional — a failure at any point leaves no partial data.
NFR10: Under concurrent requests for the same user and exercise (verified with ≥ 10 parallel requests in an integration test), every submitted set is stored exactly once and personal-record results remain consistent with stored data.
NFR11: Unit conversion is accurate to ≤ 0.001 kg using exact conversion constants (1 lb = 0.45359237 kg); stored normalized values use fixed-precision numeric types, with rounding applied only at the response boundary (2 decimal places).
NFR12: Original submitted weight and unit are preserved verbatim; converting a stored value back to its original unit reproduces the submitted value at 2-decimal precision.
NFR13: Database schema is managed by versioned migrations applied automatically on startup in the Docker setup.
NFR14: The service shuts down gracefully, completing in-flight requests and closing database connections on SIGTERM.

**Security (Baseline)**

NFR15: All database access uses parameterized queries; user-supplied filter text (e.g., partial exercise name) cannot alter query structure, including LIKE wildcard injection.
NFR16: Request bodies exceeding a configured size limit (default 1 MB) are rejected before processing.
NFR17: Error responses never include stack traces, SQL, or internal identifiers beyond the request ID.
NFR18: No secrets are committed to the repository; configuration secrets come from environment variables, with a documented `.env.example`.
NFR29: Requests are rate-limited per client with env-configurable limits (`429 RATE_LIMITED`, `/health` exempt), and browser origins are restricted to an env-configurable whitelist (`403 CORS_ORIGIN_NOT_ALLOWED`); both rejections use the standard error envelope and are covered by integration tests.

**Maintainability & Extensibility**

NFR19: Adding a new weight unit requires changing only the unit registry and its tests — zero changes in controllers, services, repositories, or queries (demonstrable by diff).
NFR20: Changing exercise → muscle-group mappings requires only data/configuration changes and no code deployment of business logic.
NFR21: Business logic (normalization, PR calculation, comparison) is isolated from HTTP and persistence layers and depends on injected abstractions.
NFR22: Code passes lint and type-check (TypeScript strict mode) with zero errors.

**Observability**

NFR23: Every log line is structured JSON with timestamp, level, and request ID; every request logs method, route, status, and duration.
NFR24: Every response carries the request ID in a response header; incoming request IDs are propagated when supplied.
NFR25: Log level is configurable via environment variable; request bodies are not logged at default level.

**Testability**

NFR26: Unit tests cover all conversion and personal-record calculation logic, including boundary cases (reps = 1, weight = 0, mixed units, ties, empty ranges).
NFR27: Integration tests exercise every endpoint against a real PostgreSQL instance, covering happy paths and every error code in the error table.
NFR28: The full test suite runs with a single command and is deterministic (no reliance on wall-clock time or test ordering).

### Additional Requirements

**Starter template (Epic 1, Story 1)**

- Set up from `KhangLe96/be-test` (author decision 2026-11-30, replacing the Nest 12 CLI scaffold): NestJS 10 with be-test's exact pins, CommonJS, `"strict": true` added.
- In the same story, port from `KhangLe96/be-test` `.eslintrc.js`, the `~*` → `src/*` alias (tsconfig + Jest `moduleNameMapper`), split `jest.json` (`*.spec.ts`) / `jest-e2e.json` (`*.e2e-spec.ts`) with `test:unit` / `test:e2e`, `.prettierrc` (4 spaces, 120 cols, single quotes, no trailing commas), global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`, `TestHelper`, helmet and compression. Port its winston `logger.config.ts` with a JSON console instead of file transports. Do not port Winston file transports, `dotenv` config, the hardcoded port, the `/api` docs path or the url-examination module.
- Pinned stack: Node 26 (`node:26-alpine`), Nest 10.0.0, TypeScript 5.1.3 strict, TypeORM 0.3.20 + `@nestjs/typeorm` 10.0.2 + `pg` 8.11.3, PostgreSQL 18, `@nestjs/swagger` 7.3.0, `@nestjs/throttler` 5.1.2, class-validator 0.14.1 / class-transformer 0.5.1, Jest 29.7.0 / ts-jest 29.1.2 / Supertest 6.3.4, `nest-winston` 1.9.4 + `winston` 3.11.0, `@nestjs/config` 3.2.0, `@nestjs/terminus` 10.2.3, helmet 7.1.0, ESLint 8.56.0, `@testcontainers/postgresql` 12.2.2.

**Cross-cutting platform (before any endpoint)**

- Environment config via `@nestjs/config` with a class-validator `EnvironmentVariables` class; invalid config fails startup. Vars: `PORT`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `WORKOUT_DB_SCHEMA`, `LOG_LEVEL`, `BODY_LIMIT`, `THROTTLE_TTL`, `THROTTLE_LIMIT`, `WHITELIST_DOMAINS`. Access via `ConfigService<EnvironmentVariables, true>`; `process.env` only in config validation, data-source options and migration `schema` constants.
- Structured logging with `nest-winston` (be-test's logger config, JSON console): a first-position middleware takes the request ID from incoming `x-request-id` or `randomUUID()`, echoes it in the response header and logs one line per request with `userId` (from `req.params`, fallback URL regex); bodies and headers not logged; human-readable format in development only; no `console.*`.
- Error contract: `ErrorCodeEnum` (`VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `CORS_ORIGIN_NOT_ALLOWED`, `INTERNAL_ERROR`), `DomainException`, one global `AllExceptionsFilter` producing `{ error: { code, message, details[], requestId } }`. Non-domain mapping: 400 (incl. malformed JSON) → `VALIDATION_ERROR`, CORS 403 → `CORS_ORIGIN_NOT_ALLOWED`, 404 → `NOT_FOUND`, 413 → `PAYLOAD_TOO_LARGE`, 429 → `RATE_LIMITED`, other → `500 INTERNAL_ERROR`; 5xx logged once with stack.
- Validation `exceptionFactory` flattens nested errors into field paths (`entries[1].sets[0].unit`), each detail `{ field, issue, code }`; top-level `UNSUPPORTED_UNIT` only when every detail is an unsupported unit; `ArrayMaxSize` breaches → `413 PAYLOAD_TOO_LARGE`.
- Throttler (ported from be-test): `ThrottlerModule` + global `ThrottlerGuard`, `THROTTLE_TTL` (ms) / `THROTTLE_LIMIT`; `/health` uses `@SkipThrottle()`; in-memory storage (per-instance, documented); e2e harness raises the limit except in its dedicated 429 test.
- CORS whitelist (ported from be-test): `WHITELIST_DOMAINS` (comma-separated, `*` wildcard) → regex list via `convertToRegexWhiteList`; requests without `Origin` allowed; rejected → `403 CORS_ORIGIN_NOT_ALLOWED`.
- Body limit `BODY_LIMIT` (default `1mb`) → `413 PAYLOAD_TOO_LARGE`.
- URI versioning: `setGlobalPrefix('api/v1', { exclude: ['health'] })`; Swagger at `/api/docs` with a shared error-envelope schema.
- `GET /health` (unversioned) via `@nestjs/terminus` `TypeOrmHealthIndicator`.
- Graceful shutdown: `app.enableShutdownHooks()` + Docker `stop_grace_period`.
- Edge pipeline order: request-ID + request-log middleware → helmet/compression → body limit → CORS → ThrottlerGuard → ValidationPipe → controller → AllExceptionsFilter.

**Infrastructure & tooling**

- Multi-stage `Dockerfile` (`node:26-alpine`, production deps only, non-root user); `docker-compose.yml` with `db` (`postgres:18-alpine`, `pg_isready` healthcheck, named volume) and `api` (`depends_on: service_healthy`, command `sh -c 'node dist/scripts/seed-exercises.js && exec node dist/main.js'`).
- TypeORM shared DataSource options: dedicated schema `WORKOUT_DB_SCHEMA` (default `workout`), entities by glob `**/*.entity.{ts,js}`, migrations by glob `**/migrations/*.{ts,js}`, `migrationsRun: true`; separate CLI `data-source.ts`.
- Migrations generated (never hand-written) into the owning module's `migrations/` folder, one module per migration, with CLAUDE.md post-generation edits (remove `name`, schema constant, formatted SQL); kebab-case file names (`<ts>-create-exercise-and-muscle-group-tables.ts`).
- Testcontainers e2e harness: Jest global setup starts `postgres:18-alpine`; app init applies migrations (asserted); tables truncated between suites (suites that need exercise metadata insert their own fixture rows); fallback to explicit entity list if glob loading fails under ts-jest.
- `npm test` runs unit + e2e; GitHub Actions CI on push/PR: `npm ci` → lint → typecheck → unit → e2e.
- `.env.example` with placeholders; no committed secrets.

**Data model & domain rules**

- Tables (singular snake_case, quoted camelCase columns, explicit constraint/index names): `workout_entry` 1—N `workout_set`; `exercise` N—M `muscle_group (id, code UQ)` via `exercise_muscle_group (exerciseId, muscleGroupId)`.
- UUID v7 PKs via PG 18 `uuidv7()`; `userId` is a `uuid` column validated with `IsUUID()`.
- Weight: `weight numeric(10,3)` + `unit varchar` as submitted, `weightKg numeric(12,6)`; `unit` is varchar, not a PG enum. Shared `NumericColumnTransformer` for all numeric columns.
- Dates: `workoutDate date` (user's local day, kept as `YYYY-MM-DD` string, never `new Date()`); `performedAt timestamptz` when a timestamp is supplied; `timezone varchar` nullable; `createdAt timestamptz`. Date rule: `YYYY-MM-DD` stored as-is; timestamp+offset → local date in `timezone` if given, else in the supplied offset; native `Intl` for IANA validation/conversion, no date library.
- Exercise identity: `workout_entry.exerciseName` stores the normalized name (trim, lowercase; inner whitespace kept) via the single `normalizeExerciseName()` helper, shared by logging, PR lookup, history filter and seed. It is an FK to `exercise.normalizedName` (`FK_workout_entry_exerciseName`); unknown exercises are rejected with `400`, and a catalog exercise with workouts cannot be deleted.
- Indexes: `workout_entry (userId, workoutDate DESC, id DESC)`; `workout_entry (userId, exerciseName, workoutDate)`; `workout_set (entryId)`; unique `exercise (normalizedName)`; unique `muscle_group (code)`.
- Concurrency: insert-only writes, one transaction per bulk request (service-owned via `dataSource.transaction` + `manager.withRepository`), no locks; verified by a ≥ 10-parallel-request e2e test.
- Unit registry: `UNIT_REGISTRY { kg: 1, lb: 0.45359237 }` is the sole definition; `UnitConversionService` (toKg, fromKg, isSupported, supportedCodes) and `@IsSupportedUnit()` drive validation, conversion, Swagger enums and error messages. No `'kg' | 'lb'` literals elsewhere.
- Exercise catalog owned by the database: `seed:exercises` (`src/scripts/seed-exercises.ts`) inserts it from `src/scripts/data/muscle-groups.json` and `src/scripts/data/exercises.json` only into an empty catalog (otherwise it logs `seed skipped`), so a future admin API/UI can manage it. All seeding code and data live in `src/scripts/`; the JSON is imported directly.
- History: filters `exercise` (normalized then LIKE-escaped, `ILIKE '%…%'`), `from`/`to` inclusive, `muscleGroup` (lowercased/trimmed; unknown → empty result), `unit`, `page` (1-based, default 1, max 100,000), `limit` (default 20, max 100). OFFSET pagination ordered by `(workoutDate DESC, id DESC)` with `OFFSET (page − 1) × limit`, plus a `COUNT` query for `total`; `totalPages = ceil(total / limit)`, `hasMore = page < totalPages`. Pages can shift if entries are written while a client pages (documented trade-off).
- PRs: one SQL query per range in `WorkoutSetRepository.findPersonalRecordRows`, top row per metric ordered by metric DESC, `workoutDate` ASC, `id` ASC; Epley = `weightKg * (1 + reps / 30.0)`. Comparison shape `{ range: { from, to }, records, delta }`; `delta[metric] = { absolute, percentage }` in response unit, 2 dp; `percentage` null when compare value is null or 0; `absolute` null when either side null; `comparison` absent without compare params; `compareFrom`/`compareTo` must come together (`VALIDATION_ERROR`); `from > to` → `INVALID_DATE_RANGE` via class-level validators.
- Response shapes: `POST` → `201 { data: Entry[] }`; history → `{ data, pagination: { page, limit, total, totalPages, hasMore } }` (no `meta`); PRs → `{ data: { current, comparison? }, meta: { unit, message? } }`. Nullable fields always present as `null`; dates `YYYY-MM-DD`; instants ISO-8601 UTC; weights rounded to 2 dp only in response mappers.
- Layering: controllers (routing, Swagger, DTO binding, mapper) → services (business rules, kg only, transactions; no SQL/QueryBuilder/`process.env`) → repositories (extend `Repository<Entity>` with the native constructor, registered via `provideRepository(...)`, own entity only, QueryBuilder only here, never inject other repositories). `WorkoutModule` exports only `WorkoutSetRepository`; module graph acyclic.
- Module build order: platform → Docker/DB/test harness/CI → units → exercise metadata → workout logging → history → personal records → perf seed + benchmark + concurrency test + README/AI_WORKFLOW.md.

**Scripts & deliverables**

- `seed:perf` (≥ 50k entries for one user + background users) and `benchmark` (dependency-free, `fetch`, p50/p95 via `performance.now()`, prints a Markdown table) in `src/scripts/`.
- README: Mermaid architecture diagram, setup, API docs + error table, schema & indexing rationale, timezone strategy, trade-offs at scale (auth, Redis throttler, `pg_trgm`, PR caching, idempotency, migration job, keyset pagination if deep pages degrade), benchmark table, new-unit demonstration.
- AI_WORKFLOW.md per the brief; iterative, meaningful commits.

### UX Design Requirements

Not applicable — headless REST API, no UX design document.

### FR Coverage Map

FR1: Epic 2 - Log a workout entry (date, exercise, sets)
FR2: Epic 2 - Bulk logging of multiple exercises
FR3: Epic 2 - Per-entry date override
FR4: Epic 2 - Store original weight/unit + normalized kg
FR5: Epic 2 - Atomic bulk persistence
FR6: Epic 2 - Return stored entries with ids, original + normalized values
FR7: Epic 2 - Reject exercises unknown to the catalog
FR8: Epic 2 - Trimmed, case-insensitive metadata matching
FR9: Epic 2 - Concurrency-safe writes for same user + exercise
FR10: Epic 3 - Retrieve a user's workout entries
FR11: Epic 3 - Partial, case-insensitive exercise-name filter
FR12: Epic 3 - Inclusive date-range filter
FR13: Epic 3 - Muscle-group filter
FR14: Epic 3 - Combinable filters
FR15: Epic 3 - Response unit conversion (default: original unit)
FR16: Epic 3 - Page-number pagination with bounded page size and total
FR17: Epic 3 - Deterministic newest-first ordering
FR18: Epic 3 - Empty result (total 0), not error
FR19: Epic 4 - Retrieve PRs for an exercise
FR20: Epic 4 - Max weight PR
FR21: Epic 4 - Max volume set PR
FR22: Epic 4 - Best Epley e1RM PR
FR23: Epic 4 - Date achieved + producing set for each PR
FR24: Epic 4 - Mixed-unit PRs via normalized kg
FR25: Epic 4 - Earliest-achievement tie-break
FR26: Epic 4 - PRs restricted to a date range
FR27: Epic 4 - Two-range comparison with absolute/percentage deltas
FR28: Epic 4 - PRs in a requested unit
FR29: Epic 4 - Null PRs with message for empty ranges
FR30: Epic 2 - kg and lb supported
FR31: Epic 2 - New unit via registry entry only
FR32: Epic 2 - Exercise → muscle-group mapping as data
FR33: Epic 2 - One exercise → many muscle groups
FR34: Epic 2 - Reject unsupported units with field + supported list
FR35: Epic 2 - Reject missing/malformed fields with field paths
FR36: Epic 3 - Reject start-after-end date ranges (reused in Epic 4)
FR37: Epic 2 - Reject oversized bulk requests
FR38: Epic 3 - Reject out-of-range page/limit
FR39: Epic 1 - Single consistent error envelope
FR40: Epic 1 - No internal details in error responses
FR41: Epic 2 - Local date + IANA tz or ISO timestamp with offset
FR42: Epic 2 - Store the user's local calendar date
FR43: Epic 2 - Timestamps stored in UTC
FR44: Epic 1 - Single-command startup (API + DB + schema)
FR45: Epic 1 - Env configuration validated at startup
FR46: Epic 1 - Health endpoint with DB check
FR47: Epic 1 - Structured per-request logs
FR48: Epic 1 - OpenAPI docs (set up in Epic 1, extended by each feature epic)
FR49: Epic 2 (exercise metadata seed) + Epic 5 (50k+ performance dataset)
FR50: Epic 5 - README
FR51: Epic 5 - AI_WORKFLOW.md
FR52: Epic 1 - Single-command unit + integration test suite (extended by each epic)

## Epic List

### Epic 1: Runnable, Observable API Foundation
An integrator or operator can start the API and database with one command and get a healthy, documented service with validated configuration, structured request-ID logging, a single consistent error envelope (including 404/413/429/403), rate limiting, a CORS whitelist, and a one-command test suite against real PostgreSQL.
**FRs covered:** FR39, FR40, FR44, FR45, FR46, FR47, FR48, FR52

### Epic 2: Log Workouts in Any Supported Unit
A client app can log a full session — several exercises, sets in kg or lb — in one atomic request; every set is stored with its original value and normalized kg on the user's local calendar day, exercises are linked to configurable muscle-group metadata, and invalid input is rejected with field-level errors.
**FRs covered:** FR1, FR2, FR3, FR4, FR5, FR6, FR7, FR8, FR9, FR30, FR31, FR32, FR33, FR34, FR35, FR37, FR41, FR42, FR43, FR49 (exercise seed)

### Epic 3: Browse and Filter Workout History
A coach can search a client's history by partial exercise name, date range and muscle group (combinable), in a chosen unit, newest first, with numbered pages and a total count; empty results are not an error.
**FRs covered:** FR10, FR11, FR12, FR13, FR14, FR15, FR16, FR17, FR18, FR36, FR38

### Epic 4: Track Personal Records and Progress
A coach can get max weight, max-volume set and best Epley e1RM for an exercise — each with the date and set that produced it — restricted to a range or compared between two ranges with absolute and percentage deltas, in any supported unit.
**FRs covered:** FR19, FR20, FR21, FR22, FR23, FR24, FR25, FR26, FR27, FR28, FR29

### Epic 5: Proven Performance and Submission Package
A reviewer can seed 50k+ entries for one user, run the benchmark and see p95 results in the README, alongside the architecture diagram, schema and indexing rationale, timezone strategy, trade-offs at scale, and AI_WORKFLOW.md.
**FRs covered:** FR49 (performance dataset), FR50, FR51

## Epic 1: Runnable, Observable API Foundation

An integrator or operator can start the API and database with one command and get a healthy, documented service with validated configuration, structured request-ID logging, a single consistent error envelope (including 404/413/429/403), rate limiting, a CORS whitelist, and a one-command test suite against real PostgreSQL.

### Story 1.1: Scaffold the service with config, logging, error envelope and edge protection

As an API integrator and operator,
I want a NestJS service on the pinned stack with validated configuration, structured request-ID logging, a single error envelope, rate limiting and a CORS whitelist,
So that every later story builds on one consistent, observable, protected foundation.

**Acceptance Criteria:**

*Scaffold & conventions*

**Given** an empty repository (apart from planning docs and CLAUDE.md)
**When** the project is set up from `KhangLe96/be-test` (NestJS 10, be-test's exact version pins, CommonJS) with `"strict": true` added
**Then** `npm run build`, `npm run lint` and `npm run typecheck` (`tsc --noEmit`, strict) pass with zero errors (NFR22)
**And** the be-test conventions are ported: `.eslintrc.js`, `~*` → `src/*` alias (tsconfig + Jest `moduleNameMapper`), `jest.json` (`*.spec.ts`, `npm run test:unit`) and `jest-e2e.json` (`*.e2e-spec.ts`, `npm run test:e2e`) with `npm test` running both, `.prettierrc` (4 spaces, 120 cols, single quotes, no trailing commas), and `src/shared/tests/test.helper.ts` (`TestHelper` + `getTestHelperModule`)
**And** Winston file transports, `dotenv` config, a hardcoded port, the `/api` docs path and the url-examination module are not ported

**Given** the app starts
**When** `main.ts` bootstraps
**Then** helmet and compression are applied, a global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` is registered, routes are prefixed `api/v1` (with `health` excluded), shutdown hooks are enabled (NFR14), and Swagger UI is served at `/api/docs` (FR48)

*Configuration*

**Given** `@nestjs/config` with a class-validator `EnvironmentVariables` class (the single typed definition)
**When** the app starts with a missing or invalid variable (e.g. non-numeric `PORT`, unknown `LOG_LEVEL`)
**Then** startup fails with a message naming the variable (FR45)
**And** config is read only through `ConfigService<EnvironmentVariables, true>`; `process.env` is read only in `src/shared/config` (and later the data-source options and migrations)
**And** `.env.example` lists every variable with placeholders and no secrets are committed (NFR18)

*Logging & request ID*

**Given** be-test's winston logger (`nest-winston`) configured from `src/shared/config/logger.config.ts`, with a JSON Console transport (be-test's text format in development only) and no file transports
**When** any request is handled
**Then** exactly one JSON request log line is emitted with timestamp, level, `requestId`, method, route, status and duration (FR47, NFR23)
**And** `userId` is included when the path contains `/users/:userId` (`req.params`, URL-regex fallback) — asserted by a test
**And** request bodies and headers (incl. authorization/cookie) are not logged, and the level follows `LOG_LEVEL` (NFR25)
**And** an incoming `x-request-id` is echoed in the response header; otherwise a new UUID is generated and echoed (NFR24)

*Error envelope*

**Given** `ErrorCodeEnum` (`VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `CORS_ORIGIN_NOT_ALLOWED`, `INTERNAL_ERROR`), `DomainException(code, message, details?)` and a global `AllExceptionsFilter`
**When** any error reaches the filter
**Then** the body is `{ error: { code, message, details, requestId } }`, `details` is `[]` when empty, each detail is `{ field, issue, code }`, and `requestId` equals the `x-request-id` header (FR39)
**And** non-domain errors map as: `400` (incl. malformed JSON) → `VALIDATION_ERROR`, unknown route → `404 NOT_FOUND`, body over `BODY_LIMIT` (default `1mb`) → `413 PAYLOAD_TOO_LARGE` (NFR16), other exposed client errors from the body parser (e.g. 415 unsupported encoding/charset) → `400 VALIDATION_ERROR`, anything else → `500 INTERNAL_ERROR`
**And** `500` responses contain no stack trace, SQL or internal identifiers other than the request ID, and the error is logged once at `error` level with its stack (FR40, NFR17)
**And** the validation `exceptionFactory` flattens nested DTO errors into field paths such as `entries[1].sets[0].unit` (unit-tested)
**And** a shared `ErrorResponseDto` Swagger schema is available for endpoints to reference

*Rate limiting & CORS*

**Given** `ThrottlerModule` from `THROTTLE_TTL` (ms) and `THROTTLE_LIMIT` with a global `ThrottlerGuard` (in-memory, per instance)
**When** a client exceeds the limit within the window
**Then** the response is `429` with code `RATE_LIMITED` in the standard envelope (NFR29)

**Given** `WHITELIST_DOMAINS` (comma-separated, `*` wildcard) converted by `convertToRegexWhiteList` in `src/shared/helpers/array.helper.ts`
**When** a request arrives
**Then** a matching `Origin` succeeds with CORS headers, a non-matching `Origin` gets `403 CORS_ORIGIN_NOT_ALLOWED` in the standard envelope, and a request without `Origin` is allowed
**And** a unit test covers `convertToRegexWhiteList` including wildcards

*Tests*

**Given** `src/shared/tests/error-envelope.e2e-spec.ts`
**When** `npm run test:e2e` runs
**Then** it asserts `GET /api/docs` → `200`, the envelope for `404`, `413`, malformed-JSON `400` and a forced `500`, `x-request-id` propagation, the `429` (dedicated test; the harness otherwise raises the limit for determinism, NFR28), and the allowed / rejected / no-origin CORS cases

### Story 1.2: Database connection, health check and real-Postgres test harness

As an operator,
I want the API connected to PostgreSQL with migrations applied on boot and a health endpoint that checks the database,
So that I can confirm the service is ready, and feature stories can be integration-tested against a real database.

**Acceptance Criteria:**

**Given** shared DataSource options in `src/shared/database/data-source-options.ts`
**When** the app initializes
**Then** it connects using `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` and the schema `WORKOUT_DB_SCHEMA` (default `workout`), loading entities by `**/*.entity.{ts,js}` and migrations by `**/migrations/*.{ts,js}` with `migrationsRun: true` (NFR13)
**And** `src/shared/database/data-source.ts` exposes the same options to the TypeORM CLI, with `migration:generate` and `migration:run` npm scripts
**And** the `workout` schema exists before migrations run

**Given** `GET /health` (unversioned, `@SkipThrottle()`) using `@nestjs/terminus` `TypeOrmHealthIndicator`
**When** the database is reachable
**Then** it returns `200` with the database status `up` (FR46)
**And** when the database is unreachable it returns `503` with the database reported `down`

**Given** the e2e harness
**When** `npm run test:e2e` runs
**Then** a Jest global setup starts `postgres:18-alpine` with `@testcontainers/postgresql`, exports the `DB_*` variables, and a global teardown stops it
**And** `src/shared/tests/database-test.helper.ts` truncates tables between suites
**And** `health.e2e-spec.ts` passes against the container
**And** `npm test` runs unit and e2e suites with one command (FR52); every later endpoint story adds e2e tests against this real-Postgres harness covering its happy paths and error codes (NFR27)

### Story 1.3: One-command Docker startup and CI pipeline

As an integrator or reviewer,
I want to start the full system with `docker compose up` and see every push checked by CI,
So that I can run the API with zero manual steps and trust that main is green.

**Acceptance Criteria:**

**Given** a multi-stage `Dockerfile` on `node:26-alpine` with production dependencies only, running as a non-root user
**And** `docker-compose.yml` with `db` (`postgres:18-alpine`, `pg_isready` healthcheck, named volume) and `api` (`depends_on: db: condition: service_healthy`, env from compose, `stop_grace_period`)
**When** a fresh clone runs `docker compose up`
**Then** the API starts with migrations applied and `GET /health` returns `200` with no manual steps (FR44)
**And** `.dockerignore` excludes `node_modules`, `dist`, `.env` and test artifacts

**Given** the running container
**When** it receives SIGTERM
**Then** in-flight requests complete and database connections close before exit (NFR14)

**Given** `.github/workflows/ci.yml`
**When** code is pushed or a PR is opened
**Then** CI runs `npm ci` → lint → typecheck → `test:unit` → `test:e2e` (Testcontainers on the runner's Docker) and fails on any error

## Epic 2: Log Workouts in Any Supported Unit

A client app can log a full session — several exercises, sets in kg or lb — in one atomic request; every set is stored with its original value and normalized kg on the user's local calendar day, exercises are linked to configurable muscle-group metadata, and invalid input is rejected with field-level errors.

### Story 2.1: Unit registry and configurable exercise metadata

As an operator,
I want supported weight units defined in one registry and the exercise → muscle-group mapping stored as data in the database (seeded from data files on a fresh install),
So that I can add a unit or change a mapping without touching business logic.

**Acceptance Criteria:**

*Unit registry*

**Given** `UNIT_REGISTRY` (`{ kg: 1, lb: 0.45359237 }`) and `SUPPORTED_UNIT_CODES` in `src/unit/constants/unit-registry.constant.ts`
**When** `UnitConversionService` (`toKg`, `fromKg`, `isSupported`, `supportedCodes`) is used
**Then** `toKg(100, 'lb')` returns `45.359237` and `fromKg(45.359237, 'lb')` round-trips to `100` within 0.001 kg (FR30, NFR11, NFR12)
**And** the registry is the only place unit codes or factors appear; no `'kg' | 'lb'` literals exist elsewhere

**Given** the `@IsSupportedUnit()` validator, which reads `SUPPORTED_UNIT_CODES`
**When** a value is not a registered code
**Then** validation fails with a message listing the supported units (e.g. "Unsupported unit 'stn'. Supported: kg, lb")

**Given** the extensibility requirement (FR31, NFR19)
**When** a unit test registers an extra unit (e.g. `stone: 6.35029318`) on a test copy of the registry
**Then** conversion and validation accept it with no change to services, validators or DTOs
**And** unit tests cover round-trips, precision, unknown units and the validator

*Exercise metadata*

**Given** `normalizeExerciseName()` in `src/exercise/helpers/exercise-name.helper.ts`
**When** it normalizes `"  Bench PRESS "`
**Then** it returns `"bench press"` (lowercase, trimmed; inner whitespace kept, so `"bench  press"` stays distinct) and is unit-tested (FR8)

**Given** `ExerciseEntity` (`id`, `name`, `normalizedName` with `UQ_exercise_normalizedName`), `MuscleGroupEntity` (`id`, `code` with `UQ_muscle_group_code`) and `ExerciseMuscleGroupEntity` (`exerciseId`, `muscleGroupId`, FKs to both)
**When** the migration is generated into `src/exercise/migrations/` with a kebab-case file name
**Then** it has the CLAUDE.md post-generation edits (no `name` property, `schema` constant from `WORKOUT_DB_SCHEMA`, one clause per line) and explicit constraint names
**And** the e2e harness asserts the migration was applied on boot

**Given** `src/scripts/data/muscle-groups.json` (lowercase snake_case codes) and `src/scripts/data/exercises.json`, where each exercise has a `name` and one or more muscle-group codes (FR32, FR33)
**When** `npm run seed:exercises` runs against an empty catalog (`seedExercises` in `src/scripts/seed-exercises.ts`, one transaction)
**Then** every muscle group, exercise and mapping is stored
**And** when the catalog already has rows, the seed changes nothing and logs that it was skipped, so the database stays the source of truth for a future admin API/UI
**And** `ExerciseService.resolveMetadata(keys)` reads the mapping from the database, so changing mapping rows changes its result without any code change (NFR20)
**And** all seeding code and data live in `src/scripts/` (removable without touching the exercise module), and the build emits the JSON to `dist/scripts/data/`

**Given** `docker-compose.yml`
**When** the `api` service starts
**Then** its command runs `sh -c 'node dist/scripts/seed-exercises.js && exec node dist/main.js'`, so metadata exists after `docker compose up` (FR49 – exercise seed) and `docker compose stop api` still exits with `143`

### Story 2.2: Log a workout session in one atomic request

As a client app logging a training session,
I want to submit one or more exercises with their sets in kg or lb in one request,
So that the whole session is stored correctly on my local workout day, or rejected with clear field errors.

**Acceptance Criteria:**

*Endpoint and validation*

**Given** `POST /api/v1/users/:userId/workouts` with body `{ date, timezone?, entries: [{ exerciseName, date?, sets: [{ reps, weight, unit }] }] }`
**When** the payload is valid
**Then** the response is `201 { data: Entry[] }` in request order, where each entry has `id`, `userId`, `date` (YYYY-MM-DD), `exerciseName` (normalized: trimmed, lower-cased), `exercise` (`{ name, muscleGroups }`, always present), `sets[]` (`reps`, `weight`, `unit` as submitted plus `weightKg` and `volumeKg`, rounded to 2 dp) and `createdAt` in ISO UTC (FR1, FR2, FR6)
**And** each entry's `date` overrides the request-level `date` when present (FR3)

**Given** invalid input
**When** the request is validated
**Then** a non-UUID `userId`, a missing or null resolved date, an invalid date or timestamp, an invalid IANA `timezone`, an empty/blank `exerciseName`, negative `weight`, `reps` that is 0, negative or non-integer, an empty `sets` array or an empty `entries` array returns `400 VALIDATION_ERROR` with one detail per offending field path (FR35)
**And** an unregistered unit returns `400 UNSUPPORTED_UNIT` with the field path (e.g. `entries[1].sets[0].unit`) and the supported units listed; if other errors are also present the code is `VALIDATION_ERROR` (FR34)
**And** more than `MAX_ENTRIES_PER_REQUEST` (50) entries or more than `MAX_SETS_PER_ENTRY` (20) sets (fixed constants) returns `413 PAYLOAD_TOO_LARGE` (FR37)
**And** nothing is persisted for any rejected request

*Dates and timezones*

**Given** a `YYYY-MM-DD` date
**When** the entry is stored
**Then** `workoutDate` is stored exactly as submitted and `performedAt` is `null` (FR41, FR42)

**Given** an ISO-8601 timestamp with an offset
**When** the entry is stored
**Then** `performedAt` is stored in UTC (FR43), and `workoutDate` is the local date in `timezone` if one is given, otherwise the local date in the timestamp's offset
**And** unit tests cover midnight boundaries, e.g. `2026-11-25T01:00:00+07:00` → `workoutDate 2026-11-25`, but with `timezone: "America/Los_Angeles"` → `2026-11-24`, and `performedAt 2026-11-24T18:00:00.000Z` in both cases
**And** the rule uses native `Intl` only (no date library) and `workoutDate` stays a `YYYY-MM-DD` string throughout

*Storage*

**Given** `WorkoutEntryEntity` (`id` uuidv7, `userId` uuid, `exerciseName` FK → `exercise.normalizedName`, `workoutDate date`, `performedAt timestamptz` nullable, `timezone` nullable, `createdAt`) and `WorkoutSetEntity` (`id` uuidv7, `entryId` FK, `reps`, `weight numeric(10,3)`, `unit varchar`, `weightKg numeric(12,6)`) using the shared `NumericColumnTransformer`
**When** the migration is generated into `src/workout/migrations/`
**Then** it creates the indexes `IDX_workout_entry_userId_workoutDate_id` (`userId, workoutDate DESC, id DESC`), `(userId, exerciseName, workoutDate)` and `workout_set (entryId)`, plus `FK_workout_entry_exerciseName`, with the CLAUDE.md post-generation edits

**Given** a set logged as `100 lb`
**When** it is stored
**Then** `weight = 100` and `unit = 'lb'` are kept verbatim and `weightKg = 45.359237` (FR4, NFR11, NFR12)
**And** the stored `exerciseName = normalizeExerciseName(submitted exerciseName)`

*Metadata, atomicity and concurrency*

**Given** an exercise name that matches a catalog exercise after trimming and lower-casing (e.g. `" Bench PRESS "`)
**When** it is logged
**Then** the response `exercise` contains the catalog name and mapped muscle groups (FR8); a name not in the catalog (e.g. `"Mystery Lift"`, or `"bench  press"` with a double space) returns `400 VALIDATION_ERROR` at `entries[i].exerciseName` and nothing is stored (FR7)

**Given** `WorkoutService.logWorkout`, which opens one `dataSource.transaction`, uses only `manager.withRepository`-bound repositories, and contains no HTTP types, SQL or `QueryBuilder` (NFR21)
**When** any insert in the request fails
**Then** no entry or set from that request is persisted (FR5, NFR9), verified by an e2e or integration test that forces a failure

**Given** at least 10 parallel requests for the same user and exercise
**When** they all complete
**Then** every submitted set is stored exactly once, with no lost or duplicated rows (FR9, NFR10), verified in `workout-concurrency.e2e-spec.ts`

**Given** the Swagger document
**When** `/api/docs` is opened
**Then** the endpoint documents the request and response schemas, the unit enum taken from the registry, and the `400`/`413` error envelope

## Epic 3: Browse and Filter Workout History

A coach can search a client's history by partial exercise name, date range and muscle group (combinable), in a chosen unit, newest first, with numbered pages and a total count; empty results are not an error.

### Story 3.1: Filtered, paginated workout history in any unit

As a coach reviewing a client's training,
I want to list the client's workout entries filtered by exercise name, date range and muscle group, in my chosen unit and paged newest first,
So that I can find the relevant sessions quickly even in a history of 50,000+ entries.

**Acceptance Criteria:**

*Endpoint and response*

**Given** `GET /api/v1/users/:userId/workouts` with optional query params `exercise`, `from`, `to`, `muscleGroup`, `unit`, `page`, `limit`
**When** the user has entries
**Then** the response is `200 { data, pagination: { page, limit, total, totalPages, hasMore } }` containing only that user's entries (FR10)
**And** each entry has the same shape as the `POST` response (`id`, `userId`, `date`, `exerciseName`, `exercise`, `sets[]`, `createdAt`), with sets loaded through `WorkoutSetRepository.findByEntryIds` and metadata through `ExerciseService.resolveMetadata`
**And** entries are ordered `workoutDate DESC, id DESC` (FR17)

*Filters*

**Given** `exercise=press`
**When** the history is queried
**Then** entries whose `exerciseName` contains `press` case-insensitively are returned, e.g. "Overhead Press", "Dumbbell Shoulder Press", "Push Press" (FR11)
**And** the input goes through `normalizeExerciseName()` and then LIKE-escaping, so `%`, `_` and `\` are matched literally and cannot change the query (NFR15), which a test asserts

**Given** `from` and/or `to` (`YYYY-MM-DD`)
**When** the history is queried
**Then** only entries with `from ≤ workoutDate ≤ to` are returned, with both bounds inclusive and either one optional (FR12)
**And** `from` after `to`, or an unparseable date, returns `400 INVALID_DATE_RANGE` through a class-level validator on `WorkoutHistoryQueryDto` (FR36)

**Given** `muscleGroup=shoulders` (lowercased and trimmed)
**When** the history is queried
**Then** only entries whose `exerciseName` maps to that muscle group via `exercise.normalizedName` are returned; exercises not mapped to it are excluded here but still appear in unfiltered history (FR13)
**And** an unknown muscle group returns an empty result, not an error

**Given** `exercise`, `from`/`to` and `muscleGroup` together
**When** the history is queried
**Then** only entries matching all of them are returned (FR14)

*Unit conversion*

**Given** `unit=lb`
**When** the history is queried
**Then** every set also includes `displayWeight` (converted from `weightKg` by `UnitConversionService` in `WorkoutEntryResponseMapper`, rounded to 2 dp) and `displayUnit: "lb"` (FR15)
**And** without `unit`, sets are returned in their original unit with no display fields
**And** an unregistered `unit` returns `400 UNSUPPORTED_UNIT`

*Pagination*

**Given** `page` (default 1, integer 1–100,000) and `limit` (default 20, integer 1–100); anything else → `400 VALIDATION_ERROR` (FR38)
**When** a page is fetched
**Then** the repository applies `OFFSET (page − 1) × limit` `LIMIT limit` and counts all matching entries for `total` (FR16)
**And** `pagination` is `{ page, limit, total, totalPages: ceil(total / limit), hasMore: page < totalPages }`

**Given** pages 1…N fetched while no entries are written, including several entries on the same `workoutDate`
**When** all pages are collected
**Then** every matching entry appears exactly once, in order, with none skipped or duplicated

**Given** a `page` past the last page
**When** it is fetched
**Then** the response is `200` with `data: []`, the real `total` and `hasMore: false`
**And** because pagination holds no server-side state, any API instance can serve any page (NFR8)

*Empty results*

**Given** filters that match no entries, or a user with no entries
**When** the history is queried
**Then** the response is `200` with `data: []`, `pagination: { total: 0, totalPages: 0, hasMore: false }` (FR18)

*Documentation and tests*

**Given** the Swagger document
**When** `/api/docs` is opened
**Then** the endpoint documents its query parameters, the response schema and the `400` error envelope (`VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`)
**And** `workout-history.e2e-spec.ts` covers each filter, combined filters, unit conversion, a full multi-page walk, a page past the end, the empty result and every error code above

## Epic 4: Track Personal Records and Progress

A coach can get max weight, max-volume set and best Epley e1RM for an exercise — each with the date and set that produced it — restricted to a range or compared between two ranges with absolute and percentage deltas, in any supported unit.

### Story 4.1: Personal records with date-range comparison

As a coach tracking a client's progress,
I want a client's personal records for an exercise (heaviest set, highest-volume set and best estimated 1RM, each with the date achieved), optionally compared between two periods,
So that I have objective evidence of whether the program is working.

**Acceptance Criteria:**

*Endpoint and response*

**Given** `GET /api/v1/users/:userId/personal-records` with query params `exercise` (required), `unit`, `from`, `to`, `compareFrom` and `compareTo` (all optional)
**When** the user has entries for the exercise
**Then** the response is `200 { data: { current: { range: { from, to }, records }, comparison? }, meta: { unit, message? } }`, where `records` has `maxWeight`, `maxVolume` and `bestEstimated1RM`, each `{ value, unit, reps, weight, date, entryId }` or `null` (FR19, FR23)
**And** `exercise` is matched exactly after `normalizeExerciseName()` against `exerciseName`, so `" Bench PRESS "` finds "Bench Press"; a missing `exercise` returns `400 VALIDATION_ERROR`
**And** `PersonalRecordModule` imports `WorkoutModule` (for the exported `WorkoutSetRepository`), `UnitModule` and `ExerciseModule`, with no circular imports

*Calculation*

**Given** `WorkoutSetRepository.findPersonalRecordRows`, which runs one SQL query per range over `workout_entry ⋈ workout_set` filtered by `(userId, exerciseName, workoutDate range)`
**When** records are computed
**Then** the database returns the single top set for each metric: `maxWeight` by `weightKg` (FR20), `maxVolume` by `reps × weightKg` (FR21), and `bestEstimated1RM` by `weightKg × (1 + reps / 30.0)` (FR22)
**And** ties are broken by `workoutDate ASC, id ASC`, so the earliest achievement wins (FR25)
**And** the service never loads the user's history into memory (NFR5)

**Given** a history that mixes kg and lb (e.g. `100 kg × 5` and `225 lb × 5`)
**When** records are computed
**Then** they are ranked on normalized kg, so the `225 lb` set (102.06 kg) is the max weight (FR24)

*Range and comparison*

**Given** `from` and/or `to`
**When** records are computed
**Then** only sets with `workoutDate` in the inclusive range count (FR26)
**And** `from > to`, `compareFrom > compareTo`, or an unparseable date returns `400 INVALID_DATE_RANGE` through class-level validators on `PersonalRecordQueryDto`

**Given** `compareFrom` and `compareTo`
**When** records are computed
**Then** `comparison = { range: { from, to }, records, delta }` is included, where `delta[metric] = { absolute: current − compare, percentage: (current − compare) / compare × 100 }`, both in the response unit and rounded to 2 dp (FR27)
**And** `percentage` is `null` when the compare value is `null` or `0`, and `absolute` is `null` when either side is `null`
**And** supplying only one of `compareFrom`/`compareTo` returns `400 VALIDATION_ERROR`, and without both `comparison` is absent

*Units*

**Given** `unit=lb`
**When** records are returned
**Then** each record's `value` and `weight` are converted from kg in `PersonalRecordResponseMapper`, rounded to 2 dp, with `unit: "lb"`, and `meta.unit` is `"lb"` (FR28)
**And** without `unit`, records are returned in `kg`
**And** an unregistered `unit` returns `400 UNSUPPORTED_UNIT`

*Empty ranges*

**Given** no entries for the exercise in a requested range (including an exercise the user never logged)
**When** records are computed
**Then** the response is `200` with that range's three records set to `null` and a `meta.message` saying which range has no data, never an error (FR29)

*Tests and documentation*

**Given** `personal-record.service.spec.ts`
**When** the unit tests run
**Then** they cover delta and percentage computation (including null and zero baselines), and the mapper's conversion and rounding (NFR26)

**Given** `personal-record.e2e-spec.ts` with a fixed dataset
**When** it runs against real Postgres
**Then** it asserts each formula's result, including `reps = 1` (e1RM = weight × 31/30), `weight = 0`, ties (earliest wins), mixed units, a single range, a two-range comparison, unit conversion, empty ranges, and every error code above
**And** the Swagger document describes the query parameters, the response schema and the `400` envelope

## Epic 5: Proven Performance and Submission Package

A reviewer can seed 50k+ entries for one user, run the benchmark and see p95 results in the README, alongside the architecture diagram, schema and indexing rationale, timezone strategy, trade-offs at scale, and AI_WORKFLOW.md.

### Story 5.1: Performance dataset and reproducible benchmark

As a reviewer,
I want to seed a 50,000+ entry history for one user and run a committed benchmark against the running stack,
So that I can verify the latency targets myself instead of taking them on trust.

**Acceptance Criteria:**

*Performance seed*

**Given** `npm run seed:perf` (`src/scripts/seed-perf.ts`, which runs through the app context)
**When** it runs against the Docker stack
**Then** it inserts at least 50,000 workout entries for one fixed, printed target `userId`, plus entries for several background users, with counts configurable and defaults stated in the README (FR49); the background-user count can be raised to reach ≥ 1,000,000 total entries without schema or query changes (NFR7)
**And** the data spreads over several years, mixes mapped and unmapped exercises, uses both `kg` and `lb`, and has 1–6 sets per entry
**And** generation uses a seeded pseudo-random generator, so re-running on an empty database produces the same dataset
**And** inserts are batched through the workout repositories, never one row at a time

*Benchmark*

**Given** `npm run benchmark` (`src/scripts/benchmark.ts`: no dependencies, built-in `fetch`, timed with `performance.now()`)
**When** it runs against the seeded stack, with warm-up requests excluded and the throttle limit raised through env as documented
**Then** it reports p50 and p95 over N requests (configurable) for each scenario:
  - history first page with no filter
  - history with each filter, and with all filters combined
  - history with `limit=100`
  - a deep history page (the last page at 50k entries, via `page`), with and without filters
  - PRs for a single range
  - PRs with a two-range comparison
  - one bulk `POST` of 50 entries × 20 sets
**And** it prints a Markdown table ready to paste into the README (NFR6)

*Targets*

**Given** the reference environment (`docker compose`, a laptop with ≥ 4 cores and ≥ 8 GB RAM, one API instance)
**When** the benchmark runs
**Then** history and PR p95 latency is < 300 ms (NFR1, NFR2), bulk p95 is < 500 ms (NFR3), and the deep-page p95 is within 20% of first-page p95 (NFR4)
**And** if any target is missed, the slow query is analysed with `EXPLAIN ANALYZE` and the fix (for example the deferred `pg_trgm` index) is proposed to the author before the story is closed
**And** the final results table and the machine spec are recorded in the README's benchmark section

### Story 5.2: README and AI workflow documentation

As an Everfit reviewer,
I want a README and an AI_WORKFLOW.md that explain the system, its design decisions and how AI was used,
So that I can map every evaluation criterion to concrete evidence in the repository.

**Acceptance Criteria:**

*README.md (FR50)*

**Given** the finished implementation
**When** a reviewer reads `README.md`
**Then** it contains:
  - **Overview:** what the API does
  - **Architecture:** an overview with a Mermaid diagram of modules and request flow
  - **Setup:** `docker compose up`, local development, and a table of every env variable
  - **API documentation:** each endpoint with example requests and responses, the pagination contract, the full error-code table, and a link to `/api/docs`
  - **Technology choices:** justification for NestJS and PostgreSQL
  - **Database schema:** tables, the normalization approach (original + kg), each index and the query it serves, and the exercise ↔ metadata FK on the normalized name
  - **Timezone strategy:** local `workoutDate` plus UTC `performedAt`, and its trade-offs
  - **Concurrency strategy:** insert-only writes, one transaction per request
  - **Extensibility:** the diff for adding `stone` (registry entry plus tests) and how to change a muscle-group mapping
  - **Testing:** the test commands and what each suite covers
  - **Trade-offs and what changes at scale:** auth, Redis-backed throttling, `pg_trgm`, precomputed PRs or caching, idempotency keys, a separate migration job, keyset pagination if deep OFFSET pages degrade, per-instance rate limits
**And** every command in the README works on a fresh clone

*AI_WORKFLOW.md (FR51)*

**Given** the project's real history (planning sessions, story implementation, code reviews, git log)
**When** `AI_WORKFLOW.md` is written
**Then** it documents:
  - the AI tools used and what each was used for (architecture, coding, testing, debugging, documentation)
  - at least 2 real cases where AI output was wrong or suboptimal, and how each was corrected
  - at least 1 real AI suggestion that was rejected, and why
  - the prompting strategy: the BMad workflow, the CLAUDE.md rules, persistent memory, and task breakdown
**And** every example comes from this project's actual history and is written or confirmed by the author; the AI drafts the structure but does not invent examples
