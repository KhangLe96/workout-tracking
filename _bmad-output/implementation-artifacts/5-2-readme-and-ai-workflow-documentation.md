# Story 5.2: README and AI workflow documentation

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As an Everfit reviewer,
I want a README and an AI_WORKFLOW.md that explain the system, its design decisions and how AI was used,
so that I can match every evaluation criterion to evidence in the repository.

## Acceptance Criteria

*README.md (FR50)*

1. **Overview:** what the API does.
2. **Architecture:** an overview with a Mermaid diagram of the modules and the request flow.
3. **Setup:** `docker compose up`, local development, and a table of every env variable.
4. **API documentation:** each endpoint with example requests and responses, the pagination contract, the full error-code table, and a link to `/api/docs`.
5. **Technology choices:** why NestJS and why PostgreSQL.
6. **Database schema:** the tables, the normalization approach (original + kg), each index and the query it serves, and the exercise ↔ metadata FK on the normalized name.
7. **Timezone strategy:** local `workoutDate` plus UTC `performedAt`, and the trade-offs.
8. **Concurrency strategy:** insert-only writes, one transaction per request.
9. **Extensibility:** the diff for adding `stone` (registry entry plus tests), and how to change a muscle-group mapping.
10. **Testing:** the test commands and what each suite covers.
11. **Trade-offs and what changes at scale:** auth, Redis-backed throttling, `pg_trgm`, precomputed PRs or caching, idempotency keys, a separate migration job, keyset pagination if deep OFFSET pages get slow, per-instance rate limits.
12. Every command in the README works on a fresh clone.

*AI_WORKFLOW.md (FR51)*

13. It lists the AI tools used and what each was used for (architecture, coding, testing, debugging, documentation).
14. It has at least 2 real cases where AI output was wrong or suboptimal, and how each was corrected.
15. It has at least 1 real AI suggestion that was rejected, and why.
16. It explains the prompting strategy: the BMad workflow, the CLAUDE.md rules, persistent memory and task breakdown.
17. Every example comes from this project's real history and is written or confirmed by the author. The AI may draft the structure but must not invent examples.

## Tasks / Subtasks

- [x] **T1. Collect facts from code** (AC 1–11): check each README fact against the code, not the planning docs. Run the API and save real responses for the examples.
- [x] **T2. README** (AC 1–11): write the new sections. Keep the Benchmark section as it is.
- [x] **T3. Check the README** (AC 12): run every command in a clean copy (see *Check the commands*). Check the Mermaid syntax and every link.
- [x] **T4. AI_WORKFLOW.md** (AC 13–16): add the missing sections. Leave the existing examples unchanged.
- [x] **T5. Author confirms** (AC 17): list every new statement about the author's process, **stop and wait for the author's answer**, then apply it. Ask *Questions for the author* at the same time.
- [x] **T6. Finish:** in `architecture.md`, remove "(Story 5.2, not built yet)" from the `README.md` line. Run `npm run lint`, `npm run typecheck` and `npm test`. `git status` must show no changes under `src/`.

## Dev Notes

### Read first

