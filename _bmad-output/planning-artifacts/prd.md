---
stepsCompleted:
  - step-01-init
  - step-02-discovery
  - step-02b-vision
  - step-02c-executive-summary
  - step-03-success
  - step-04-journeys
  - step-05-domain
  - step-06-innovation
  - step-07-project-type
  - step-08-scoping
  - step-09-functional
  - step-10-nonfunctional
  - step-11-polish
  - step-12-complete
inputDocuments:
  - '/Users/khangle/Downloads/Everfit_Test for Backend Engineer.pdf'
documentCounts:
  briefs: 1
  research: 0
  brainstorming: 0
  projectDocs: 0
workflowType: 'prd'
releaseMode: single-release
classification:
  projectType: api_backend
  domain: general (fitness coaching / workout tracking)
  complexity: low (domain) / medium (technical)
  projectContext: greenfield
  audience: product users (coaches, clients) + Everfit reviewers
  scope: brief scope only, no stretch features
  techConstraints: NestJS + PostgreSQL
---

# Product Requirements Document - workout-logging

**Author:** Khangle
**Date:** 2026-11-30

## Executive Summary

The Workout Logging API is a headless REST service for the Everfit coaching platform that records client strength-training sessions and turns them into reliable progress metrics for coaches. Coaches (and client apps acting on their behalf) log workouts — one or many exercises per request, each with sets of reps and weight in kg or lb — and query a client's history and personal records (PRs).

**Target users:**
- **Coaches** — need an accurate, filterable view of each client's training history and objective evidence of progress (PRs, period-over-period comparison) to adjust programs.
- **Clients** (via client apps) — log sets in their preferred unit and see their achievements.
- **Everfit engineering reviewers** (submission stakeholder) — evaluate system design, API design, code architecture, error handling, testing, production readiness, and AI-first workflow.

**Problem:** Raw workout logs are noisy — mixed units, inconsistent exercise naming, timezone ambiguity, concurrent submissions, and histories that grow to tens of thousands of entries per user. Without normalization and efficient aggregation, PRs are wrong or slow, and coaches lose trust in the numbers.

**Scope (v1):** Exactly the assignment brief — log workouts (incl. bulk), get history (filters: partial exercise name, date range, muscle group; unit conversion on read; pagination), get PRs (max weight, max volume set, best Epley e1RM, achievement dates, time-range comparison). No authentication; `userId` passed as a parameter.

### What Makes This Special

- **Trustworthy numbers by design:** every set stores the original weight + unit alongside a normalized kg value, so aggregations run on one consistent scale and responses can be returned in any supported unit without lossy round-trips.
- **Progress, not just storage:** PRs carry the date achieved and support time-range comparison ("this month vs last month") — the signal coaches actually act on.
- **Extensible without rewrites:** units are a conversion abstraction (adding `stone` is a registration, not a refactor); exercise → muscle-group mapping is configuration, not business logic.
- **Production-grade at scale:** indexing and query design target p95 < 300 ms for history and PR queries at 50,000+ entries per user; concurrent writes and edge cases are handled deterministically with structured errors.

**Core insight:** The value is not in storing workouts but in deriving correct, comparable progress metrics from messy real-world input. Normalize on write, aggregate in the database, and convert on read.

## Project Classification

| Attribute | Value |
|---|---|
| Project type | `api_backend` — REST API, no UI |
| Domain | General (fitness coaching / workout tracking); no regulatory compliance scope |
| Complexity | Low domain complexity / medium technical complexity (aggregation, unit normalization, timezone, concurrency, 50k+ rows per user) |
| Project context | Greenfield |
| Technical constraints | NestJS (Node.js), PostgreSQL, Docker Compose; no authentication |
| Delivery context | Take-home assignment: GitHub repo with iterative commits, README, AI_WORKFLOW.md |

## Success Criteria

### User Success

- **Coach sees progress at a glance:** a single PR request for a user + exercise returns max weight, max-volume set, and best e1RM — each with the date achieved — and an optional period-over-period comparison, in one round-trip.
- **Logging is frictionless:** a full session (multiple exercises, multiple sets) is logged in one request, in kg or lb, and the response confirms what was stored (original + normalized kg values).
- **History is findable:** coaches can narrow 50,000+ entries by partial exercise name, date range, and muscle group, receive results in their requested unit, and page through them predictably.
- **Failures are understandable:** every rejected request returns a structured error naming the offending field and reason; empty date ranges return an empty result with a message, never an error.

### Business Success

Primary business context is the take-home evaluation; product framing is secondary.

