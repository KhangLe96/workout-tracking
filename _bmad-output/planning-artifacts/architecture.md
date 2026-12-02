---
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
inputDocuments:
  - '_bmad-output/planning-artifacts/prd.md'
  - 'CLAUDE.md'
  - 'https://github.com/KhangLe96/be-test (reference repo for reusable structure/code)'
workflowType: 'architecture'
lastStep: 8
status: 'complete'
completedAt: '2026-11-30'
lastRevised: '2026-11-30' # stack changed to NestJS 10 + be-test pins + winston (JSON console); Story 1.1 reworked
project_name: 'workout-logging'
user_name: 'Khangle'
date: '2026-11-30'
---

# Architecture Decision Document

_This document builds collaboratively through step-by-step discovery. Sections are appended as we work through each architectural decision together._

## Project Context Analysis

### Requirements Overview

**Functional Requirements (52 FRs, 8 groups):**

| Group | FRs | Architectural implication |
|---|---|---|
| Workout Logging | FR1–FR9 | Bulk create in one DB transaction; entry → sets parent/child model; normalize to kg on write; free-text exercise name resolved to metadata via a normalized-name key; concurrency-safe inserts for the same user + exercise. |
| Workout History | FR10–FR18 | Combinable filters (ILIKE partial name, inclusive local-date range, muscle group via mapping join); response-unit conversion at the boundary; page-number (`OFFSET`) pagination with a `total` count and deterministic `date DESC, id DESC` order; an empty result is `200` with `data: []` and `total: 0`. |
| Personal Records | FR19–FR29 | Three SQL aggregations over normalized kg (max weight, max reps×kg, max Epley e1RM), each returning the winning set + date; earliest date wins ties; optional range and a second comparison range with absolute/percentage deltas; null records + message when empty. |
| Units & Exercise Metadata | FR30–FR33 | Unit registry (code → factor to kg) as the single source for validation, conversion and OpenAPI enums; exercise → muscle-group mapping is many-to-many data owned by the database (seeded once into an empty catalog), not code. |
| Validation & Error Handling | FR34–FR40 | DTO validation at the boundary with field paths (`entries[1].sets[0].unit`); domain error codes; one global exception filter → single error envelope with `requestId`; no internal details leaked. |
| Time & Dates | FR41–FR43 | Accept `YYYY-MM-DD` (+ optional IANA tz) or ISO timestamp with offset; persist the user's local calendar date (`date` column) as the filter/PR key and a UTC timestamp. |
| Operations & DX | FR44–FR49 | `docker compose up` starts API + Postgres with migrations applied; validated env config; `/health` with a DB check; structured request logging; OpenAPI at `/api/docs`; seed scripts (metadata + 50k-entry dataset). |
| Submission Deliverables | FR50–FR52 | README (diagram, schema, timezone strategy, trade-offs), AI_WORKFLOW.md, single-command tests. Not runtime architecture, but the structure must make these easy to show. |

**Non-Functional Requirements that drive the architecture:**

- **Performance (NFR1–NFR6):** p95 < 300 ms for history and PRs at ≥ 50k entries/user, any page depth (OFFSET measured within budget, see *Validation Issues Addressed* 10); bulk 50×20 < 500 ms; PRs computed in the DB over indexed data, never in app memory; committed seed + benchmark script.
- **Scale (NFR7–NFR8):** ≥ 1M total rows with no schema change; stateless API; pagination holds no server-side state.
- **Integrity (NFR9–NFR14):** transactional bulk writes; ≥ 10 parallel same-user/exercise requests store each set exactly once; exact factor 1 lb = 0.45359237 kg; fixed-precision `numeric` storage; rounding only at the response boundary; original weight + unit kept as submitted; versioned migrations auto-applied; graceful SIGTERM shutdown.
- **Security baseline (NFR15–NFR18):** parameterized queries plus LIKE wildcard escaping; body size limit (1 MB); no stack traces/SQL in responses; `.env.example`, no committed secrets.
- **Maintainability (NFR19–NFR22):** adding a unit = registry + tests only (provable by diff); mapping changes = data only; business logic isolated behind injected abstractions; TypeScript strict mode, zero lint/type errors.
- **Observability (NFR23–NFR25):** JSON logs with timestamp/level/requestId; per-request method/route/status/duration; `x-request-id` propagated and echoed; env-controlled log level; bodies not logged by default.
- **Testability (NFR26–NFR28):** unit tests for every conversion/PR formula incl. boundaries; integration tests against real Postgres covering every error code; deterministic single-command suite (no wall-clock or ordering dependence).

**Scale & Complexity:**

- Primary domain: API backend (REST, headless)
- Complexity level: **medium** — low domain complexity, no compliance, no multi-tenancy, no real-time; complexity comes from correct aggregation, unit normalization, timezone semantics, concurrency and 50k+/user query performance.
- Estimated architectural components: ~8 — workout module (logging, history, personal records), units module (registry/conversion), exercise-metadata module, persistence (entities, repositories, migrations), shared module (error envelope/filter, request-ID + logging, validation, config, database wiring), health/bootstrap, tooling (seed, benchmark, Docker).

### Technical Constraints & Dependencies

- **Mandated stack:** NestJS (TypeScript), PostgreSQL, Docker Compose. No authentication; `userId` is an opaque path parameter validated for format only.
- **CLAUDE.md conventions (binding):**
  - TypeORM; all queries live in one repository class per entity; prefer repository methods; QueryBuilder only for joins/complex aggregations (applies to the PR and filtered-history queries) and never in services.
  - Migrations are always generated (never hand-written), `name` property removed, hardcoded schema replaced with a `schema` constant from env, SQL formatted one clause per line.
  - One type/interface per file, file name matching (`*.type.ts`), suffixes `Type` / `Interface` / `Enum`, role-suffixed classes (`…Service`, `…Repository`, `…Entity`).
  - lodash helpers with the arrow-iteratee form; `.reduce`/`.map` over imperative loops when building values; params object (`…ParamsType`) when there are more than 4 parameters; caller-first method order; boolean names start with `is`/`does`/`has`/`can`; helpers stay private unless reused.