- **This story changes documents only.** If you find a bug, report it. Don't fix it here.
- **Code beats planning docs.** Some planning docs are out of date (see *Known mismatches*).
- **Don't invent anything:** no made-up numbers, responses, test results or AI examples.
- **Report weak points honestly.** A reviewer will run the commands and see them anyway.
- **Use plain, short language.** A reviewer should find each topic from the headings.
- **Do not commit or push.** The author reviews and commits.
- **Don't touch** `CLAUDE.md` (it has the author's uncommitted edit) or `testing-plans/` (the author's, not committed).

### Files

| File | Action |
|---|---|
| `README.md` | UPDATE: today it holds only a title and the Benchmark section (Story 5.1) |
| `AI_WORKFLOW.md` | UPDATE: the author's file, **not committed yet**, so git can't restore it. Make a copy outside the repo before editing |
| `_bmad-output/planning-artifacts/architecture.md` | UPDATE: one line (T6) |
| `_bmad-output/implementation-artifacts/sprint-status.yaml` | UPDATE: status only |

### README layout

Use this order. Put the long Benchmark section last and link to it from the top.

1. Title, overview, table of contents
2. Quick start
3. Architecture
4. API
5. Technology choices
6. Database schema
7. Timezone strategy
8. Concurrency strategy
9. Extensibility
10. Testing
11. Trade-offs and what changes at scale
12. Known limits
13. Benchmark (existing text, unchanged)

Story 5.1 measured the benchmark numbers on a fresh database. Don't rerun or edit them.

### Facts for each section (checked 2026-12-02)

**Architecture**

- `WorkoutModule` uses `UnitModule` and `ExerciseModule`. `HealthModule` is independent. Everything may use `src/shared/`.
- Personal records live **inside `WorkoutModule`**; there is no separate module.
- Request flow: request ID + log → helmet → compression → body limit → CORS → rate limit → validation → controller → service → repository → Postgres. The response mapper converts units and rounds. Any error goes to `AllExceptionsFilter`.
- Services work in kg. Queries live only in repositories.

**Env variables** (from `environment-variables.validation.ts`)

| Variable | Default in code | Notes |
|---|---|---|
| `NODE_ENV` | `production` | `development`, `production` or `test`; `development` gives readable logs, otherwise JSON |
| `PORT` | `3000` | |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly`, `silent` |
| `BODY_LIMIT` | `1mb` | like `512kb` |
| `THROTTLE_TTL` | `60000` | milliseconds |
| `THROTTLE_LIMIT` | `100` | requests per window |
| `WHITELIST_DOMAINS` | `localhost:*` | comma-separated; `.env.example` lists more |
| `DB_HOST` | `localhost` | |
| `DB_PORT` | `5432` | |
| `DB_USERNAME` | `postgres` | |
| `DB_PASSWORD` | none, **required** | Compose default `postgres`; `.env.example` has `change-me` |
| `DB_NAME` | `workout_tracking` | |
| `WORKOUT_DB_SCHEMA` | `workout` | |

Compose fixes `NODE_ENV`, `PORT`, `DB_HOST` and `DB_PORT` inside the API container. There, `DB_PORT` from the shell only changes the port on your machine.

**API**

| Endpoint | Success |
|---|---|
| `POST /api/v1/users/:userId/workouts` | `201 { data: Entry[] }` |
| `GET /api/v1/users/:userId/workouts` | `200 { data, pagination }` |
| `GET /api/v1/users/:userId/personal-records` | `200 { data: { current, comparison? }, meta: { unit, message? } }` |
| `GET /health` | `200`, or `503` when the database is down |

- `userId` is a UUID. Unknown body or query fields are rejected.
- `POST`: 1–50 entries, 1–20 sets each, reps 1–1000, weight 0–10,000 with at most 3 decimals. `date` is required unless every entry has its own. `timezone` is optional.
- History filters: `exercise` (part of a name), `from`, `to`, `muscleGroup`, `unit`. They can be combined.
- Pagination: `page` 1–100,000 (default 1), `limit` 1–100 (default 20). The response has `page`, `limit`, `total`, `totalPages`, `hasMore`. Order is newest first (`workoutDate`, then `id`). A page past the end returns `data: []` with the real `total`.
- History **without** `unit` returns each set in its original unit. **With** `unit`, each set also gets `displayWeight` and `displayUnit`.
- PRs: `exercise` is required and is the full name. `unit` defaults to `kg`. `compareFrom` and `compareTo` must come together. On a tie, the earliest set wins.
- `exerciseName` in responses is the normalized name (`bench press`).
- All weights in the API are rounded to 2 decimals, except the original `weight`, which is returned as submitted.
- `x-request-id` is in every response, and is reused when the client sends one (up to 128 characters).

Include at least one error example with `details`. Show the error shape once: `{ error: { code, message, details[{ field, issue, code }], requestId } }`.

| Code | Status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | bad, missing or unknown fields; invalid JSON; unknown exercise; bad `page`/`limit` |
| `UNSUPPORTED_UNIT` | 400 | every problem in the request is an unsupported unit |
| `INVALID_DATE_RANGE` | 400 | every problem is a bad query date, or start after end |
| `CORS_ORIGIN_NOT_ALLOWED` | 403 | browser origin is not on the list |
| `NOT_FOUND` | 404 | unknown route |
| `PAYLOAD_TOO_LARGE` | 413 | body over `BODY_LIMIT`, over 50 entries or over 20 sets |
| `RATE_LIMITED` | 429 | too many requests; `/health` is exempt |
| `INTERNAL_ERROR` | 500 | unexpected error; details only in the logs |

A failed health check is the one exception: its `503` uses the health-check body, not this error shape.

**Technology choices.** Take the reasons from `architecture.md` and `prd.md`:

- NestJS: the brief recommends it. Dependency injection, validation pipes and OpenAPI fit the layered design.
- PostgreSQL: transactions for bulk writes, FKs for the catalog, window functions for PRs, exact `numeric` weights, `uuidv7()` ids (version 18).
- Be honest that the pinned versions (Nest 10.0.0, TypeORM 0.3.20) are old, and say why (`architecture.md`, *Versions*).

**Database schema**

| Table | Notes |
|---|---|
| `workout_entry` | `exerciseName` is an FK to `exercise.normalizedName` |
| `workout_set` | `weight numeric(10,3)` + `unit` as submitted; `weightKg numeric(12,6)`. Deleted with its entry |
| `exercise` | `name` for display, unique `normalizedName` |
| `muscle_group` | unique `code` |
| `exercise_muscle_group` | many-to-many link |

| Index | Serves |
|---|---|
| `IDX_workout_entry_userId_workoutDate_id` | history order, date filter and pages (read backwards) |
| `IDX_workout_entry_userId_exerciseName_workoutDate` | PRs; also helps the `exercise` filter |
| `IDX_workout_set_entryId` | loading sets; joining sets for PRs |
| `UQ_exercise_normalizedName` | finding an exercise; target of the FK |
| `UQ_muscle_group_code` | one row per code; `muscleGroup` filter |

Before claiming that a query uses an index, check it with `EXPLAIN` in the throwaway database. The `exercise` filter searches the small catalog first, then picks workouts by exact name.

Why normalize: totals and PRs compare kg only, the original value is never changed, and rounding happens only in responses. `unit` is `varchar`, so a new unit needs no migration.

**Timezone strategy**

| Input | `workoutDate` | `performedAt` |
|---|---|---|
| `2026-11-24` | same | `null` |
| `2026-11-25T01:00:00+07:00` | `2026-11-25` (day in the offset) | `2026-11-24T18:00:00Z` |
| same + `America/Los_Angeles` | `2026-11-24` (day in that zone) | `2026-11-24T18:00:00Z` |

- Why: a coach's "November" should match the client's calendar. The client's timezone is known only when the workout is logged.
- Trade-offs: the day never changes later, even if the client's timezone was wrong. Filters take dates, not instants. A date alone has no exact time.
- A timestamp without an offset is rejected.

**Concurrency.** Each `POST` is one transaction that only inserts. The catalog is checked first, so an unknown name is a `400`. PRs are calculated on read, so no stored total can go stale. `workout-concurrency.e2e-spec.ts` tests parallel requests. A client retry can store a workout twice: there are no idempotency keys yet.

**Extensibility**

- Stone needs one line in `src/unit/constants/unit-registry.constant.ts`: `stone: 6.35029318`. `unit-registry-extension.spec.ts` proves that the service and validator need no changes.
- Make the diff for real: add the line and any test changes it needs **in the clean copy**, run `npm run test:unit`, paste that `git diff`, and don't keep the change. Some existing tests expect exactly `kg, lb`, so expect them to need edits. Show those edits too.
- Muscle groups live in the database. The seed fills only an empty catalog, so **editing the JSON doesn't change an existing database**. Show the SQL that adds and removes a mapping (schema `workout`), run it, and confirm that history's `muscleGroup` filter changes with no restart.
- An exercise with workouts can't be deleted, and its `normalizedName` can't be changed.

**Testing**

- `npm run test:unit` needs no Docker. `npm run test:e2e` starts its own Postgres in Docker (Testcontainers). `npm test` runs both. CI runs `npm ci`, lint, typecheck, unit, e2e.
- Make one table: suite → what it covers. Get the counts from a real run (Story 5.1 saw 45 unit and 75 e2e).
- Don't claim that every error code is tested. The 1-1 review removed the error-envelope tests. A search of the specs on 2026-12-02 found no test for `NOT_FOUND`, `RATE_LIMITED` and `CORS_ORIGIN_NOT_ALLOWED`. Search again, then list them. The seed and benchmark scripts have no automated tests either.

**Trade-offs.** For each item in AC 11, say what happens today, when it becomes a problem, and what to do. Use these points:

- `pg_trgm`: a trial showed no gain at 1,000,000 entries, so catalog-first search was used instead. Don't present it as the obvious fix.
- Keyset pagination: avoids skipping rows, but removes page numbers and changes the API. The author chose page numbers in Story 3.1.
- Page numbers can repeat or skip an entry if someone logs a workout between two page requests.
- PRs: one exercise holding all 50,000 entries took 613 ms (Story 4.1). This is the reason to cache or precompute them.
- Rate limits are kept in memory, so each instance counts separately. Redis fixes that.
- Migrations run when the app starts. With several instances, use a separate job.
- Also list from the PRD's *Out of Scope*: catalog endpoints, and updating or deleting entries.

**Known limits**

- The accepted 20% last-page misses (NFR4): link to the Benchmark section.
- The problems listed in `testing-plans/README.md`. **Reproduce each one before listing it.**
  - `entries: [null]` without a `date`, `entries: [[]]`, and a null character in a name or filter return `500`.
  - Empty history returns `data: []`, `total: 0` and **no message**. The brief asks for one. The author left it out in Story 3.1 (`architecture.md`, *Validation Issues Addressed* 11). PRs do return a message.

### Known mismatches: follow the code

| Document says | Code does |
|---|---|
| `epics.md`: first index uses `DESC` | plain ascending index, read backwards |
| `architecture.md`: `exerciseName ILIKE` on the user's rows | searches the catalog first (Story 5.1) |
| NFR27: e2e tests cover every error code | some have no test |
| NFR4: last page within 20% | missed on some pages, accepted |
| PRD and epics: project name `workout-logging` | `workout-tracking` |

Don't fix the planning docs, apart from the one line in T6. Tell the author about any other mismatch you find.

### Check the commands (AC 12)

The container `workout-tracking_db_1` (port 5432) and its volume hold the author's data. The `wlp5-*` containers are not yours either.

- Never run `docker compose down -v`, `TRUNCATE` or `DROP` on them. Don't stop or remove them.
- Make a clean copy outside the repo with `git clone`, then copy in the edited documents. It must have no `.env`.
- Run Compose with your own project name and database port: `DB_PORT=55433 docker compose -p wl-docs up -d --build`. Check that the port is free first.
- The API port is fixed at 3000. If it is busy, ask the author; don't stop their process.
- Afterwards, remove only what `wl-docs` created.
- Also run the `npm` commands there: `npm ci`, the tests, and local development.
- Take README examples from this run. Use an example UUID, and dates that don't depend on today.

**Traps in the setup steps**

1. **Password mismatch.** Compose without `.env` uses `postgres`. After `cp .env.example .env`, it is `change-me`. Postgres sets the password only when its volume is first created, so switching between the two on one volume breaks login. Give one clear path for each setup, and explain this trap.
2. **Local development:** `cp .env.example .env`, `docker compose up -d db`, `npm ci`, `npm run seed:exercises`, `npm run start:dev`. The API container must not be using port 3000. Without the seed, every `POST` fails because the catalog is empty.
3. **Rate limit:** 100 requests a minute. Keep the examples below that.
4. **`docker compose up` without `--build`** can start an old image after a code change.
5. **Migrations CLI:** it doesn't create the schema. The app must have started once on a new database.
6. **`testing-plans/`** is not committed, and its commands use a wrong path (`testing-plan/` instead of `testing-plans/`). Don't link to it unless the author commits and fixes it.
7. Use `docker compose` (with a space) everywhere. The author's version is 2.7.0.

### AI_WORKFLOW.md

The brief asks for a **brief** file. Today it is long and has only examples, from stories 1-1, 2-1, 2-2 and 4-1. Add a short first part that answers the brief, and keep the existing text below it as the detailed log.

New first part, in this order:

1. **Tools and purpose:** a table of tool → architecture, coding, testing, debugging, documentation. The repo shows Claude Code, the BMad workflow, and models named in the story files. **The author must confirm the list**, and say whether other tools were used.
2. **Wrong or suboptimal output, corrected:** pick 2–3 from the table below, and link to the details.
3. **Rejected suggestions:** pick 1–2, with the reason.
4. **Prompting strategy:** full context through planning docs and story files; small tasks (one story at a time); CLAUDE.md rules; persistent memory; one review request at a time. Point to real files. Example: the kebab-case migration rule was added to CLAUDE.md after a 2-1 review request.
5. **Commit history:** how `feat` and then `fix` commits show the review (for example `feat(2-2)`, then two `fix(2-2)` commits).

Candidates with a source in the repo:

| Example | Kind | Source |
|---|---|---|
| Seed overwrote admin edits on every start | corrected | AI_WORKFLOW.md, 2-1 request 3 |
| Request limits became env variables nobody asked for, with a custom validator | corrected | AI_WORKFLOW.md, 2-2 request 2 |
| Too many tests in the scaffold | corrected | AI_WORKFLOW.md, 1-1 |
| Separate module for personal records | corrected | AI_WORKFLOW.md, 4-1 request 3 |
| Nest 12 scaffold that needed Jest workarounds | corrected | `architecture.md`, *Validation Issues Addressed* 9 |
| "Keep the name join, no FK" | **rejected** | AI_WORKFLOW.md, 2-2 requests 6–8 |
| Signed keyset cursor | **rejected** | `3-1-….md`, revision 2026-12-02 |
| `pg_trgm` index, dropped after measuring | corrected | `5-1-….md` trial table |

Rules:

- Check each one against its source before using it. Check commit IDs with `git log`.
- If the source doesn't say who suggested something or why, ask the author.
- Persistent memory is stored outside the repo. Describe what it's for, and name only rules the author agrees to share.

### Lessons from earlier stories

- 5.1: README commands were checked in a clean copy without `.env`. Do the same.
- 5.1: for one-off database work, use a throwaway Compose project.
- 2.2: check which process answers before trusting a manual check. An old server once held the port.
- 4.1: personal records moved into `WorkoutModule`, so older diagrams are wrong.
- All: the author trims extra work. Don't add files such as `docs/` pages, badges or scripts.

### Testing

No new automated tests. The checks are: every command run in the clean copy, the Mermaid syntax, every link, and the existing lint, typecheck and tests still passing.

Don't add a Mermaid package. Keep the diagram to basic `flowchart` syntax, and ask the author to look at it on GitHub.

### Coverage of the brief

| Brief criterion | Where |
|---|---|
| System design | Database schema, Benchmark |
| API design | API |
| Code architecture | Architecture, Extensibility |
| Problem-solving | API (PRs), Timezone, Concurrency |
| Error handling | API (errors), Known limits |
| Testing | Testing |
| Production readiness | Quick start, Trade-offs, Benchmark |
| AI adoption | AI_WORKFLOW.md |

### Questions for the author

Work can start without answers. Ask them all in T5.

1. **AI tools:** which tools were used, and for what?
2. **Examples:** which should go in the summary? Default: the 2-2 request limits and the 2-1 seed as corrections, and the 2-2 FK decision as the rejection.
3. **`testing-plans/`:** will you commit it? Default: don't link to it.
4. **Empty history message and the `500` errors:** fix them in a new story, or list them as known limits? Default: list them.
5. **BMad files:** should the README mention `_bmad-output/` as evidence? Default: one line in AI_WORKFLOW.md.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 5.2]: acceptance criteria
- [Source: _bmad-output/planning-artifacts/prd.md#Submission Deliverables]: FR50–FR52
- [Source: _bmad-output/planning-artifacts/prd.md#Out of Scope (Documented as Scale-Up Path)]: trade-offs
- [Source: _bmad-output/planning-artifacts/architecture.md#Core Architectural Decisions]: reasons, deferred decisions
- [Source: _bmad-output/planning-artifacts/architecture.md#Validation Issues Addressed]: pagination and response decisions
- [Source: _bmad-output/implementation-artifacts/5-1-performance-dataset-and-reproducible-benchmark.md]: benchmark, trials
- [Source: assignment brief PDF (author's copy, not in the repo)]: README and AI requirements
- [Source: src/shared/validations/environment-variables.validation.ts], [Source: docker-compose.yml], [Source: .env.example]: setup
- [Source: src/shared/exceptions/domain.exception.ts], [Source: src/shared/filters/all-exceptions.filter.ts]: errors
- [Source: src/workout/http/], [Source: src/workout/repositories/], [Source: src/*/migrations/]: API, queries, schema

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- The first clone and checks ran in the wrong folder by mistake: `npm ci` reinstalled the author's `node_modules`, and `wl-docs` was built from the author's folder. Its containers, volume and network were removed. The checks were redone in a clean copy under the project name `wl-docs-clean`.
- Unstable test: `workout-concurrency.e2e-spec.ts` failed with `read ECONNRESET` in 2 of 14 full e2e runs of the unchanged code with a known result. It passed 6 of 6 alone. Calling `listen` once in the test helper gave 10 of 10 passes, but so did 10 runs without it, so the cause is unknown.
- Password trap confirmed: the API retries, then exits with code 1.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created
- T1–T6 done.
- README examples come from a real run. Benchmark section not changed by the AI. Commands ran in the clean copy, except the 1,000,000-entry seed, which was not rerun.
- AI_WORKFLOW.md: rewritten as a short file at the author's request, with the author's four examples. The old detailed log was removed. This replaces T4's "leave the existing examples unchanged".
- T5: the author did not answer the questions one by one. They edited README.md and AI_WORKFLOW.md, committed them (`97b8476`) and said to finish the story. That is taken as confirmation.
- BMad flow (with `bmad-code-review`) added to AI_WORKFLOW.md at the author's request. No story file records a `bmad-code-review` run.
- AC 2 changed by the author: a folder tree replaces the Mermaid diagram.
- Not in the author's final README: env variable table (AC 3); request and response examples, pagination contract and error codes (AC 4, now in Swagger only where covered); timezone strategy (AC 7); concurrency section (AC 8); adding `stone` (AC 9); what each test suite covers (AC 10); `pg_trgm` and a migration job (AC 11); known limits.
- The committed Benchmark text no longer has the "Missed target" and "Limit" sections, and one 1,000,000-entry row says `pass` without its +102.2% miss. The AI did not make these changes.
- The commands were checked before the author's final edits. Final run of lint, typecheck and `npm test` passed (75 e2e tests). No changes under `src/`.
- `[[]]` in `entries` returns 500 only when `date` is sent; without it, 400.

### File List

- `README.md` (modified)
- `AI_WORKFLOW.md` (modified)
- `_bmad-output/implementation-artifacts/5-2-readme-and-ai-workflow-documentation.md` (modified)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (modified)
- `_bmad-output/planning-artifacts/architecture.md` (modified)

### Change Log

- 2026-12-02: T1–T4 drafted; waiting for the author's confirmation (T5).
- 2026-12-02: Author chose the examples and asked for a shorter AI_WORKFLOW.md. Rest of T5 still open.
- 2026-12-03: Author edited and committed the documents. Finished; status set to review.