- **Evaluation:** submission demonstrates strength on every criterion in the brief's "What We Evaluate" table — system design, API design, code architecture, problem-solving, error handling, testing, production readiness, AI adoption.
- **AI-first evidence:** AI_WORKFLOW.md contains ≥2 documented cases of wrong/suboptimal AI output with corrections, ≥1 rejected AI suggestion with rationale, and an explicit prompting strategy; git log shows iterative, meaningful commits with visible review/refinement of AI output.
- **Product (Everfit framing):** the API is credible as a drop-in workout tracking backend — extensible (new unit or muscle-group mapping without business-logic changes) and operable (Docker, config, structured logs).

### Technical Success

- **Correctness:** unit conversion and PR calculations (max weight, volume = reps × weight, Epley e1RM = weight × (1 + reps/30)) are covered by unit tests including boundary cases (reps = 1, mixed units, ties).
- **Performance:** history and PR endpoints meet latency targets on a seeded dataset of ≥50,000 entries for a single user, verified by a reproducible seed script and documented measurements.
- **Data integrity:** concurrent writes for the same user + exercise produce no lost or duplicated sets and no corrupted PR results.
- **Extensibility:** adding a new weight unit (e.g., stone) touches only the unit registry/config plus tests — no changes to controllers, services, or queries.
- **Configurability:** exercise → muscle-group mapping is loaded from data/config, not hardcoded in business logic.
- **Operability:** `docker compose up` starts API + PostgreSQL with migrations applied; configuration via environment variables; structured JSON logs with request correlation.
- **Timezone strategy:** UTC storage with a documented approach for client-local dates and its trade-offs.

### Measurable Outcomes

| Outcome | Target |
|---|---|
| History query p95 latency (50k+ entries/user, any filter combination, page size ≤ 100) | < 300 ms on local Docker |
| PR query p95 latency (50k+ entries/user, incl. time-range comparison) | < 300 ms on local Docker |
| Bulk log request (up to 50 exercises) | Atomic: all-or-nothing |
| Validation coverage | 100% of brief edge cases (invalid unit, null date, negative weight/reps, empty sets) return 4xx with structured error |
| Calculation tests | Unit tests for every conversion and PR formula; integration tests for every endpoint |
| Setup | Fresh clone → running API with `docker compose up`, zero manual steps |
| New unit addition | ≤ 1 registry entry + tests, demonstrated in README |
| AI_WORKFLOW.md | ≥ 2 corrections, ≥ 1 rejection, prompting strategy documented |

## Product Scope

Single release (`releaseMode: single-release`): everything in the assignment brief ships; nothing beyond it. The detailed feature set, priorities, and risks are in **Project Scoping**.

### In Scope (This Release)

1. **Log workouts** — `userId`, `date`, `exerciseName`, `sets[{reps, weight, unit}]`; units kg/lb; store original + normalized kg; bulk (multiple exercises per request).
2. **Workout history** — filter by partial exercise name, date range, muscle group (via configurable exercise metadata); return in requested unit; paginated.
3. **Personal records** — per user + exercise: max weight, max-volume set, best Epley e1RM, date achieved for each; time-range comparison (e.g., this month vs last month).
4. **Edge cases** — unit validation, malformed input, empty ranges, timezone strategy, concurrent writes, 50k+ entries/user performance.
5. **Extensibility** — pluggable unit conversion; configurable muscle-group mapping.
6. **Deliverables** — GitHub repo with iterative commits, README (architecture + diagram, setup, API docs, schema & design decisions, trade-offs at scale), AI_WORKFLOW.md.

### Out of Scope (Documented as Scale-Up Path)

Not built in this release; documented in README "what I would change at scale":

- Authentication/authorization (coach ↔ client relationships)
- API endpoints to list or manage the exercise catalog, muscle-group mapping, and supported units
- Additional units (stone) shipped, not just demonstrated as low-cost
- Idempotency keys for safe client retries
- Update/delete of logged entries
- Precomputed/materialized PR tables or caching for very large histories

### Long-Term Vision (Not Planned)

- Real-time PR notifications to coaches when a client sets a record
- Progress analytics: volume trends, e1RM curves, muscle-group load balance
- Integration with Everfit program templates (planned vs actual)

## User Journeys

> This is a headless API. "Users" interact through client applications (coach dashboard, client mobile app) or directly over HTTP. Journeys describe the human goal and the API interactions that serve it.

### Journey 1 — Client logs a session (primary, happy path)

**Persona:** Linh, a client training 4×/week at a commercial gym in Ho Chi Minh City. Her gym's plates are in kg; her home dumbbells are in lb.