- **Reference repo (`KhangLe96/be-test`) — reuse candidates:** feature-folder layout (`http/controllers`, `http/dto`, `services`, `types`, `constants`, `tests`), `~` path alias, separate unit/e2e Jest configs, `TestHelper` + per-feature test helpers, Prettier/ESLint config, global `ValidationPipe` options, helmet/compression, Swagger decorators, **global `ThrottlerGuard` and the CORS origin whitelist (kept at the author's request)**, its NestJS 10 version pins and winston logger setup (author decision 2026-11-30).
- **Reference repo — must change to meet the PRD:** text/file logging → winston JSON console with request ID; unvalidated env → validated at startup; hardcoded port and `/api` docs path → env port and `/api/docs`; throttler `429` and CORS rejections mapped to the standard error envelope; enable TS strict mode; add TypeORM/Postgres/Docker; review dependency versions.
- **Throttler + CORS (author decision):** kept from `be-test` (env-configured, `429 RATE_LIMITED`, `403 CORS_ORIGIN_NOT_ALLOWED`); the PRD was updated to match (*Rate Limits*, *CORS*, error table, NFR29).
- **Scope guard:** no endpoints beyond the four in the PRD (`POST`/`GET` workouts, `GET` personal-records, `GET /health`) plus served OpenAPI docs.

### Cross-Cutting Concerns Identified

1. **Unit registry:** used by DTO validation, write-path normalization, read-path conversion, the PR response, OpenAPI enums and error messages. It must be the single source of truth.
2. **Error contract:** one envelope and error-code catalog shared by validation errors, domain errors (`UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`, `PAYLOAD_TOO_LARGE`), unknown routes and unhandled errors.
3. **Request context:** request ID created or propagated by middleware, available to the logger, error filter and response header.
4. **Date/timezone semantics:** a single parsing/normalization rule used by logging, the history filters and the PR ranges.
5. **Numeric precision and rounding:** `numeric` storage, conversion with exact constants, rounding to 2 dp only in the response mappers.
6. **Exercise name normalization:** the same case/whitespace rule for matching metadata on write, the exact-match PR lookup and the partial-match history filter (with LIKE escaping).
7. **Query performance:** composite indexes on (user, normalized exercise, date), index-ordered pagination, DB-side aggregation. These affect schema, repositories and the seed/benchmark tooling.
8. **Transactions and concurrency:** the bulk write boundary and the concurrent-insert guarantee.
9. **Configuration:** validated env for DB, port, log level, payload limits and schema name, read by bootstrap, TypeORM, migrations and limits.
10. **Test infrastructure:** a real-Postgres integration harness (reusing the `TestHelper` pattern), deterministic data and time.

## Starter Template Evaluation

### Primary Technology Domain

API backend (headless REST) on NestJS + PostgreSQL, as mandated by the brief and PRD.

### Versions (pinned to `KhangLe96/be-test`, revised 2026-11-30)

Author decision (2026-11-30): use **NestJS 10 with be-test's exact pins** to reuse as much be-test code as possible, replacing the earlier Nest 12 / ESM / pino stack. Packages be-test does not have are pinned to Nest-10-compatible releases from the same period.

| Package | Version | Note |
|---|---|---|
| Node.js | 26.x LTS (`node:26-alpine`) | Matches local v26.13.1. Runs the CommonJS build without changes. |
| `@nestjs/cli` / `common` / `core` / `platform-express` / `testing` / `schematics` | **10.0.0** | be-test pins. CommonJS packages. |
| TypeScript | **5.1.3** | be-test pin; `"strict": true` added (NFR22). CommonJS output. |
| `@nestjs/swagger` / `swagger-ui-express` | 7.3.0 / 5.0.0 | be-test pins. OpenAPI at `/api/docs`. |
| `@nestjs/throttler` | 5.1.2 | be-test pin. `ttl` is in **milliseconds**. |
| `@nestjs/config` | 3.2.0 | Not in be-test (it used unvalidated `dotenv`); needed for validated config (FR45). |
| `nest-winston` / `winston` | 1.9.4 / 3.11.0 | be-test pins. `winston-daily-rotate-file` is **not** used (JSON to stdout instead). |
| `class-validator` / `class-transformer` | 0.14.1 / 0.5.1 | be-test pins. |
| `helmet` / `compression` / `lodash` | 7.1.0 / 1.7.4 / 4.17.21 | be-test pins (`@types/compression` 1.7.5 added for strict mode). |
| `jest` / `ts-jest` / `supertest` | 29.7.0 / 29.1.2 / 6.3.4 | be-test pins; plain CommonJS Jest. |
| ESLint | `eslint` 8.56.0 + `@typescript-eslint/*` 7.0.1 + `eslint-plugin-prettier` 5.1.3, be-test's `.eslintrc.js` | be-test pins and config, verbatim. |
| `typeorm` / `@nestjs/typeorm` / `pg` | 0.3.20 / 10.0.2 / 8.11.3 | `@nestjs/typeorm` 10 supports TypeORM `^0.3` only, so TypeORM 1.x is out. `withRepository()` and `migrationsRun` exist in 0.3. |
| `@nestjs/terminus` | 10.2.3 | Health check (Story 1.2). |
| PostgreSQL | **18** (`postgres:18-alpine`) | Unchanged. |

Trade-off accepted: these versions get no further patches (Nest 10.0.0 dates from mid-2023). Moving to the latest 10.x patch is a version-only change.

### Starter Options Considered

| Option | Verdict |
|---|---|
| **be-test's setup (NestJS 10), conventions and code ported file by file** | **Selected** (revised 2026-11-30). Maximum reuse of the author's code; CommonJS keeps Jest and the tooling simple. |
| `nest new` with CLI 12 | Tried in the first cut of Story 1.1, then dropped. The CLI generates an ESM-only project (Vitest, oxlint, `@nestjs/observe`, `@nestjs/mau`, agent skills), and making Jest work needed ESM workarounds. |
| Fork `KhangLe96/be-test` wholesale | Rejected: its url-examination module, Winston file transports and unvalidated `dotenv` config would have to be removed anyway. Porting file by file keeps the history clean. |
| Community boilerplates | Rejected: auth/users/i18n are out of scope. |

### Selected Starter: be-test (NestJS 10) ported file by file

**Rationale:** reuse the author's established, working NestJS 10 code and tooling. Every added file traces to a PRD requirement or an explicit author decision.

**Initialization:** no CLI scaffold. `package.json` is written with be-test's exact pins (minus `@nestjs/axios`, `dotenv`, `winston-daily-rotate-file`, `ts-loader`, `ts-node`, `tsconfig-paths`, which nothing here uses), plus `@nestjs/config` 3.2.0 and `@types/compression` 1.7.5. Then `npm install`.

**Port from be-test (first implementation story):**

- Tooling verbatim: `.eslintrc.js`, `.prettierrc` (4 spaces, 120 cols, single quotes, no trailing commas), `jest.json` / `jest-e2e.json` (`*.spec.ts` / `*.e2e-spec.ts`, `^~(.*)$` → `<rootDir>/src/$1`), and `tsconfig.json` (CommonJS, ES2021, `baseUrl` + `paths` `~*` → `src/*`) **plus `"strict": true`**. `nest-cli.json` keeps only the `**/*.json` asset rule.
- Scripts: `typecheck` (`tsc --noEmit`), `test:unit`, `test:e2e`, and `test` running both.
- `shared/tests/test.helper.ts` (`TestHelper` with provider overrides + `getTestHelperModule`), extended to call the shared `configureApp()` and to accept extra test-only controllers.
- `shared/helpers/array.helper.ts` `convertToRegexWhiteList`; helmet + compression; global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`.
- **Logger:** be-test's `logger.config.ts` (`WinstonModule.createLogger`, Console transport, its text `printf` format), but the console emits **JSON** outside development, and the `DailyRotateFile` transports are dropped. Logs go to stdout for Docker (FR47, NFR23).
- **Throttler:** `ThrottlerModule.forRootAsync` from validated `THROTTLE_TTL` (ms) / `THROTTLE_LIMIT` + global `APP_GUARD` `ThrottlerGuard`. `/health` skipped with `@SkipThrottle()`. The e2e harness raises the limit, and one dedicated test asserts the `429`.
- **CORS whitelist:** `WHITELIST_DOMAINS` (comma-separated, `*` wildcard) → regex list; no `Origin` → allowed.
- Both rejections go through the global exception filter into the standard envelope: throttler → `429 RATE_LIMITED`; disallowed origin → `403 CORS_ORIGIN_NOT_ALLOWED` (deliberately 403, not be-test's 400).
- Do **not** port: Winston file transports, `dotenv`-based `env.config.ts` (replaced by validated `@nestjs/config`), hardcoded port `3000`, `/api` docs path, url-examination module.

**Architectural Decisions Provided by Starter:**

**Language & Runtime:** TypeScript 5.1 with full `strict` (meets NFR22), CommonJS output, decorators + `emitDecoratorMetadata` on (required by Nest DI, class-validator and TypeORM). Node 26.

**Styling Solution:** N/A (headless API).

**Build Tooling:** Nest CLI 10 (`nest build`, `tsc` compiler; rewrites the `~` alias to relative paths in `dist/`); `start:dev` watch mode; `start:prod` runs `node dist/main`.

**Testing Framework:** Jest 29 + ts-jest + Supertest (CommonJS, no special flags); split unit/e2e configs from `be-test`; e2e runs against real PostgreSQL (harness set in Core Decisions).

**Code Organization:** Nest modules per feature, using the `be-test` layout:
`src/<feature>/{<feature>.module.ts, http/controllers, http/dto, services, repositories, entities, migrations, types, constants, tests}` plus `src/shared` (config, database wiring, cross-cutting code). (`repositories/` and `entities/` are added for the CLAUDE.md TypeORM rules; the exact tree is defined in Project Structure.)

**Development Experience:** watch-mode dev server, ESLint + Prettier, `--debug` start, Swagger UI for manual testing.

**Note:** the be-test port above is the first implementation story.

## Core Architectural Decisions

### Decision Priority Analysis

**Critical Decisions (Block Implementation):**
- Schema: `workout_entry` 1—N `workout_set`; `exercise` N—M `muscle_group` via `exercise_muscle_group`; UUID v7 PKs; `numeric` kg normalization; `unit` as varchar.
- Entry ↔ metadata: `workout_entry.exerciseName` (normalized) is an FK to `exercise.normalizedName`; unknown exercises are rejected.
- Page-number pagination (`OFFSET`) with a `total` count.
- Date rule: local calendar `workoutDate` + optional UTC `performedAt`.
- Error architecture: `ErrorCodeEnum` + `DomainException` + one global `AllExceptionsFilter` + validation `exceptionFactory`.
- Unit registry as the single source for validation, conversion and OpenAPI.

**Important Decisions (Shape Architecture):**
- `nest-winston` JSON logging with request-ID propagation.
- `@nestjs/config` with class-validator env validation.
- Migrations auto-run on DataSource init (`migrationsRun: true`).
- Testcontainers-based e2e harness; GitHub Actions CI.
- `@nestjs/terminus` health check outside the version prefix.

**Deferred Decisions (Scale-Up Path, documented in README):**
- Authentication/authorization (JWT, coach ↔ client) — excluded by brief.
- `pg_trgm` index for partial-name search — only if benchmarks show ILIKE degrading beyond 50k rows/user.
- Precomputed/materialized PR tables or caching — DB-side aggregation meets NFR2 at target scale.
- Idempotency keys — duplicates on client retry are accepted in v1 (PRD Journey 1).
- Migrations as a separate deploy job with a DDL-privileged role — needed once multiple replicas start concurrently.
- Cloud hosting / IaC — local Docker is the reference environment.

### Data Architecture

| Decision | Choice | Rationale |
|---|---|---|
| Database | PostgreSQL 18 (`postgres:18-alpine`) | Mandated; PG 18 provides native `uuidv7()`. |
| ORM | TypeORM 0.3.20 + `@nestjs/typeorm` 10.0.2, `pg` 8.11.3 | CLAUDE.md rule; repositories per entity; QueryBuilder only inside repositories for PR/history aggregations. |
| DB schema | Dedicated `workout` schema via `WORKOUT_DB_SCHEMA` (default `workout`) | CLAUDE.md migration schema-constant rule. |
| Primary keys | UUID v7, DB default `uuidv7()` | Time-ordered → `id DESC` doubles as newest-first tie-break; no row-count leakage. |
| `userId` | `uuid` column, validated with `IsUUID()` (any version) | Author decision: strict UUID format. |
| Weight storage | `weight numeric(10,3)` + `unit varchar` (as submitted); `weightKg numeric(12,6)` | FR4/NFR11/NFR12: exact original preserved; fixed precision; round only at response boundary. |
| Unit storage type | `varchar`, not a PG enum | Adding a unit needs no migration (NFR19). |
| Exercise identity | `exerciseName` stores the normalized name (trim, lowercase; inner whitespace kept) on every entry; no separate key column | FR7/FR8; PR exact-match and history partial-match both use it. |
| Metadata linkage | FK `FK_workout_entry_exerciseName`: `workout_entry.exerciseName` → `exercise.normalizedName`, no `ON DELETE`/`ON UPDATE` action; `logWorkout` checks the catalog before the transaction so an unknown name is a `400` | FR7: every entry references a catalog exercise. Mapping changes still apply retroactively through `exercise_muscle_group` (NFR20). A catalog exercise with workouts cannot be deleted or have its `normalizedName` changed. |
| Muscle groups | `muscle_group (id uuid, code varchar UQ)`; `exercise_muscle_group (exerciseId, muscleGroupId)` many-to-many with FKs to both (`ON DELETE CASCADE` from `exercise`; none from `muscle_group`, so a mapped group cannot be deleted) | FR33; data, not code. Unique codes give the history `muscleGroup` filter and a future admin API one row per code. |
| Dates | `workoutDate date` (user's local day) is the filter/PR key; `performedAt timestamptz` (UTC) when a timestamp is supplied; `timezone varchar` nullable; `createdAt timestamptz` | FR41–FR43. `YYYY-MM-DD` stored as-is; timestamp+offset → local date in `timezone` if given, else in the supplied offset. Native `Intl` for IANA validation/conversion — no date library. |
| Concurrency | Insert-only writes; one transaction per bulk request; metadata never mutated on write; PRs computed on read | No contention or locks needed; satisfies FR5/FR9/NFR9/NFR10 by construction. Verified by a ≥10-parallel-request e2e test. |
| PR computation | One SQL query per range over `workout_entry ⋈ workout_set` filtered by `(userId, exerciseName, workoutDate range)`; top row per metric ordered by metric DESC, `workoutDate` ASC, `id` ASC | NFR5 (DB-side), FR25 tie-break (earliest). Epley = `weightKg * (1 + reps / 30.0)`, computed as `weightKg * (30 + reps) / 30.0` and ranked by `weightKg * (30 + reps)`, so rounding can't break ties. |
| Indexes | `workout_entry (userId, workoutDate, id)` (scanned backwards for newest first); `workout_entry (userId, exerciseName, workoutDate)`; `workout_set (entryId)`; unique `exercise (normalizedName)`; unique `muscle_group (code)` | History order + `OFFSET` walk + filters; PR range scans; join. |
| Partial-name filter | `exerciseName ILIKE '%' \|\| escaped \|\| '%'` within the user's index range | Worst case scans one user's rows; validated by benchmark. `pg_trgm` deferred. |
| Pagination | `page` (1-based, default 1, max `MAX_HISTORY_PAGE` 100,000) + `limit` (default 20, max 100); `ORDER BY workoutDate DESC, id DESC OFFSET (page − 1) × limit LIMIT limit` plus a `COUNT` for `total` (`getManyAndCount`) | Numbered pages and a total (FR16); stateless (NFR8); out-of-range `page`/`limit` → `400 VALIDATION_ERROR` (FR38). Deep pages walk the skipped index rows; measured within NFR1 at 50k entries (*Validation Issues Addressed* 10). Pages can shift if entries are written while a client pages. |
| Migrations | Generated with TypeORM CLI from entities (CLAUDE.md post-generation edits) into the owning module (`src/<feature>/migrations/`); the shared DataSource options load them by glob (`**/migrations/*.{ts,js}`, entities by `**/*.entity.{ts,js}`) with `migrationsRun: true` — no registration step. File names are kebab-case (`<ts>-create-exercise-and-muscle-group-tables.ts`, from `npm run migration:generate -- src/<feature>/migrations/<kebab-name>`); the class stays PascalCase | Applied automatically on app/seed start (NFR13); no separate Docker migration step. |
| Seeding | `seed:exercises` (`src/scripts/seed-exercises.ts`) — inserts the catalog from `src/scripts/data/muscle-groups.json` and `src/scripts/data/exercises.json` **only when `muscle_group` and `exercise` are empty**, otherwise logs `seed skipped`. The database owns the catalog after that, so a future admin API/UI can edit it without the seed overwriting it on restart. Shares DataSource options, so it also applies pending migrations; `seed:perf` — ≥50k entries for one user + background users | FR49; Journey 4 "seed data available". |
| Caching | None | Not needed at target scale. |

### Authentication & Security

| Decision | Choice |
|---|---|
| Authentication | None (brief). `userId` path param validated as UUID. |
| HTTP hardening | `helmet` 7.1.0, `compression` 1.7.4. |
| CORS | `WHITELIST_DOMAINS` regex whitelist (ported from `be-test`); no `Origin` → allowed; rejected → `403 CORS_ORIGIN_NOT_ALLOWED`. |
| Rate limiting | `@nestjs/throttler` 5.1.2 global guard (`THROTTLE_TTL` ms, `THROTTLE_LIMIT`); `/health` skipped; → `429 RATE_LIMITED`. |
| Body limit | `BODY_LIMIT` (default `1mb`) on the JSON parser → `413 PAYLOAD_TOO_LARGE` (NFR16). |
| Injection | TypeORM bound parameters only; LIKE metacharacters (`%`, `_`, `\`) escaped in the repository (NFR15). |
| Error hygiene | Responses carry only code/message/details/requestId; stack traces and SQL go to logs only (FR40/NFR17). |
| Secrets | Env only; `.env.example` with placeholders (NFR18). |

### API & Communication Patterns

| Decision | Choice |
|---|---|
| Style | REST/JSON, endpoints and payloads exactly as the PRD defines; no inter-service communication. |
| Versioning | `setGlobalPrefix('api/v1', { exclude: ['health'] })`. |
| Health | `GET /health` (unversioned) via `@nestjs/terminus` 10.2.3 `TypeOrmHealthIndicator`. |
| Response shapes | `POST` → `201 { data: Entry[] }`; history → `{ data, pagination: { page, limit, total, totalPages, hasMore } }` (no `meta`: sets carry `displayUnit`, `total: 0` means no match); PRs → `{ data: { current, comparison? }, meta: { unit, message? } }`. |
| Unit conversion | Services work in kg only; response mappers convert to the requested/original unit and round to 2 dp. |
| Error codes | `ErrorCodeEnum`: `VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `CORS_ORIGIN_NOT_ALLOWED`, `INTERNAL_ERROR`. |
| Error flow | Services throw `DomainException(code, message, details?)`; one global `AllExceptionsFilter` maps domain errors, `HttpException`s (incl. throttler/CORS/404) and unknown errors to the envelope `{ error: { code, message, details[], requestId } }`. |
| Validation | Global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` with an `exceptionFactory` that flattens nested errors into field paths (`entries[1].sets[0].unit`), each detail `{ field, issue, code }`. Top-level code is `UNSUPPORTED_UNIT` only when every detail is an unsupported unit, `INVALID_DATE_RANGE` only when every detail is a date-range error (`from > to` via `IsOnOrBefore`, or an impossible date); otherwise `VALIDATION_ERROR`. `ArrayMaxSize` breaches (entries > `MAX_ENTRIES_PER_REQUEST`, sets > `MAX_SETS_PER_ENTRY`, fixed constants 50 and 20 in `src/workout/constants/workout.constant.ts`) → `413 PAYLOAD_TOO_LARGE`. |
| Cross-field checks | Property validators on query DTOs: `IsOnOrBefore` for `from > to`, plus date checks for unparseable range dates → `INVALID_DATE_RANGE`. |
| Unit registry | Code constant (unit code → factor to kg, 1 lb = 0.45359237 kg), injected via `UnitConversionService`; drives `@IsSupportedUnit()`, conversion, Swagger enums and error messages. |
| API docs | `@nestjs/swagger` 7.3.0 decorators on DTO + response classes; shared error-envelope schema; served at `/api/docs`. |

### Frontend Architecture

Not applicable (headless API).

### Infrastructure & Deployment

| Decision | Choice |
|---|---|
| Runtime | Node 26 LTS (`node:26-alpine`), multi-stage `Dockerfile`, production deps only, non-root user. |
| Local orchestration | `docker-compose.yml`: `db` (`postgres:18-alpine`, `pg_isready` healthcheck, named volume) + `api` (`depends_on: db: service_healthy`, command `sh -c 'node dist/scripts/seed-exercises.js && exec node dist/main.js'` (`exec` keeps Node as docker-init's direct child so SIGTERM reaches it), `init: true`, `stop_grace_period`). |
| Configuration | `@nestjs/config` 3.2.0 with `validate()` over a typed class-validator `EnvironmentVariablesValidation` class; invalid config fails startup (FR45). Vars: `NODE_ENV` (`development`/`production`/`test`, default `production`; development = human-readable logs, otherwise JSON), `PORT`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `WORKOUT_DB_SCHEMA`, `LOG_LEVEL`, `BODY_LIMIT`, `THROTTLE_TTL`, `THROTTLE_LIMIT`, `WHITELIST_DOMAINS`. |
| Logging | `nest-winston` 1.9.4 + `winston` 3.11.0 (be-test's `logger.config.ts`). Console transport only: one JSON object per line (`format.timestamp()` + `format.json()`) outside development, be-test's text format in development. Nest's `Logger` delegates to it (`app.useLogger`). One line per request (`message: 'request completed'`, `requestId`, `method`, `path` (never the query string, which can carry filter values), `statusCode`, `durationMs`, `userId` when the path has `/users/:userId`). In development, be-test's text format appends these fields as JSON. Request bodies and headers are never logged. `LOG_LEVEL` uses winston levels plus `silent` (FR47, NFR23–NFR25). |
| Request ID | `requestLoggerMiddleware` (first Express middleware): incoming `x-request-id` (reused only if ≤ 128 chars) or `randomUUID()`, stored in `res.locals.requestId`, echoed in the `x-request-id` response header, logged in the request line and used by the error filter (NFR24). |
| Bootstrap order | One `configureApp(app)` in `src/shared/config/app-setup.config.ts`, shared by `main.ts` and `TestHelper`. App created with `{ bufferLogs: true, bodyParser: false }`. Order: `useLogger(winston)` → `requestLoggerMiddleware` → helmet → compression → `useBodyParser('json', { limit: BODY_LIMIT })` → CORS → global `ValidationPipe` → `api/v1` prefix → Swagger → shutdown hooks. The request-ID middleware runs first so body-parser (400/413) and CORS (403) rejections carry the ID and get a log line. |
| Graceful shutdown | `app.enableShutdownHooks()`; Docker `stop_grace_period` (NFR14). |
| Testing infra | Jest 29.7 + ts-jest 29.1 + Supertest 6.3 (be-test pins); e2e via `@testcontainers/postgresql` 12.2.2 (Jest global setup starts `postgres:18-alpine`, app init applies migrations; tables truncated by each suite, so suites that need exercise metadata insert their own fixture rows); throttler limit raised in the harness. `npm test` runs unit + e2e (FR52, NFR28). |
| CI | GitHub Actions on push/PR: `npm ci` → lint → type-check → unit → e2e (Testcontainers on the runner's Docker). |
| Benchmark | `scripts/benchmark.ts`: dependency-free; N requests per scenario via `fetch`; p50/p95 from `performance.now()`; prints a Markdown table for the README (NFR6). |
| Scaling | Stateless API (no pagination state) → horizontal scaling without code changes (documented only). |

### Decision Impact Analysis

**Implementation Sequence:**
1. Scaffold + post-scaffold alignment (starter story), env validation, winston logging + request ID, error envelope/filter, throttler, CORS, helmet, Swagger, health.
2. Docker Compose + Dockerfile; TypeORM DataSource with `migrationsRun`; Testcontainers harness; CI workflow.
3. Units module (registry + `UnitConversionService` + `@IsSupportedUnit()`) with unit tests.
4. Exercise metadata module (entities, generated migration, repository, `resolveMetadata`) + catalog seed script and data files in `src/scripts/`.
5. Workout logging (entities, generated migration, repository, bulk transactional create, date rule, normalization).
6. Workout history (filters, page-number pagination with total, unit conversion on read, empty result).
7. Personal records (SQL aggregation, tie-break, range + comparison, empty-range handling).
8. Performance seed + benchmark; concurrency e2e test; README + AI_WORKFLOW.md.

**Cross-Component Dependencies:**
- The unit registry feeds DTO validation, write normalization, read conversion, PR responses and Swagger — build it before any endpoint.
- The error envelope and `ErrorCodeEnum` must exist before the first endpoint so every story uses them.
- The exercise-name normalization function is shared by logging (write), PR lookup (exact) and history (partial), and must be identical in the seed for `exercise.normalizedName`.
- The shared DataSource options (incl. `migrationsRun`) are used by the app, seed scripts, the TypeORM CLI and the Testcontainers harness.
- The request ID from the first-position request-logger middleware (`res.locals.requestId`) is consumed by the error filter and response header.
- History ordering `(workoutDate DESC, id DESC)` depends on UUID v7 and on the history index; changing either breaks page stability and deep-page performance.

## Implementation Patterns & Consistency Rules

### Pattern Categories Defined

**Critical conflict points identified:** 14 — DB naming, index naming, file naming, class naming, test location, repository shape, transaction ownership, numeric/date mapping, response mapping, config access, JSON formats, null handling, error raising, logging.

CLAUDE.md rules (types/interfaces, lodash, `.reduce`/`.map`, params objects > 4 args, caller-first ordering, boolean predicates, helper placement, repositories, migrations) are **binding and not repeated here**; this section adds only what CLAUDE.md leaves open.

### Naming Patterns

**Database Naming Conventions:**
- Tables: singular `snake_case` — `workout_entry`, `workout_set`, `exercise`, `muscle_group`, `exercise_muscle_group`.
- Columns: `camelCase`, quoted (TypeORM default, no custom naming strategy) — `"userId"`, `"workoutDate"`, `"weightKg"`, `"createdAt"`. Matches the CLAUDE.md migration example.
- Foreign keys: `<relation>Id` — `"entryId"`, `"exerciseId"`.
- Constraint/index names: explicit, `<TYPE>_<table>_<columns>` — `PK_workout_entry_id`, `FK_workout_set_entryId`, `IDX_workout_entry_userId_workoutDate_id`, `UQ_exercise_normalizedName` — set via `@Index('…')` / `primaryKeyConstraintName` / `foreignKeyConstraintName`, so generated migrations are readable and diffs stable (matches the CLAUDE.md `PK_category_code` example).

**API Naming Conventions:**
- Paths: plural, kebab-case resources — `/users/:userId/workouts`, `/users/:userId/personal-records`.
- Route params: `camelCase` (`:userId`). Query params: `camelCase` (`muscleGroup`, `compareFrom`, `compareTo`).
- Headers: `x-request-id` only (lowercase on the wire).
- Muscle-group values and unit codes: lowercase snake (`shoulders`, `upper_back`, `kg`, `lb`).

**Code Naming Conventions:**
- Files: kebab-case + role suffix — `workout-entry.entity.ts`, `workout-entry.repository.ts`, `workout.service.ts`, `workout.controller.ts`, `create-workout.dto.ts`, `workout-entry-response.dto.ts`, `workout-entry-response.mapper.ts`, `error-code.enum.ts`, `history-filter.type.ts`, `exercise.constant.ts`, `exercise-name.helper.ts`, `workout.module.ts`. Migrations: `<timestamp>-<kebab-name>.ts` (e.g. `1796144632375-create-exercise-and-muscle-group-tables.ts`).
- Classes: PascalCase + role — `WorkoutEntryEntity`, `WorkoutEntryRepository`, `WorkoutService`, `WorkoutController`, `CreateWorkoutDto`, `WorkoutHistoryQueryDto`, `WorkoutEntryResponseDto`, `WorkoutEntryResponseMapper`, `DomainException`, `AllExceptionsFilter`.
- Request DTOs end `…Dto`; response DTOs end `…ResponseDto`; query DTOs end `…QueryDto`.
- Constants: `UPPER_SNAKE_CASE` in `*.constant.ts` — `UNIT_REGISTRY`, `SUPPORTED_UNIT_CODES`.
- Functions/variables: `camelCase`; booleans per CLAUDE.md (`isEmpty`, `hasMore`).

### Structure Patterns

**Project Organization:**
- Feature modules (`be-test` layout): `src/<feature>/{<feature>.module.ts, http/controllers, http/dto, http/mappers, services, repositories, entities, migrations, types, enums, constants, helpers, data, tests}` — create only the folders a feature uses.
- Shared code: `src/shared/` — `config/` (env validation, logger/throttler/CORS/Swagger config), `database/` (shared data-source options, CLI data source), filters, exceptions, enums, helpers, transformers, tests harness. Migrations live in each feature module (`src/<feature>/migrations/`), discovered by glob.
- Type files live only in the module-level `types/` folder (`src/<feature>/types/`, `src/shared/types/`) — never nested in sub-folders such as `config/types/` or `http/types/`. Same for `enums/`.
- Tests live in `src/<feature>/tests/` (not co-located): unit `*.spec.ts`, e2e `*.e2e-spec.ts`. Shared helpers such as `DatabaseTestHelper` are used via `TestHelper.getTestHelperModule`.
- Scripts (`seed-exercises.ts`, `seed-perf.ts`, `benchmark.ts`) in `src/scripts/` so they compile into `dist/scripts/`. A top-level `scripts/` folder would change the build output to `dist/src/…`, and the runtime image has no `ts-node`.
- Script-only code lives with the scripts — `src/scripts/types/`, `src/scripts/data/` (JSON imported directly with a relative path) — so deleting a script removes it completely. Seeding logic never lives in feature services or repositories.

**Layer Responsibilities:**
- **Controller:** route, Swagger decorators, DTO binding, calls one service method, passes the result through a response mapper. No business logic, no unit conversion.
- **Service:** business rules (normalization to kg, date rule, PR comparison/deltas) and **transaction boundaries**; works only in kg and plain types. May inject `DataSource` **solely** to open transactions. No HTTP types, no `QueryBuilder`/SQL/`manager.query`, no `process.env`.
- **Repository:** all DB access for **its own entity only**. Repositories never inject other repositories or services. A read that needs a join (PR aggregation, muscle-group filter) is a QueryBuilder query inside the repository of the entity being returned — `WorkoutSetRepository` for PR rows, `WorkoutEntryRepository` for history. Returns entities or `…Type` rows, never DTOs.
- **Response mapper (`http/mappers`):** entity/type → `…ResponseDto`, unit conversion via `UnitConversionService`, 2-dp rounding. The only place rounding happens.

**Repository Shape:**
- Custom repository classes **extend `Repository<Entity>`** and keep TypeORM's native `(target, manager)` constructor — **never override it**. `manager.withRepository(repo)` rebuilds the repository as `new repo.constructor(repo.target, manager)` (TypeORM 0.3.20 `EntityManager.js:783`), so a `constructor(dataSource: DataSource)` override crashes inside transactions.
- Register each repository with the shared factory helper `provideRepository(RepositoryClass, EntityClass)` from `src/shared/helpers/repository.helper.ts`, which builds `new RepositoryClass(EntityClass, dataSource.manager)`. Built-in methods (`find`, `exists`, `insert`) are available directly and `manager.withRepository(repo)` works inside transactions.

```typescript
// workout.module.ts
providers: [
    provideRepository(WorkoutEntryRepository, WorkoutEntryEntity),
    provideRepository(WorkoutSetRepository, WorkoutSetEntity),
    WorkoutService,
    WorkoutEntryResponseMapper,
    PersonalRecordService,
    PersonalRecordResponseMapper
]
```

**Transactions:**
- Opened in the service with `this.dataSource.transaction(async manager => { … })`. Inside the callback, bind each repository to the transaction with `manager.withRepository(this.<repo>)` and use only those bound instances.
- Repository methods are written transaction-agnostic (they use `this`, which is the bound instance when called via `withRepository`), so the same method works inside and outside a transaction.
- One transaction per use case (e.g. one bulk `logWorkout` call); no nested transactions.

```typescript
// workout.service.ts (shortened)
async logWorkout(params: LogWorkoutParamsType): Promise<WorkoutEntryWithExerciseType[]> {
    // …resolve exercise metadata; reject unknown names…
    const entries = await this.dataSource.transaction(async (manager) => {
        const entryRepository = manager.withRepository(this.workoutEntryRepository);
        const setRepository = manager.withRepository(this.workoutSetRepository);

        const savedEntries = await entryRepository.insertMany(
            params.entries.map((entry) => this.buildEntry(params, entry))
        );
        const savedSets = await setRepository.insertMany(
            savedEntries.flatMap((savedEntry, index) =>
                params.entries[index].sets.map((set) => this.buildSet(savedEntry.id, set))
            )
        );
        const setsByEntryId = groupBy(savedSets, (set) => set.entryId);
        return savedEntries.map((savedEntry) => ({ ...savedEntry, sets: setsByEntryId[savedEntry.id] }));
    });
    // …attach each entry's exercise metadata…
}
```

### Format Patterns

**API Response Formats:**
- Success: always wrapped — `{ data, meta?, pagination? }` (shapes fixed in Core Decisions). No bare arrays.
- Error: always `{ error: { code, message, details, requestId } }`; `details` is `[]` when none, each `{ field, issue, code }`.
- Status codes: `201` create, `200` reads (including empty results), `400/403/404/413/429/500` per the error table. Never `204`; never `404` for an empty result.

**Data Exchange Formats:**
- JSON fields: `camelCase`.
- Calendar dates (`date`, `workoutDate`, `from`, `to`, PR `date`): `YYYY-MM-DD` strings.
- Instants (`createdAt`, `performedAt`): ISO-8601 UTC with `Z` — `2026-11-24T14:30:00.000Z`.
- Weights/volumes/e1RM: JSON numbers rounded to 2 dp; percentages rounded to 2 dp; reps integers.
- Nulls: nullable fields are always present as `null` (e.g. PR record `null`); optional fields (PR `meta.message`, `displayWeight`/`displayUnit`) are omitted when not applicable.

**Persistence ↔ Code Mapping (mandatory):**
- `numeric` columns use a shared `NumericColumnTransformer` (`src/shared/transformers`) → JS `number`. Never `parseFloat` ad hoc.
- `date` columns stay `string` (`YYYY-MM-DD`) in entities and types; never wrap in `new Date()` (timezone shift).
- `timestamptz` columns map to `Date`; serialize with `.toISOString()`.
- Exercise names are normalized only via `normalizeExerciseName()` in `src/exercise/helpers/exercise-name.helper.ts` (shared by logging, PRs, history, seed).

**Typed config classes:**
- class-validator/class-transformer classes that rely on implicit conversion declare explicit property types (`PORT: number = 3000`) so `design:type` metadata is emitted.

**Configuration Access:**
- Inject `ConfigService<EnvironmentVariablesValidation, true>` and read typed keys. `process.env` is read only in `src/shared/validations` env validation, `src/shared/database` data-source options, and each migration's `schema` constant.

### Communication Patterns

**Event System Patterns:** N/A — no events or message bus in v1.

**State Management Patterns:** N/A — stateless request/response; no in-process caches or singletons holding request data.

**Logging Patterns:**
- Use Nest's `Logger` with context = class name (`private readonly logger = new Logger(WorkoutService.name)`); it delegates to the winston logger set by `configureApp()`. No `console.*`.
- Levels: `error` — unhandled/5xx (logged once, in `AllExceptionsFilter`, with stack); `warn` — notable recoverable conditions; `info` — automatic request log only; `debug` — query timings and diagnostics.
- Log structured fields, not interpolated strings: `this.logger.log({ message: 'Workout logged', userId, entryCount })` (nest-winston spreads the object into the JSON line). Never log request bodies or secrets.

### Process Patterns

**Error Handling Patterns:**
- Validation errors come only from DTOs + `ValidationPipe`; services assume valid input.
- Domain errors are raised only as `throw new DomainException(ErrorCodeEnum.X, message, details?)` — never `throw new BadRequestException(...)` or raw `Error` for expected cases.
- Only `AllExceptionsFilter` builds error responses; controllers never catch-and-format.
- No `try/catch` that swallows errors; catch only to convert to a `DomainException` (e.g. a known database error → a domain code).
- User-facing messages: one sentence, no internals; supported units listed from the registry.

**Validation Timing:**
- Shape/format/range at the DTO boundary (class-validator, `@Type()` for nested arrays, `@ValidateNested({ each: true })`).
- Cross-field rules (`from ≤ to`, compare range pairs) via property validators (`IsOnOrBefore`, `ValidateIf`) on the query DTOs.
- Business invariants (none beyond the above in v1) in services.

**Loading State Patterns:** N/A (no UI).

**Retry Patterns:** No automatic retries in the API; client retries may duplicate entries (accepted in v1, idempotency deferred).

### Enforcement Guidelines

**All AI Agents MUST:**
- Follow CLAUDE.md and this section; when they conflict, CLAUDE.md wins and the conflict is reported.
- Keep SQL/QueryBuilder inside repositories and rounding inside response mappers.
- Open transactions only in services, and use only repositories bound with `withRepository` inside them.
- Use `NumericColumnTransformer`, string `date` columns, and `normalizeExerciseName()` — no ad hoc equivalents.
- Raise expected errors only via `DomainException` + `ErrorCodeEnum`; add new codes to the enum, the Swagger schema and the README table together.
- Read units only from `UNIT_REGISTRY` via `UnitConversionService` — never hardcode `'kg' | 'lb'` outside the registry.
- Generate migrations (never hand-write) into the owning module's `migrations/` folder with a kebab-case name, one module's entity changes per migration, and apply the CLAUDE.md post-generation edits. Check the generated SQL for auto-named constraints (`UQ_<hash>`): TypeORM 0.3.20 ignores the `@Unique` name when it adds a single-column unique to an existing table.
- Add or update tests in the feature's `tests/` folder with every behavior change.

**Pattern Enforcement:**
- Automated: `npm run lint` (ESLint + Prettier), `tsc --noEmit` (strict), `npm test` — all run in CI and must pass.
- Review: `bmad-code-review` on each story checks this section and CLAUDE.md; violations are fixed in the story, not deferred.
- Changes to patterns: update this document first, then the code.

### Pattern Examples

**Good Examples:**

```typescript
// workout-set.entity.ts
@Column({ type: 'numeric', precision: 12, scale: 6, transformer: new NumericColumnTransformer() })
weightKg: number;

@Column({ type: 'date' })
workoutDate: string; // 'YYYY-MM-DD', never Date
```

```typescript
// personal-record.service.ts
if (isNil(current) || isNil(compare)) {
    return { absoluteKg: null, percentage: null };
}
if (compare === 0) {
    return { absoluteKg: current, percentage: null };
}
return { absoluteKg: current - compare, percentage: ((current - compare) / compare) * 100 };
```

```typescript
// workout.controller.ts
@Post()
@HttpCode(HttpStatus.CREATED)
async create(@Param() { userId }: UserParamDto, @Body() dto: CreateWorkoutDto): Promise<CreateWorkoutResponseDto> {
    const entries = await this.workoutService.logWorkout({ userId, ...dto });
    return { data: entries.map((entry) => this.workoutEntryResponseMapper.toResponse(entry)) };
}
```

**Anti-Patterns:**
- `this.dataSource.query('SELECT …')` or `createQueryBuilder()` in a service.
- A repository injecting another repository, or calling `dataSource.transaction` itself.
- A service calling `manager.query(...)`, `manager.createQueryBuilder(...)` or `manager.find(...)` directly; inside a transaction use repositories bound with `withRepository`.
- Calling the injected (unbound) repository inside a transaction callback — the write escapes the transaction.
- `Number(row.weightKg)` / `parseFloat` scattered across services.
- `new Date(entry.workoutDate)` — shifts the day in non-UTC environments.
- `Math.round(x * 100) / 100` in a service or repository.
- `throw new BadRequestException('bad unit')` — bypasses the error code catalog.
- `if (unit === 'lb')` anywhere outside the unit registry.
- `groupBy(sets, 'entryId')` — use `groupBy(sets, set => set.entryId)` (CLAUDE.md).

## Project Structure & Boundaries

### Complete Project Directory Structure

```
workout-logging/
├── README.md                          # (Story 5.2, not built yet) architecture (Mermaid diagram), setup, API, schema, timezone strategy, trade-offs, benchmark table
├── AI_WORKFLOW.md                     # tools, corrections, rejections, prompting strategy
├── CLAUDE.md
├── package.json                       # scripts: build, start, start:dev, start:prod, lint, typecheck, test, test:unit, test:e2e,
│                                      #          migration:generate, migration:run, seed:exercises; seed:perf and benchmark (Story 5.1, not built yet)
├── package-lock.json
├── nest-cli.json                      # keeps be-test's **/*.json asset rule
├── tsconfig.json                      # strict, ~* → src/*
├── tsconfig.build.json
├── jest.json                          # unit: *.spec.ts (be-test)
├── jest-e2e.json                      # e2e: *.e2e-spec.ts, setupFiles: e2e-env, globalSetup/globalTeardown (Testcontainers)
├── .eslintrc.js                       # be-test's ESLint 8 config, verbatim
├── .prettierrc
├── .env.example
├── .gitignore
├── .dockerignore
├── Dockerfile                         # multi-stage, node:26-alpine, non-root
├── docker-compose.yml                 # db (postgres:18-alpine) + api
├── .github/
│   └── workflows/
│       └── ci.yml                     # npm ci → lint → typecheck → test:unit → test:e2e
└── src/
    ├── main.ts                        # NestFactory.create({ bufferLogs, bodyParser: false }) → configureApp(app) → listen(PORT)
    ├── app.module.ts                  # ConfigModule, TypeOrmModule, ThrottlerModule (+APP_GUARD), feature modules, APP_FILTER
    │
    ├── shared/
    │   ├── config/
    │   │   ├── app-setup.config.ts                  # configureApp(app): winston logger, request-ID middleware first, helmet, compression, body limit, CORS,
    │   │   │                                        #   ValidationPipe, prefix api/v1 (exclude health), Swagger, shutdown hooks
    │   │   ├── logger.config.ts                     # be-test winston config (JSON console) + requestLoggerMiddleware, resolveRequestId, extractUserId
    │   │   ├── throttler.config.ts                  # ThrottlerModule.forRootAsync from ConfigService
    │   │   ├── typeorm.config.ts                    # TypeOrmModule.forRootAsync; creates the schema before connecting
    │   │   ├── cors.config.ts                       # origin callback using WHITELIST_DOMAINS → 403 DomainException
    │   │   └── swagger.config.ts                    # DocumentBuilder + error envelope schema
    │   ├── database/
    │   │   ├── data-source-options.ts               # env, schema, entities '**/*.entity.{ts,js}', migrations '**/migrations/*.{ts,js}', migrationsRun: true
    │   │   └── data-source.ts                       # DataSource for the TypeORM CLI
    │   ├── enums/
    │   │   ├── error-code.enum.ts                   # ErrorCodeEnum
    │   │   ├── log-level.enum.ts                    # LogLevelEnum
    │   │   └── node-environment.enum.ts             # NodeEnvironmentEnum
    │   ├── exceptions/
    │   │   └── domain.exception.ts                  # DomainException(code, message, details?)
    │   ├── filters/
    │   │   └── all-exceptions.filter.ts             # single error envelope; logs 5xx with stack
    │   ├── validations/
    │   │   ├── environment-variables.validation.ts  # EnvironmentVariablesValidation class (class-validator) + validate()
    │   │   ├── validation-exception.factory.ts      # flattens ValidationError tree → field paths; UNSUPPORTED_UNIT / INVALID_DATE_RANGE / PAYLOAD_TOO_LARGE rules
    │   │   └── is-on-or-before.validator.ts         # IsOnOrBefore(property): YYYY-MM-DD range check (history, PRs)
    │   ├── transformers/
    │   │   └── numeric-column.transformer.ts        # NumericColumnTransformer
    │   ├── types/
    │   │   ├── error-detail.type.ts                 # { field, issue, code }
    │   │   ├── error-response.type.ts               # { error: { code, message, details, requestId } }
    │   │   └── test-helper-options.type.ts          # TestHelper.initialize options
    │   ├── http/
    │   │   └── dto/
    │   │       ├── user-param.dto.ts                # UserParamDto { @IsUUID() userId }
    │   │       ├── error-response.dto.ts            # Swagger schema for the envelope
    │   │       ├── error-body-response.dto.ts       # nested envelope body
    │   │       └── error-detail-response.dto.ts     # { field, issue, code }
    │   ├── helpers/
    │   │   ├── array.helper.ts                      # convertToRegexWhiteList (ported from be-test)
    │   │   └── repository.helper.ts                 # provideRepository(RepositoryClass, EntityClass) factory provider
    │   └── tests/
    │       ├── test.helper.ts                       # TestHelper (ported; calls configureApp; overrideBuilder + extra controllers)
    │       ├── e2e-env.setup.ts                     # Jest setupFiles: test env vars (silent logs, high throttle limit, 8kb body)
    │       ├── database-test.helper.ts              # truncateAll(), called by each suite
    │       ├── global-setup.ts                      # start PostgreSqlContainer, export DB_* env
    │       ├── global-teardown.ts                   # stop container
    │       └── array.helper.spec.ts
    │
    ├── health/
    │   ├── health.module.ts                         # TerminusModule
    │   ├── http/
    │   │   └── controllers/
    │   │       └── health.controller.ts             # GET /health, @SkipThrottle()
    │   └── tests/
    │       └── health.e2e-spec.ts
    │
    ├── unit/
    │   ├── unit.module.ts                           # exports UnitConversionService
    │   ├── constants/
    │   │   └── unit-registry.constant.ts            # UNIT_REGISTRY { kg: 1, lb: 0.45359237 }, BASE_UNIT_CODE, SUPPORTED_UNIT_CODES
    │   ├── services/
    │   │   └── unit-conversion.service.ts           # toKg, fromKg, isSupported, supportedCodes
    │   ├── validators/
    │   │   └── is-supported-unit.validator.ts       # @IsSupportedUnit() — reads SUPPORTED_UNIT_CODES
    │   └── tests/
    │       ├── unit-conversion.service.spec.ts      # round-trips, precision ≤ 0.001 kg, unknown unit
    │       ├── is-supported-unit.validator.spec.ts
    │       └── unit-registry-extension.spec.ts      # jest.mock adds `stone` to the registry only
    │
    ├── exercise/
    │   ├── exercise.module.ts                       # provideRepository(ExerciseRepository, ExerciseEntity); exports ExerciseService
    │   ├── entities/
    │   │   ├── exercise.entity.ts                   # ExerciseEntity (id, name, normalizedName UQ)
    │   │   ├── muscle-group.entity.ts               # MuscleGroupEntity (id, code UQ)
    │   │   └── exercise-muscle-group.entity.ts      # ExerciseMuscleGroupEntity (exerciseId, muscleGroupId)
    │   ├── migrations/
    │   │   └── <ts>-create-exercise-and-muscle-group-tables.ts  # generated; schema constant; name property removed
    │   ├── repositories/
    │   │   └── exercise.repository.ts               # findByNormalizedNames (with muscle groups)
    │   ├── services/
    │   │   └── exercise.service.ts                  # resolveMetadata(normalizedNames) → Map<normalizedName, { name, muscleGroups (codes) }>
    │   ├── helpers/
    │   │   └── exercise-name.helper.ts              # normalizeExerciseName() — shared across modules
    │   ├── types/
    │   │   └── exercise-metadata.type.ts            # { name, muscleGroups }
    │   └── tests/
    │       ├── exercise-name.helper.spec.ts
    │       └── exercise.e2e-spec.ts                 # migration applied on boot; resolveMetadata
    │
    ├── workout/
    │   ├── workout.module.ts                        # imports Unit, Exercise; exports nothing
    │   ├── http/
    │   │   ├── controllers/
    │   │   │   ├── workout.controller.ts            # POST/GET /users/:userId/workouts
    │   │   │   └── personal-record.controller.ts    # GET /users/:userId/personal-records
    │   │   ├── dto/
    │   │   │   ├── create-workout.dto.ts            # date, timezone? (@IsTimeZone), entries[] (max MAX_ENTRIES_PER_REQUEST)
    │   │   │   ├── create-workout-entry.dto.ts      # exerciseName, date?, sets[]
    │   │   │   ├── create-workout-set.dto.ts        # reps ≥ 1 int, weight ≥ 0, @IsSupportedUnit() unit
    │   │   │   ├── workout-history-query.dto.ts     # exercise?, from?, to?, muscleGroup?, unit?, page?, limit?
    │   │   │   ├── create-workout-response.dto.ts
    │   │   │   ├── workout-entry-response.dto.ts
    │   │   │   ├── workout-exercise-response.dto.ts
    │   │   │   ├── workout-set-response.dto.ts
    │   │   │   ├── workout-history-pagination-response.dto.ts # page, limit, total, totalPages, hasMore
    │   │   │   ├── workout-history-response.dto.ts  # data, pagination
    │   │   │   ├── personal-record-query.dto.ts     # exercise, unit?, from?, to?, compareFrom?, compareTo?
    │   │   │   └── personal-record-*response.dto.ts # data, meta and their nested shapes (one class per file)
    │   │   └── mappers/
    │   │       ├── workout-entry-response.mapper.ts # unit conversion + 2-dp rounding
    │   │       └── personal-record-response.mapper.ts # unit conversion + 2-dp rounding, empty-range message
    │   ├── constants/
    │   │   └── workout.constant.ts                  # date patterns, request and page limits
    │   ├── enums/
    │   │   └── personal-record-metric.enum.ts       # MAX_WEIGHT, MAX_VOLUME, BEST_ESTIMATED_1RM
    │   ├── entities/
    │   │   ├── workout-entry.entity.ts
    │   │   └── workout-set.entity.ts
    │   ├── migrations/
    │   │   ├── <ts>-create-workout-entry-table.ts   # generated; schema constant; name property removed
    │   │   └── <ts>-create-workout-set-table.ts     # generated; schema constant; name property removed
    │   ├── repositories/
    │   │   ├── workout-entry.repository.ts          # insertMany, findHistoryPage (filters + OFFSET + count, escapeLike private)
    │   │   └── workout-set.repository.ts            # insertMany, findByEntryIds, findPersonalRecordRows (PR aggregation)
    │   ├── services/
    │   │   ├── workout.service.ts                   # logWorkout (transaction, private date rule, kg normalization), getHistory
    │   │   └── personal-record.service.ts           # per-range records, comparison deltas (abs + %), empty handling
    │   ├── types/
    │   │   ├── log-workout-params.type.ts
    │   │   ├── history-filter.type.ts
    │   │   ├── get-history-params.type.ts           # service input: filters + page, limit
    │   │   ├── history-page.type.ts                 # { entries, total }
    │   │   ├── workout-entry-with-exercise.type.ts  # { entry, exercise }
    │   │   ├── personal-record-filter.type.ts       # userId, exerciseName, from?, to?
    │   │   ├── personal-record-row.type.ts          # raw aggregation row returned by WorkoutSetRepository
    │   │   ├── get-personal-records-params.type.ts  # service input
    │   │   ├── personal-record-set.type.ts          # three metrics for one range
    │   │   ├── personal-record-range.type.ts
    │   │   ├── personal-record-delta.type.ts
    │   │   ├── personal-record-comparison.type.ts
    │   │   └── personal-record-result.type.ts       # { current, comparison? }
    │   └── tests/
    │       ├── workout.service.spec.ts              # date rule (midnight/offset/IANA), normalization
    │       ├── create-workout.e2e-spec.ts           # happy path, atomicity, every validation code, 413 limits
    │       ├── workout-history.e2e-spec.ts          # filters, combos, unit param, page walk, past the end, empty
    │       ├── workout-concurrency.e2e-spec.ts      # ≥10 parallel same user+exercise
    │       ├── personal-record.service.spec.ts      # deltas, percentages, mapper conversion and rounding
    │       └── personal-record.e2e-spec.ts          # formulas, ties, mixed units, ranges, comparison, every error code
    │
    └── scripts/
        ├── seed-exercises.ts                        # seedExercises(): inserts the catalog only into an empty DB; bootstrap() under require.main
        ├── seed-perf.ts                             # (Story 5.1, not built yet) app context → ≥50k entries for one user + background users
        ├── benchmark.ts                             # (Story 5.1, not built yet) fetch-based p50/p95 per scenario → Markdown table
        ├── data/
        │   ├── muscle-groups.json                   # initial muscle-group codes
        │   └── exercises.json                       # initial exercises → muscle-group codes
        └── types/
            └── exercise-definition.type.ts          # exercises.json row shape
```

### Architectural Boundaries

**API Boundaries:**
- External surface (only): `POST`/`GET /api/v1/users/:userId/workouts`, `GET /api/v1/users/:userId/personal-records`, `GET /health`, `GET /api/docs`.
- Edge pipeline order per request: request-ID + request-log middleware → helmet/compression → body-size limit → CORS → `ThrottlerGuard` → `ValidationPipe` → controller → (any throw) → `AllExceptionsFilter`.
- No auth boundary in v1; `userId` is a validated UUID path param.

**Component (Module) Boundaries:**

```
WorkoutModule ──► UnitModule
      └─► ExerciseModule
HealthModule (Terminus) — independent
shared/ — imported by everyone; imports no feature module (entities and migrations are discovered by glob)
```

- `UnitModule` and `ExerciseModule` depend on nothing feature-level.
- `WorkoutModule` exports nothing. It also holds personal records, which have no tables of their own and read only workout sets.
- No circular module imports; no `forwardRef`.

**Service Boundaries:**
- Services call other modules only through their exported services (`UnitConversionService`, `ExerciseService`) — never through another module's repository.
- Services own transactions (`DataSource.transaction` + `withRepository`); repositories never call each other.
- Response mappers are the only HTTP-layer components that call `UnitConversionService` for display conversion.

**Data Boundaries:**
- Each module owns its tables, entities **and migrations**: `exercise`, `muscle_group`, `exercise_muscle_group` → `src/exercise/migrations/`; `workout_entry`, `workout_set` → `src/workout/migrations/`. TypeORM orders execution by the class-name timestamp.
- Generation: change one module's entities → `npm run migration:generate -- src/<feature>/migrations/<kebab-name>` → CLAUDE.md post-generation edits. Never mix two modules' changes in one migration.
- Cross-module reads happen in SQL joins inside the owning repository (`WorkoutEntryRepository` joins exercise tables for the muscle-group filter by `exerciseName = normalizedName`). `workout_entry.exerciseName` has an FK to `exercise.normalizedName`, the only FK across the two modules' tables.
- The exercise catalog (`exercise`, `muscle_group`, `exercise_muscle_group`) is owned by the database. The seed only fills an empty catalog. Managing it later through an admin API/UI means adding write methods to `ExerciseService`/`ExerciseRepository`; renaming an exercise must keep its `normalizedName`, because workouts reference it by FK (or an alias table is needed). An exercise that has workouts cannot be deleted.
- No caching layer; no external data sources.
- Glob loading of `.ts` entities/migrations under ts-jest works: in a CommonJS package TypeORM 0.3 `require`s glob matches, and `health.e2e-spec.ts` asserts that migrations ran. Fallback: explicit entity/migration lists in the data-source options.

### Requirements to Structure Mapping

| FR Group | Location |
|---|---|
| Workout Logging (FR1–FR9) | `workout/http/dto/create-workout*.dto.ts`, `workout/services/workout.service.ts`, `workout/repositories/*`, `exercise/helpers/exercise-name.helper.ts`; tests: `create-workout.e2e-spec.ts`, `workout-concurrency.e2e-spec.ts` |
| Workout History (FR10–FR18) | `workout/http/dto/workout-history-query.dto.ts`, `workout.service.ts#getHistory`, `workout-entry.repository.ts#findHistoryPage`, `workout-entry-response.mapper.ts`; tests: `workout-history.e2e-spec.ts` |
| Personal Records (FR19–FR29) | `workout/**/personal-record*`, `workout/repositories/workout-set.repository.ts#findPersonalRecordRows`; tests: `personal-record.service.spec.ts`, `personal-record.e2e-spec.ts` |
| Units & Exercise Metadata (FR30–FR33) | `unit/**`, `exercise/**`, `scripts/seed-exercises.ts` + `scripts/data/*.json` |
| Validation & Error Handling (FR34–FR40) | `shared/validations`, `shared/filters`, `shared/exceptions`, `shared/enums`, `unit/validators`; tests: per-endpoint e2e |
| Time & Dates (FR41–FR43) | `create-workout.dto.ts` (`@IsTimeZone()`, date/timestamp format), private date rule in `workout.service.ts`, `workoutDate`/`performedAt` columns |
| Operations & DX (FR44–FR49) | `Dockerfile`, `docker-compose.yml`, `shared/config/**`, `shared/database/**`, `<feature>/migrations/**`, `health/**`, `scripts/seed-*.ts` |
| Submission Deliverables (FR50–FR52) | `README.md`, `AI_WORKFLOW.md`, `package.json#test`, `.github/workflows/ci.yml`, `scripts/benchmark.ts` |

**Cross-Cutting Concerns:**

| Concern | Location |
|---|---|
| Unit registry | `unit/constants/unit-registry.constant.ts` (sole definition) |
| Error contract | `shared/enums/error-code.enum.ts`, `shared/exceptions`, `shared/filters`, `shared/validations`, `shared/http/dto/error-response.dto.ts` |
| Request ID + logging | `shared/config/logger.config.ts` (nest-winston + `requestLoggerMiddleware`), consumed by `shared/filters/all-exceptions.filter.ts` |
| Rate limiting / CORS | `shared/config/throttler.config.ts`, `shared/config/cors.config.ts`, `shared/helpers/array.helper.ts` |
| Exercise name normalization | `exercise/helpers/exercise-name.helper.ts` |
| Numeric mapping | `shared/transformers/numeric-column.transformer.ts` |
| Configuration | `shared/validations/environment-variables.validation.ts`, `shared/database/data-source-options.ts` |
| Test harness | `shared/tests/*` |

### Integration Points

**Internal Communication:** synchronous in-process calls via Nest DI only (controller → service → repository / exported service). No events, queues or HTTP calls between modules.

**External Integrations:** PostgreSQL only (via TypeORM `pg` driver). No third-party services.

**Data Flow:**

- **Log workout:** request → DTO validation (units via registry, sizes, dates) → `WorkoutService.logWorkout` normalizes exercise names → `ExerciseService.resolveMetadata(normalizedNames)` (unknown name → `400 VALIDATION_ERROR`) → resolves `workoutDate`, `weightKg` → one transaction: `WorkoutEntryRepository.insertMany` → `WorkoutSetRepository.insertMany` → `WorkoutEntryResponseMapper` (original unit, 2 dp) → `201`.
- **History:** query DTO (range check, unit, page, limit) → `WorkoutService.getHistory` → `WorkoutEntryRepository.findHistoryPage` (filters + `OFFSET`/`LIMIT` + `COUNT` → entries and `total`) → `WorkoutSetRepository.findByEntryIds` → `ExerciseService.resolveMetadata` → mapper (requested or original unit) → controller builds `totalPages`/`hasMore` → `200` (empty → `data: []`, `total: 0`).
- **Personal records:** query DTO → `PersonalRecordService` → `WorkoutSetRepository.findPersonalRecordRows` once per range (kg, DB-side top-1 per metric) → deltas computed in service (kg) → mapper (requested unit, 2 dp) → `200` (empty range → `null` + `meta.message`).

### File Organization Patterns

**Configuration Files:** root holds tool configs (`tsconfig*`, `jest*.json`, `.eslintrc.js`, `.prettierrc`, `nest-cli.json`, Docker files, `.env.example`); runtime config code lives in `src/shared/config/`; DB wiring in `src/shared/database/`; migrations in each owning feature module.

**Source Organization:** one Nest module per feature (`unit`, `exercise`, `workout`, `health`) with the `be-test` sub-layout plus `migrations/` where the module owns tables; cross-cutting code only in `src/shared/`; one type/enum/interface per file in the module-level `types/`/`enums/` folder (CLAUDE.md).

**Test Organization:** per-feature `tests/` folders; unit `*.spec.ts` (no DB), e2e `*.e2e-spec.ts` (real Postgres via Testcontainers, booted through `TestHelper`); shared harness in `src/shared/tests/`.

**Asset Organization:** the only data assets are the seed files in `src/scripts/data/`, imported by the seed script and emitted to `dist/scripts/data/` by the build.

### Development Workflow Integration

**Development Server Structure:** `docker compose up db` + `npm run start:dev` (watch, human-readable winston console); migrations apply on boot; `npm run seed:exercises` fills an empty catalog (re-runs are no-ops).

**Build Process Structure:** `nest build` → `dist/` (incl. `dist/scripts/*` and `dist/scripts/data/*.json`); `npm run lint`, `npm run typecheck`, `npm test` gate CI.

**Deployment Structure:** `docker compose up` builds the multi-stage image and runs `sh -c 'node dist/scripts/seed-exercises.js && exec node dist/main.js'`; the seed's app context applies pending migrations first and seeds only an empty catalog; `seed:perf` and `benchmark` are run manually against the running stack.

## Architecture Validation Results

### Coherence Validation ✅

**Decision Compatibility:** Node 26 / TS 5.1.3 / Nest 10.0.0 / TypeORM 0.3.20 / PG 18 are compatible via peer ranges (`@nestjs/typeorm` 10.0.2 → `typeorm ^0.3`, `@nestjs/terminus` 10.2.3, `nest-winston` 1.9.4 and `@nestjs/config` 3.2.0 accept Nest 10). All packages are CommonJS, so Jest needs no flags. TypeORM 0.3 provides `EntityManager.withRepository()` and honors `migrationsRun`. PG 18 native `uuidv7()` supports the UUID v7 PK decision. Accepted trade-off: the pinned versions are no longer patched.

**Pattern Consistency:** Patterns implement the decisions: single-entity repositories + service-owned transactions (`withRepository`) fit the bulk-insert atomicity decision; `NumericColumnTransformer` + string `date` columns enforce the precision and timezone decisions; the unit registry rule backs NFR19; naming follows CLAUDE.md (suffixes, one type per file, explicit constraint names matching its migration example).

**Structure Alignment:** Every pattern has a home in the tree (`shared/` for cross-cutting, module-level `types/`/`enums/`, per-module `migrations/`, per-module `tests/`). Module graph is acyclic; `shared/` imports no feature module.

### Requirements Coverage Validation ✅

**Epic/Feature Coverage:** No epics yet; coverage validated against FR groups (see Requirements to Structure Mapping).

**Functional Requirements Coverage:** FR1–FR52 all mapped. Notable: FR9 by insert-only design + concurrency e2e; FR16/FR38 by `page`/`limit` with `total` and bounded DTO validation; FR25 by `ORDER BY metric DESC, workoutDate ASC, id ASC`; FR31/FR32 by registry + `exercises.json`; FR41–FR43 by `workoutDate`/`performedAt` + private date rule; FR44 by compose + `migrationsRun`; FR52 by `npm test` (Testcontainers).

**Non-Functional Requirements Coverage:** NFR1–NFR6 by indexes, index-ordered OFFSET pagination (measured), DB-side PR aggregation, seed + benchmark; NFR7–NFR8 by stateless design (throttler caveat below); NFR9–NFR14 by transactions, `numeric` storage, exact factor, migrations on boot, shutdown hooks; NFR15–NFR18 by bound params + LIKE escaping, body limit, error filter, env secrets; NFR19–NFR22 by registry, data-driven mapping, layering, strict TS; NFR23–NFR25 by nest-winston JSON console + request-ID middleware; NFR26–NFR28 by unit + Testcontainers e2e and deterministic harness; NFR29 by the global `ThrottlerGuard` + CORS whitelist with envelope mapping (no e2e tests since the 1-1 review).

### Implementation Readiness Validation ✅

**Decision Completeness:** All critical decisions recorded with verified versions and rationale; deferred items listed with triggers.

**Structure Completeness:** Full file-level tree, module boundaries, data ownership and FR mapping defined.

**Pattern Completeness:** 14 conflict points addressed with good/anti-pattern examples; enforcement via lint, type-check, tests, CI and per-story code review.

### Gap Analysis Results

**Critical:** none.

**Important (resolved below):**
1. PRD/architecture drift — throttler, CORS whitelist, `RATE_LIMITED` (429) and `CORS_ORIGIN_NOT_ALLOWED` (403) were not in the PRD.
2. `AllExceptionsFilter` mapping for non-domain errors (malformed JSON, body-parser limit, unknown route, throttler, CORS) was not specified.
3. `userId` in request logs (FR47) depends on whether `req.params` is populated when the request line is logged.
4. PR comparison semantics (delta direction, percentage when the baseline is null/0) not specified.
5. Throttler uses in-memory storage → limits are per instance, a nuance against NFR8.

**Minor (resolved below):**
6. Normalization of history query inputs (`exercise`, `muscleGroup`) not stated.
7. ~~Cursor is not bound to the filter set.~~ Superseded: no cursor since the 2026-12-02 switch to page numbers.
8. Glob loading of `.ts` entities/migrations under ts-jest — low risk (CommonJS `require`); keep the e2e assertion.

### Validation Issues Addressed

1. **PRD drift:** PRD updated to match — *Rate Limits* and new *CORS* subsections, error-table rows for `403 CORS_ORIGIN_NOT_ALLOWED` and `429 RATE_LIMITED`, and NFR29.
2. **Filter mapping (non-`DomainException` errors):** Nest forwards Express middleware errors (body-parser, CORS callback) to global filters, so one filter handles all. Nest 10 wraps only body-parser's `SyntaxError` (→ `BadRequestException`); its other rejections (413 `entity.too.large`, 415 `encoding.unsupported` / `charset.unsupported`) reach the filter as `http-errors` objects, whose `status` is trusted only when `expose === true`; an exposed 4xx without its own code maps to `400 VALIDATION_ERROR`. Map by status: `400` (incl. malformed JSON `entity.parse.failed`) → `VALIDATION_ERROR`; `403` from CORS → `CORS_ORIGIN_NOT_ALLOWED`; `404` → `NOT_FOUND`; `413` (`entity.too.large`) → `PAYLOAD_TOO_LARGE`; `429` (`ThrottlerException`) → `RATE_LIMITED`; any other/unknown → `500 INTERNAL_ERROR`. No dedicated test covers these mappings: `error-envelope.e2e-spec.ts` was removed in the 1-1 review.
3. **`userId` in logs:** `extractUserId` reads `req.params.userId` when the response finishes and falls back to matching `/users/<uuid>` in `req.originalUrl`. No test covers it since the 1-1 review.
4. **PR comparison:** `comparison = { range: { from, to }, records, delta }` where `delta[metric] = { absolute: current − compare, percentage: (current − compare) / compare × 100 }`, both in the response unit, rounded to 2 dp; `percentage` is `null` when the compare value is `null` or `0`; `absolute` is `null` when either side is `null`. When `compareFrom`/`compareTo` are omitted, `comparison` is absent. Both compare params must be supplied together (`VALIDATION_ERROR` otherwise).
5. **Throttler storage:** in-memory (default) for v1; limits apply per instance. Documented in README; scale-up path is `@nestjs/throttler` Redis storage.
6. **History inputs:** `exercise` goes through `normalizeExerciseName()` then LIKE-escaping before `ILIKE`; `muscleGroup` is lowercased and trimmed; unknown muscle group → empty result with `total: 0` (not an error).
7. ~~**Cursor scope:** cursor encodes position only; reusing it with different filters returns a valid page for the new filters. Accepted and documented; binding a filter hash is a scale-up option.~~ *Superseded by 10.*
8. **Glob loading:** keep the "migrations applied" assertion in the e2e harness; fallback remains explicit entity/migration lists.
9. **Stack change (Story 1.1, 2026-11-30):** the Nest 12 CLI generated an ESM-only project that needed Jest ESM workarounds. The author switched to NestJS 10 with be-test's exact pins and its winston logger (JSON console), and Story 1.1 was reworked.
10. **Pagination switched to page numbers (Story 3.1, 2026-12-02, author decision):** history uses `page` + `limit` with `OFFSET` and a `total` count instead of HMAC-signed keyset cursors, so clients get numbered pages and can jump or go back. `HistoryCursorService`, `CURSOR_SECRET` and `INVALID_CURSOR` were removed; `page` is capped at `MAX_HISTORY_PAGE` (100,000) so a huge `OFFSET` can't reach Postgres and turn into a `500`. Measured on PostgreSQL 18 at 50k entries/user, page size 100 (DB execution time): last page via `OFFSET 49900` ≈ 8.6 ms (keyset ≈ 0.26 ms); `COUNT(DISTINCT id)` ≈ 12 ms; `exercise=press` page ≈ 81 ms + count ≈ 78 ms. The worst filtered request stays well under NFR1's 300 ms. Trade-offs: deep pages cost more than shallow ones, so NFR4's 20% page-N/page-1 bound is not guaranteed as data grows; entries written while a client pages can shift a page (a duplicate or a skip). Keyset pagination is the scale-up path.
11. **History response has no `meta` (Story 3.1, 2026-12-02, author decision):** `meta.unit` duplicated each set's `displayUnit`, and `total: 0` already signals "nothing matched", so FR18 is met by `200` + `data: []` + `total: 0`. PR responses keep `meta: { unit, message? }`.

### Architecture Completeness Checklist

**Requirements Analysis**

- [x] Project context thoroughly analyzed
- [x] Scale and complexity assessed
- [x] Technical constraints identified
- [x] Cross-cutting concerns mapped

**Architectural Decisions**

- [x] Critical decisions documented with versions
- [x] Technology stack fully specified
- [x] Integration patterns defined
- [x] Performance considerations addressed

**Implementation Patterns**

- [x] Naming conventions established
- [x] Structure patterns defined
- [x] Communication patterns specified
- [x] Process patterns documented

**Project Structure**

- [x] Complete directory structure defined
- [x] Component boundaries established
- [x] Integration points mapped
- [x] Requirements to structure mapping complete

### Architecture Readiness Assessment

**Overall Status:** READY FOR IMPLEMENTATION

**Confidence Level:** High — small surface, versions verified against the registry and package source, every FR/NFR mapped; `userId` logging uses params with a URL fallback (no test since the 1-1 review). Glob loading under ts-jest has a test assertion and a fallback.

**Key Strengths:**
- Correctness by construction: normalize on write, aggregate in SQL, convert/round only in mappers.
- Concurrency solved by design (insert-only + per-request transaction), not by locking.
- Indexed history pages and PR queries targeted at the 50k/user benchmark.
- Extensibility is demonstrable by diff: new unit = registry entry; new mapping = JSON row.
- Tight consistency rules (CLAUDE.md + patterns) with anti-pattern examples for AI agents.

**Areas for Future Enhancement:** auth + coach/client authorization; Redis throttler storage; `pg_trgm` if partial-name search degrades; precomputed PR tables/caching; idempotency keys; migrations as a separate deploy job; keyset pagination if deep OFFSET pages degrade.

### Implementation Handoff

**AI Agent Guidelines:**

- Follow all architectural decisions exactly as documented
- Use implementation patterns consistently across all components
- Respect project structure and boundaries
- Refer to this document for all architectural questions

**First Implementation Priority:**

Port be-test (NestJS 10, exact pins) as described in *Selected Starter*: `package.json` pins, `npm install`, then tooling, logger, throttler, CORS and the `shared/` layout.