- **Opening:** After a Tuesday-evening session (local time 21:30, UTC+7), Linh opens her Everfit app to record bench press (3 sets, kg), dumbbell rows (3 sets, lb), and squats (4 sets, kg).
- **Rising action:** The app sends one bulk request: `userId`, `date`, and three exercise entries each with `sets[{reps, weight, unit}]`.
- **Climax:** The API validates every field, stores each set with its original value + unit and a normalized kg value, and returns the created entries in a single atomic response. Her rows logged in lb sit alongside her bench in kg — no manual conversion.
- **Resolution:** Her session is recorded on the correct calendar day, even though it was already Wednesday in some timezones.
- **What could go wrong:** Network retry sends the same request twice → behavior must be defined (accepted as duplicate entries in MVP; idempotency is post-MVP). One exercise has an invalid unit → entire request rejected with a structured error pointing to `entries[1].sets[0].unit`; nothing is partially saved.

**Reveals:** bulk create endpoint, per-set unit + normalization, atomic transaction, timezone-aware date handling, field-path validation errors.

### Journey 2 — Coach reviews progress (primary, core value)

**Persona:** Minh, a coach managing 35 online clients. Every Monday he reviews each client's last week to adjust programs.

- **Opening:** Minh wants to know whether Linh's bench press is progressing — she's been on the same program for 8 weeks.
- **Rising action:** His dashboard requests Linh's PRs for "bench press", comparing this month vs last month, in kg.
- **Climax:** The API returns max weight (with date), highest-volume set (with date), and best Epley e1RM (with date) for each period. This month's e1RM is up 4 kg over last month — objective proof the program works.
- **Resolution:** Minh progresses her load confidently and sends her a congratulatory note about the PR.
- **What could go wrong:** No bench entries last month → that period returns empty PR values with a message, not an error. Linh logged some bench sets in lb → PRs are still correct because aggregation runs on normalized kg. Two sets tie for max weight → deterministic tie-break (earliest date achieved).

**Reveals:** PR endpoint with three metrics + dates, time-range comparison, unit conversion on read, empty-period handling, tie-break rules.

### Journey 3 — Coach investigates history (primary, search & filter)

**Persona:** Minh again, preparing a mid-block review for a long-term client, Tuấn, with 4 years of data (~50,000 set entries).

- **Opening:** Tuấn reports shoulder discomfort. Minh wants to see all shoulder-loading work in the last 6 weeks.
- **Rising action:** He filters history by muscle group `shoulders` and date range, then narrows with a partial name `press` to catch "overhead press", "dumbbell shoulder press", "push press". He requests results in lb, since Tuấn thinks in pounds.
- **Climax:** Results return in well under a second, paginated, converted to lb, newest first. He pages through 6 weeks without the response slowing on later pages.
- **Resolution:** Minh spots a volume spike in week 4 and deloads Tuấn's pressing.
- **What could go wrong:** An exercise has no muscle-group mapping → excluded from muscle-group filter results but still visible in unfiltered history. Date range has no entries → empty list with `total: 0`. Invalid date range (from > to) or invalid unit → 400 with structured error.

**Reveals:** history endpoint with combinable filters (partial name, date range, muscle group), unit param, pagination stable under large datasets, configurable exercise → muscle-group mapping, indexing for 50k+ entries/user.

### Journey 4 — Integrator builds against the API (API consumer)

**Persona:** Hà, a frontend/mobile engineer at Everfit wiring the new workout screens to this API.

- **Opening:** Hà has the repo and needs a running backend and a contract to code against.
- **Rising action:** She runs `docker compose up`, which starts PostgreSQL and the API with migrations applied and seed data available. She reads the README API docs for endpoints, request/response shapes, and error codes.
- **Climax:** She deliberately sends bad payloads (negative reps, empty `sets`, `unit: "stone"`, null date) and gets consistent, structured error responses with machine-readable codes and field paths she can map to UI messages.
- **Resolution:** She ships the screens without needing to ask the backend engineer how errors look or how pagination works.
- **What could go wrong:** Inconsistent error formats between validation and business errors → avoided by a single global error contract.

**Reveals:** one-command setup, documented API contract, consistent error envelope with codes + field paths, predictable pagination contract.

### Journey 5 — Operator extends and supports the system (ops/admin & support)

**Persona:** Quân, a backend engineer on-call and responsible for product configuration.

- **Opening (configuration):** Product asks to support "stone" and to map a new exercise, "landmine press", to `shoulders` and `chest`.
- **Rising action:** Quân adds one entry to the unit registry (conversion factor to kg) and adds the exercise and its muscle groups to the exercise catalog data (rows in the running database's catalog, and an entry in the seed data for fresh installs). He adds unit tests for the new conversion.
- **Climax:** No controller, service, or query code changes. Existing data is untouched; new requests accept `stone`.
- **Opening (support):** A coach reports "PRs look wrong for one client".
- **Rising action:** Quân searches structured JSON logs by request correlation ID and `userId`, sees the request payloads and response status, and confirms the client logged a set as `lb` that was actually kg.
- **Resolution:** The issue is a data-entry error, not a calculation bug — diagnosed in minutes from logs alone.

**Reveals:** unit conversion abstraction/registry, configurable exercise → muscle-group mapping, structured logging with correlation IDs, env-based configuration.

### Journey 6 — Reviewer evaluates the submission (stakeholder)

**Persona:** An Everfit senior engineer grading the take-home.

- **Opening:** Clones the repo; reads the README and AI_WORKFLOW.md; scans `git log`.
- **Rising action:** Runs `docker compose up`, hits endpoints, runs the test suite, runs the 50k seed and observes query latency. Reads the schema and indexing rationale, timezone strategy, and trade-offs.
- **Climax:** Finds documented, concrete examples of AI output being corrected or rejected, and commits that show review and refinement.
- **Resolution:** Can map every "What We Evaluate" criterion to specific evidence in the repo.

**Reveals:** README sections (architecture diagram, setup, API docs, schema, trade-offs), AI_WORKFLOW.md, reproducible test + seed + benchmark scripts.

### Journey Requirements Summary

| Capability area | Driven by journeys |
|---|---|
| Bulk workout logging with per-set units, kg normalization, atomic transaction | 1 |
| Input validation with structured errors (codes + field paths) | 1, 3, 4 |
| Timezone strategy (UTC storage, calendar-date semantics) | 1, 3 |
| Workout history: partial name, date range, muscle group filters; unit on read; pagination | 3 |
| Personal records: max weight, max volume, Epley e1RM, dates, tie-break, time-range comparison | 2 |
| Empty-result handling, not an error (PRs: with a message) | 2, 3 |
| Performance at 50k+ entries/user (indexing, efficient aggregation) | 2, 3, 6 |
| Concurrency-safe writes | 1 |
| Unit conversion registry (extensible, e.g., stone) | 5 |
| Configurable exercise → muscle-group mapping | 3, 5 |
| Structured logging, correlation IDs, env configuration | 5 |
| One-command Docker setup, API docs, seed/benchmark scripts | 4, 6 |
| Submission artifacts: README, AI_WORKFLOW.md, iterative commits | 6 |

## API Backend Specific Requirements

### Project-Type Overview

Stateless JSON-over-HTTP REST API built with NestJS on PostgreSQL. No UI. Consumers are Everfit client/coach applications and reviewers using HTTP tools. No authentication: `userId` is supplied by the caller and treated as an opaque identifier.

### Technical Architecture Considerations

- **Layering:** controllers (HTTP + validation) → services (business rules: normalization, PR logic) → repositories (persistence). Business logic has no HTTP or SQL concerns.
- **Normalize on write, aggregate in DB, convert on read:** every set persists original `weight` + `unit` and `weightKg`; history and PR queries operate on `weightKg`; output conversion happens at the response boundary.
- **Unit conversion abstraction:** a registry of supported units (code → factor to kg), injected via DI. Validation, conversion, and API docs derive the allowed unit list from the registry.
- **Exercise metadata:** exercise → muscle-group mapping stored as data in database tables, not in code. Seed data files fill an empty catalog on a fresh install; after that the database is the source of truth, so the catalog can later be managed through an admin API/UI. Exercise names in log requests must name a catalog exercise: they are trimmed and lower-cased, then must match the exercise's normalized name, which workout entries reference with a foreign key.
- **Data storage decisions** (schema, indexes, concurrency mechanism, timezone storage) are deferred to the Architecture document; this PRD defines the required behavior.

### Endpoint Specifications

Base path: `/api/v1`. All requests/responses `application/json`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/users/{userId}/workouts` | Log one or more exercise entries (bulk) for a workout date |
| `GET` | `/users/{userId}/workouts` | List workout history with filters + pagination |
| `GET` | `/users/{userId}/personal-records` | Get PRs for an exercise, optionally comparing two time ranges |
| `GET` | `/health` | Liveness/readiness incl. DB connectivity |

**`POST /users/{userId}/workouts`** — body:
```json
{
  "date": "2026-11-24",
  "timezone": "Asia/Ho_Chi_Minh",
  "entries": [
    { "exerciseName": "Bench Press", "sets": [ { "reps": 5, "weight": 80, "unit": "kg" } ] },
    { "exerciseName": "Dumbbell Row", "date": "2026-11-23", "sets": [ { "reps": 10, "weight": 60, "unit": "lb" } ] }
  ]
}
```
- Request-level `date` is the default workout date; each entry may override it with its own `date` (FR3), matching the brief's per-entry shape.
- `date` is the client's local calendar date (ISO `YYYY-MM-DD`, optionally with IANA `timezone`) or an ISO-8601 timestamp with offset; semantics in FR41–FR43.
- Returns `201` with created entries including `id`, original and normalized (`weightKg`) values per set.
- Atomic: all entries persist or none do.

**`GET /users/{userId}/workouts`** — query params:
`exercise` (partial, case-insensitive), `from`, `to` (inclusive dates), `muscleGroup`, `unit` (response unit; default: original unit per set), `page` (1-based, default 1), `limit` (default 20, max 100).
- Returns `200` with `{ data: [...], pagination: { page, limit, total, totalPages, hasMore } }`. No `meta`: each set carries its `displayUnit`, and `total: 0` means nothing matched.
- Ordering: newest first, deterministic tie-break on id.

**`GET /users/{userId}/personal-records`** — query params:
`exercise` (required, exact match on normalized name), `unit`, optional `from`/`to`, optional comparison range `compareFrom`/`compareTo`.
- Returns `200` with, per range: `maxWeight`, `maxVolume`, `bestEstimated1RM` — each `{ value, unit, reps, weight, date, entryId }` or `null` — plus a `comparison` block with absolute and percentage deltas when two ranges are requested.

### Authentication Model

None (per brief). `userId` is a path parameter, validated for format only. Documented as the first change at scale (JWT, coach ↔ client authorization).

### Data Schemas (API contract)

- **Set (input):** `reps` integer ≥ 1; `weight` number ≥ 0 (0 allowed for bodyweight); `unit` ∈ registry codes.
- **Set (output):** input fields + `weightKg`, `volumeKg` (reps × weightKg), and when `unit` is requested, `displayWeight` + `displayUnit`.
- **Entry:** `id`, `userId`, `date`, `exerciseName` (normalized: trimmed, lower-cased), `exercise` (resolved metadata incl. `muscleGroups`, always present), `sets[]`, `createdAt`.
- **PR record:** `{ value, unit, reps, weight, date, entryId }`.
- Numeric precision: stored kg to at least 3 decimal places; responses rounded to 2 decimal places.

### Error Codes

Single error envelope for all non-2xx responses:
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [ { "field": "entries[1].sets[0].unit", "issue": "Unsupported unit 'stn'. Supported: kg, lb" } ], "requestId": "..." } }
```

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing/malformed fields, negative values, empty `sets`/`entries`, bad dates |
| 400 | `UNSUPPORTED_UNIT` | Unit not in registry (input or `unit` query param) |
| 400 | `INVALID_DATE_RANGE` | `from` > `to`, unparseable dates |
| 403 | `CORS_ORIGIN_NOT_ALLOWED` | Browser request from an origin not in the configured whitelist |
| 404 | `NOT_FOUND` | Unknown route |
| 413 | `PAYLOAD_TOO_LARGE` | Bulk request exceeds limits |
| 429 | `RATE_LIMITED` | Client exceeded the configured request rate |
| 500 | `INTERNAL_ERROR` | Unhandled errors (no stack traces leaked) |

Empty results are `200`, never 404: history returns an empty `data` array with `total: 0`; PRs return `null` records with a `meta.message`.

### Rate Limits

Not required by the brief; included as baseline production hygiene (author decision during architecture). A global rate limit applies per client, configured by environment variables (window in ms and max requests per window); exceeding it returns `429 RATE_LIMITED`. `/health` is exempt. Limits are per API instance in v1; shared (e.g. Redis-backed) limits are a scale-up item. Bulk payload limits also apply: max 50 entries per request, max 20 sets per entry.

### CORS

Browser requests are accepted only from origins in a configurable whitelist (comma-separated, `*` wildcard); requests without an `Origin` header (server-to-server, curl) are allowed. Disallowed origins receive `403 CORS_ORIGIN_NOT_ALLOWED` in the standard error envelope.

### Versioning

URI versioning (`/api/v1`). Additive changes stay in v1; breaking changes require v2.

### API Documentation

- OpenAPI 3 spec generated from code (NestJS Swagger decorators) and served at `/api/docs`.
- README contains endpoint summary, example requests/responses, and the error code table.
- No client SDK (out of scope); the OpenAPI spec enables generation if needed.

### Implementation Considerations

- Validation at the boundary (DTOs with class-validator or equivalent); services assume valid input.
- Global exception filter maps all errors to the envelope.
- Request ID middleware; structured JSON logging per request.
- Configuration via environment variables with validation at startup.
- Seed script for exercise metadata and a 50k+ entries/user performance dataset.

## Project Scoping

### Strategy & Philosophy

**Approach:** Single release, problem-solving scope — deliver every requirement in the assignment brief, built to production standards, with nothing beyond it. Depth over breadth: a small surface area executed with correct calculations, deterministic edge-case handling, measured performance, and clear documentation. Items listed under Out of Scope / Long-Term Vision in Product Scope are excluded from this release and are documented only as "what I would change at scale".

**Resource Requirements:** One backend engineer working AI-first (Claude Code with BMad workflow: PRD → architecture → epics/stories → implementation → review). Skills: NestJS/TypeScript, PostgreSQL query design and indexing, Jest/Supertest testing, Docker Compose.

### Complete Feature Set

**Core User Journeys Supported:** All six — (1) client logs a session, (2) coach reviews PR progress, (3) coach searches history at 50k+ scale, (4) integrator builds against the API, (5) operator extends units/mappings and troubleshoots via logs, (6) reviewer evaluates the submission.

**Must-Have Capabilities (all from the brief):**

1. Bulk workout logging with per-set units (kg, lb), original + normalized kg storage, atomic writes.
2. Workout history with partial exercise-name filter, date range, muscle-group filter, response unit conversion, and pagination.
3. Personal records per user + exercise: max weight, max-volume set, best Epley e1RM, each with date achieved; time-range comparison.
4. Edge-case handling: unsupported units, malformed/missing fields, empty date ranges (empty result + message), documented timezone strategy, concurrent writes, performance at 50k+ entries/user.
5. Extensibility: unit conversion registry; configurable exercise → muscle-group mapping.
6. Production readiness: Docker Compose setup, structured logging, env-based configuration, consistent error envelope, OpenAPI docs.
7. Testing: unit tests for conversion and PR calculations; integration tests for all endpoints; edge-case coverage.
8. Deliverables: GitHub repo with iterative commits, README (architecture diagram, setup, API docs, schema & decisions, trade-offs at scale), AI_WORKFLOW.md.

**Nice-to-Have Capabilities:** None. The benchmark script with recorded p95 latencies (NFR6) and the README architecture diagram (FR50) are requirements. Endpoints not named in the brief (e.g., listing exercises or units) are explicitly excluded; supported units and the exercise → muscle-group mapping are documented in the README and OpenAPI spec instead.

### Risk Mitigation Strategy

**Technical Risks:**
- *PR aggregation slow at 50k+ entries/user* → compute PRs in SQL over normalized kg with composite indexes on (user, exercise, date); validate early with a seed script before building more features.
- *Concurrent writes corrupt data or duplicate entries* → transactional bulk insert; concurrency behavior defined explicitly in Architecture and covered by an integration test firing parallel requests.
- *Timezone bugs shift sessions to the wrong day* → store a calendar date plus UTC timestamp; define semantics once; test around midnight boundaries.
- *Floating-point drift in conversions* → fixed conversion constants, numeric precision in DB, rounding only at the response boundary; unit-tested round-trips.

**Market Risks (evaluation):**
- *Reviewer judges "AI-generated without understanding"* → AI_WORKFLOW.md with concrete corrections/rejections; small, reviewable commits that show refinement; README explains design decisions in the author's own reasoning.
- *Over-engineering perceived as poor judgment* → scope held to the brief; extensibility shown through clean abstractions, not extra features.

**Resource Risks:**
- *Time overrun* → build in the order: logging → history → PRs → edge cases/perf → docs. No brief requirement is cut.

## Functional Requirements

> Actors: **API consumer** = any client app (coach dashboard, client app) or developer calling the API on behalf of a user; **Operator** = engineer configuring or running the service; **Reviewer** = Everfit evaluator. `userId` identifies the client whose data is read or written.

### Workout Logging

- FR1: API consumer can log a workout entry for a user consisting of a date, an exercise name, and one or more sets, where each set has reps, weight, and weight unit.
- FR2: API consumer can log multiple exercise entries for a user in a single request (bulk logging).
- FR3: API consumer can specify, per entry, a workout date that overrides the request-level date.
- FR4: System stores each set's original weight and unit exactly as submitted, alongside a weight normalized to kilograms.
- FR5: System persists a bulk request atomically — either all entries in the request are stored or none are.
- FR6: API consumer receives the stored entries in the response, including identifiers, original values, and normalized values.
- FR7: System rejects logged exercise names that are not present in the exercise catalog with a field-level validation error, so every stored entry references a catalog exercise.
- FR8: System associates a logged entry with exercise metadata by trimmed, case-insensitive name matching (inner whitespace is significant).
- FR9: System correctly stores entries when the same user logs the same exercise concurrently, without losing or corrupting any submitted set.

### Workout History

- FR10: API consumer can retrieve a user's workout entries.
- FR11: API consumer can filter workout history by exercise name using case-insensitive partial matching.
- FR12: API consumer can filter workout history by an inclusive date range.
- FR13: API consumer can filter workout history by muscle group, returning only entries whose exercise is mapped to that muscle group.
- FR14: API consumer can combine exercise-name, date-range, and muscle-group filters in one request.
- FR15: API consumer can request that all weights in the response be expressed in a specified supported unit; when none is specified, each set is returned in its original unit.
- FR16: API consumer can page through workout history by page number, with a configurable page size up to a defined maximum, and sees the total number of matching entries.
- FR17: System returns workout history in a stable, deterministic order (most recent first).
- FR18: System returns an empty result (`200`, `data: []`, `total: 0`) — not an error — when no entries match the filters.

### Personal Records

- FR19: API consumer can retrieve a user's personal records for a given exercise.
- FR20: System reports the heaviest single set (maximum weight) as a personal record.
- FR21: System reports the highest-volume set (reps × weight) as a personal record.
- FR22: System reports the best estimated one-rep max using the Epley formula (weight × (1 + reps / 30)) as a personal record.
- FR23: System reports, for each personal record, the date it was achieved and the set that produced it (reps, weight, unit, entry reference).
- FR24: System computes personal records across all units logged for the exercise, using normalized weights so mixed-unit history yields correct results.
- FR25: System resolves ties between equal personal-record values deterministically by selecting the earliest achievement.
- FR26: API consumer can restrict personal-record calculation to a date range.
- FR27: API consumer can compare personal records between two date ranges (e.g., this month vs last month) and receive the records for each range plus the absolute and percentage difference.
- FR28: API consumer can request personal records expressed in a specified supported unit.
- FR29: System returns empty (null) personal-record values with an explanatory message — not an error — when the user has no entries for the exercise in a requested range.

### Units & Exercise Metadata

- FR30: System supports kilograms and pounds as weight units.
- FR31: Operator can add a new weight unit by registering its code and conversion factor to kilograms, without changing request handling, business logic, or queries.
- FR32: Operator can define and change the exercise → muscle-group mapping through configuration/data, without changing business logic.
- FR33: System supports mapping one exercise to multiple muscle groups.

### Validation & Error Handling

- FR34: System rejects requests with unsupported weight units, identifying the offending field and listing supported units.
- FR35: System rejects requests with missing or malformed fields — including null or invalid dates, negative weight, non-positive or non-integer reps, empty sets arrays, and empty entries arrays — identifying each offending field.
- FR36: System rejects date ranges where the start is after the end.
- FR37: System rejects bulk requests that exceed defined size limits (entries per request, sets per entry).
- FR38: System rejects out-of-range pagination parameters (page number or page size).
- FR39: System returns all errors in a single consistent structure containing a machine-readable code, a human-readable message, per-field details where applicable, and a request identifier.
- FR40: System never exposes internal error details (e.g., stack traces, SQL) in error responses.

### Time & Dates

- FR41: API consumer can supply workout dates as a local calendar date with an optional IANA timezone, or as an ISO-8601 timestamp with offset.
- FR42: System records each entry's calendar workout date as experienced by the user, so date filters and PR dates reflect the user's local day regardless of UTC offset.
- FR43: System stores all timestamps in UTC.

### Operations & Developer Experience

- FR44: Operator can start the complete system (API and database, with schema applied) with a single command.
- FR45: Operator can configure the service (database connection, port, log level, limits) through environment variables, with invalid configuration rejected at startup.
- FR46: Operator can check service health, including database connectivity, via a health endpoint.
- FR47: System emits structured logs for every request, including a request identifier, method, path, status, latency, and `userId` when present.
- FR48: API consumer can access machine-readable API documentation describing all endpoints, schemas, and error codes.
- FR49: Operator can seed the database with exercise metadata and with a large synthetic dataset (≥ 50,000 entries for a single user) for performance verification.

### Submission Deliverables

- FR50: Reviewer can read a README covering architecture overview (with diagram), setup, API documentation, database schema and design decisions, timezone strategy, and trade-offs at scale.
- FR51: Reviewer can read an AI_WORKFLOW.md documenting AI tools used and their purposes, at least two corrected AI outputs, at least one rejected AI suggestion with rationale, and the prompting strategy.
- FR52: Reviewer can run unit tests for conversion and personal-record calculations and integration tests for every endpoint with a single command.

## Non-Functional Requirements

> Included categories: Performance, Scalability (data volume), Reliability & Data Integrity, Security (baseline), Maintainability & Extensibility, Observability, Testability. Accessibility is not applicable (no UI). Integration is limited to the documented HTTP contract.

### Performance

Measured on the reference environment: `docker compose` on a developer laptop (≥ 4 cores, ≥ 8 GB RAM), single API instance, dataset seeded with ≥ 50,000 workout entries for one user plus background data for other users.

- NFR1: Workout history requests return with p95 latency < 300 ms for any combination of supported filters, page size ≤ 100, at any page depth.
- NFR2: Personal-record requests (single range or two-range comparison) return with p95 latency < 300 ms.
- NFR3: A bulk log request with 50 entries × 20 sets completes with p95 latency < 500 ms.
- NFR4: History and PR query latency does not grow linearly with a user's total entry count; latency at page N is within 20% of latency at page 1.
- NFR5: Personal records are computed by the database over indexed data; the service never loads a user's full history into application memory to compute results.
- NFR6: Performance results are reproducible via a committed seed + benchmark script, and measured numbers are recorded in the README.

### Scalability (Data Volume)

- NFR7: The system supports ≥ 50,000 entries per user and ≥ 1,000,000 total entries without schema or query changes while meeting NFR1–NFR3.
- NFR8: The API is stateless; multiple instances can run behind a load balancer without shared in-process state. Pagination holds no server-side state, so any instance can serve any page.

### Reliability & Data Integrity

- NFR9: Bulk writes are transactional — a failure at any point leaves no partial data.
- NFR10: Under concurrent requests for the same user and exercise (verified with ≥ 10 parallel requests in an integration test), every submitted set is stored exactly once and personal-record results remain consistent with stored data.
- NFR11: Unit conversion is accurate to ≤ 0.001 kg using exact conversion constants (1 lb = 0.45359237 kg); stored normalized values use fixed-precision numeric types, with rounding applied only at the response boundary (2 decimal places).
- NFR12: Original submitted weight and unit are preserved verbatim; converting a stored value back to its original unit reproduces the submitted value at 2-decimal precision.
- NFR13: Database schema is managed by versioned migrations applied automatically on startup in the Docker setup.
- NFR14: The service shuts down gracefully, completing in-flight requests and closing database connections on SIGTERM.

### Security (Baseline)

Authentication is out of scope per the brief; baseline hygiene still applies.

- NFR15: All database access uses parameterized queries; user-supplied filter text (e.g., partial exercise name) cannot alter query structure, including LIKE wildcard injection.
- NFR16: Request bodies exceeding a configured size limit (default 1 MB) are rejected before processing.
- NFR17: Error responses never include stack traces, SQL, or internal identifiers beyond the request ID.
- NFR18: No secrets are committed to the repository; configuration secrets come from environment variables, with a documented `.env.example`.
- NFR29: Requests are rate-limited per client with env-configurable limits (`429 RATE_LIMITED`, `/health` exempt), and browser origins are restricted to an env-configurable whitelist (`403 CORS_ORIGIN_NOT_ALLOWED`); both rejections use the standard error envelope and are covered by integration tests.

### Maintainability & Extensibility

- NFR19: Adding a new weight unit requires changing only the unit registry and its tests — zero changes in controllers, services, repositories, or queries (demonstrable by diff).
- NFR20: Changing exercise → muscle-group mappings requires only data/configuration changes and no code deployment of business logic.
- NFR21: Business logic (normalization, PR calculation, comparison) is isolated from HTTP and persistence layers and depends on injected abstractions.
- NFR22: Code passes lint and type-check (TypeScript strict mode) with zero errors.

### Observability

- NFR23: Every log line is structured JSON with timestamp, level, and request ID; every request logs method, route, status, and duration.
- NFR24: Every response carries the request ID in a response header; incoming request IDs are propagated when supplied.
- NFR25: Log level is configurable via environment variable; request bodies are not logged at default level.

### Testability

- NFR26: Unit tests cover all conversion and personal-record calculation logic, including boundary cases (reps = 1, weight = 0, mixed units, ties, empty ranges).
- NFR27: Integration tests exercise every endpoint against a real PostgreSQL instance, covering happy paths and every error code in the error table.
- NFR28: The full test suite runs with a single command and is deterministic (no reliance on wall-clock time or test ordering).
