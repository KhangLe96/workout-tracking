# Story 5.1: Performance dataset and reproducible benchmark

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a reviewer,
I want to seed a 50,000+ entry history for one user and run a committed benchmark against the running stack,
so that I can verify the latency targets myself instead of taking them on trust.

## Acceptance Criteria

*Performance seed*

1. `npm run seed:perf` (`src/scripts/seed-perf.ts`) runs through the app context against the Docker stack. It inserts at least 50,000 entries for one fixed target user and prints that `userId`. It also inserts entries for several background users (FR49).
2. The counts are configurable and the README states the defaults. Raising the number of background users reaches at least 1,000,000 entries with no schema or query change (NFR7).
3. The data covers several years, mixes mapped and unmapped exercises, uses `kg` and `lb`, and has 1–6 sets per entry.
4. A seeded random generator makes the data. Seeding an empty database again gives the same dataset (database-generated ids and `createdAt` differ).
5. Rows are inserted in batches through the workout repositories, never one at a time.

*Benchmark*

6. `npm run benchmark` (`src/scripts/benchmark.ts`) uses built-in `fetch` and `performance.now()`, and adds no dependency. Warm-up requests are not counted. The README explains how to raise the throttle limit through env.
7. It reports p50 and p95 over N requests (configurable) for:
   - history, first page, no filter
   - history with each filter, and with all filters combined
   - history with `limit=100`
   - the last history page (via `page`), with and without filters
   - personal records, one range
   - personal records, two-range comparison
   - one bulk `POST` of 50 entries × 20 sets
8. It prints a Markdown table ready to paste into the README (NFR6).
   *(added by the author, 2026-12-02)* It also reports the main scenarios with 1, 10 and 25 parallel requests. These numbers are information, not pass/fail.

*Targets*

9. One request at a time, on the reference setup (`docker compose`, laptop with ≥ 4 cores and ≥ 8 GB RAM, one API instance):
   - history and PR p95 < 300 ms (NFR1, NFR2)
   - bulk p95 < 500 ms (NFR3)
   - last-page p95 at most 20% above first-page p95 (NFR4). *(author decision, 2026-12-02)* A miss on filtered pages is accepted. Report it in the README with the reason
10. If a target is missed, the slow query is studied with `EXPLAIN ANALYZE`, and a fix is proposed to the author before the story is closed.
11. The README's benchmark section records the final table and the machine spec.

*Faster exercise search (author decision, 2026-12-02)*

12. The history `exercise` filter searches the exercise catalog first, then picks workouts by exact name. Results stay the same, there is no migration, and `workout-history.e2e-spec.ts` passes unchanged. The README shows p95 before and after.

## Tasks / Subtasks

- [x] **T1. Perf seed** (AC 1–5): `seed-perf.ts`, the `seed:perf` npm script.
- [x] **T2. Benchmark** (AC 6–8): `benchmark.ts`, including `--concurrency`, its types, the `benchmark` npm script.
- [x] **T3. Run on the Docker stack** (AC 1–9)
  - [x] Check which database you are about to fill (see *Protect the author's data*).
  - [x] Seed a fresh database twice. The second run must skip. Compare the checksum with a second fresh database.
  - [x] Run the benchmark with the default data, then with 1,000,000 entries.
- [x] **T3b. Faster exercise search** (AC 12): after the "before" run in T3, change `findHistoryPage`, run the e2e tests, rebuild the image, reseed a fresh database and rerun the benchmark. Use these "after" numbers as the final table.
- [x] **T4. Missed targets** (AC 10): run `EXPLAIN ANALYZE`, propose a fix, **stop and wait for the author**. The NFR4 miss on filtered pages is already accepted.
- [x] **T5. README** (AC 2, 6, 11): create `README.md` with **only** the benchmark section. Story 5.2 writes the rest.
- [x] **T6. Verify**: `npm run build`, `lint`, `typecheck` and `npm test` pass. `dist/scripts/seed-perf.js` and `dist/scripts/benchmark.js` exist. Remove the "not built yet" notes for the two scripts in `architecture.md`.

## Dev Notes

### Read first

- **Expect to miss NFR4.** Trials on 2026-12-02 missed the 20% rule on filtered pages. Exercise search is also close to the 300 ms limit: its last page had a p95 of 192 ms in one run and 303 ms in another. Report that honestly. Don't hide it, loosen the target or make unapproved query changes.
- **No new packages, env variables, migrations or API changes.** The only approved query change is AC 12. Any other needs the author's approval in T4.
- **No automated tests for the scripts.** The author removed the seed test in 2.1, and scripts are checked by running them. Existing tests must still pass.
- **Reuse:** `seedExercises`, `normalizeExerciseName`, `UnitConversionService.toKg`, both repositories' `insertMany`, and `MAX_ENTRIES_PER_REQUEST` / `MAX_SETS_PER_ENTRY` / `MAX_HISTORY_LIMIT`.
- **Do not commit or push.** Leave the author's `CLAUDE.md`, `AI_WORKFLOW.md` and `testing-plans/` alone.

### Protect the author's data

The local `workout-tracking_db` container and its volume hold the author's data.

- Never run `docker compose down -v`, `TRUNCATE` or `DROP` on it.
- Don't seed it without asking.
- Use a separate database instead: a throwaway compose project (`docker compose -p wl-perf`, with its own volume) on a free `DB_PORT`. The API port is fixed at 3000, so it must be free.
- Shell variables override `.env`, so set every `DB_*` value explicitly.
- Remove only the containers, volumes and images you created.

### Files

| File | Action |
|---|---|
| `src/scripts/seed-perf.ts` | NEW |
| `src/scripts/benchmark.ts` | NEW |
| `src/workout/repositories/workout-entry.repository.ts` | UPDATE: only the `exercise` filter in `findHistoryPage` |
| `src/scripts/types/*.type.ts` | NEW: one type per file, only as needed |
| `package.json` | UPDATE: two npm scripts, nothing else |
| `README.md` | NEW: benchmark section only |
| `_bmad-output/planning-artifacts/architecture.md` | UPDATE: remove "not built yet" for the two scripts |

Scripts must stay in `src/scripts/`: a top-level folder would change the `dist/` layout and break Docker.

Both npm scripts follow `seed:exercises`:

```json
"seed:perf": "node --env-file-if-exists=.env -r ts-node/register -r tsconfig-paths/register src/scripts/seed-perf.ts",
"benchmark": "node --env-file-if-exists=.env -r ts-node/register -r tsconfig-paths/register src/scripts/benchmark.ts"
```

Read options with `parseArgs` from `node:util`, e.g. `npm run seed:perf -- --background-users 380`. It rejects unknown options. Also reject values that aren't positive whole numbers. `--background-users` may be 0.

### Existing code to preserve

`seed-exercises.ts` is imported, not changed. It exports `seedExercises(dataSource, muscleGroupCodes, exercises)`, which does nothing if the catalog has data. Its `bootstrap()` runs only when the file is started directly; use the same `require.main === module` guard.

Compose needs no change: it already passes `THROTTLE_LIMIT` from the environment to the API.

### Seed design (tested in the trial)

| Option | Default | Notes |
|---|---|---|
| `--entries` | 50000 | target user |
| `--background-users` | 20 | 380 gives exactly 1,000,000 total entries |
| `--background-entries` | 2500 | per background user |

Steps:

1. Start the app context as in `seed-exercises.ts`. Get the repositories and `UnitConversionService` with `app.get(...)`. This works even though the modules don't export them.
2. Call `seedExercises(...)`. Then add three unmapped exercises (trap 1).
3. If the target user has entries (`workoutEntryRepository.existsBy({ userId })`), log "skipped" and stop.
4. In **one transaction**, insert user by user in batches of 1,000 entries, each followed by its sets. Use `manager.withRepository(...)` like `WorkoutService`. A crash then leaves nothing half-seeded.
5. After the transaction, run `VACUUM ANALYZE` on the two workout tables. Postgres needs fresh statistics to choose good query plans. `VACUUM` can't run inside a transaction.
6. Print the target `userId` and the row counts, then close the app (also on failure) and exit non-zero if it failed.

Data rules:

- Target user: `0193b5c0-0000-7000-8000-00000000beef`. Background users: `0193b5c0-0000-7000-9000-` plus the number as 12 hex digits.
- Exercises: `exercises.json` plus the three unmapped ones, in file order, picked evenly. Don't read them from the database, where the order could vary.
- Dates: 1,826 days (5 years) ending **2026-11-30**, oldest first. Never use today's date. Work in UTC (`Date.UTC`, `toISOString().slice(0, 10)`).
- `performedAt` and `timezone` are `null`.
- Sets: 1–6 per entry, 1–15 reps, half `kg` and half `lb`. Weight is 4–80 plates × 2.5 kg or × 5 lb.
- Random numbers: `mulberry32(42)`, about 5 lines. Use one generator, called in a fixed order. `Math.random` and lodash `random` can't be seeded.
- Seed the target user first, so their data is the same whatever the background count is.

```typescript
function createRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}
```

Trial results: 100,000 entries in 32 s; 1,000,000 entries (3.5 million sets, 737 MB) in about 6.5 minutes. Two separate databases had an identical checksum for the target user (174,787 sets).

### Benchmark design

Options: `--requests` (200), `--warmup` (20), `--concurrency` (1), `--base-url` (`http://localhost:3000`).

- The default sends one request at a time. Targets are judged only on that run.
- `--concurrency 10` starts 10 workers. Each sends its next request as soon as its last one finishes, until `--requests` have been sent in total. Warm up first with the same number of workers.
- A parallel run covers only the 9 scenarios in *Parallel trial*. Its table shows p50, p95 and requests per second, with no pass/fail.
- The README shows the results for 1, 10 and 25.
- The clock covers the request **and** reading the whole body (`await response.text()`).
- p50/p95: sort the times and take item `ceil(p × n) - 1`.
- Any status other than 200 (201 for `POST`) stops the run. For 429, tell the user to raise `THROTTLE_LIMIT`.
- Before timing, check the target user has at least 50,000 entries. If not, say to run `seed:perf`.
- Get each last page from the response's `pagination.totalPages`. Don't hardcode it.
- Table columns: scenario, p50, p95, target, result. A last-page row compares itself with its own first page (same filters and `limit`) and shows both the 300 ms and the 20% result.
- Missed targets print in the table but don't fail the run: AC 10 requires analysis, not a crash.

| Scenario | Query |
|---|---|
| History, no filter | first and last page |
| Exercise | `exercise=press`, first and last |
| Dates | `from=2024-01-01&to=2024-12-31`, first and last |
| Muscle group | `muscleGroup=chest`, first and last |
| Unit | `unit=lb` |
| All combined | all of the above, first and last |
| `limit=100` | first and last |
| `limit=100` + exercise | first and last (slowest found) |
| PR, all time | `exercise=Bench Press` |
| PR, one range | year 2024 |
| PR, comparison | 2025 against 2024 |
| PR, all-time comparison | 2020-01-01 to 2026-12-31 twice (slowest case) |
| Bulk `POST` | 50 × 20 sets, **run last** |

Send the bulk writes to a **different** user (`…-00000000cafe`). Otherwise each run changes the history being measured. Each default run adds 11,000 entries and 220,000 sets for that user, so final README numbers should come from a freshly seeded database. The request is about 38 KB, well under the 1 MB limit.

### Trial results (2026-12-02)

i7-9750H; Docker had 6 CPUs and 7.8 GB; API and Postgres 18 in containers; requests from the host. p95 in ms. The 100k columns used 200 requests, the 1M column 100.

| Scenario | 100k first | 100k last | Last vs first | 1M last |
|---|---|---|---|---|
| No filter | 32.4 | 28.8 | −11% | 33.7 |
| Exercise | 108.5 | 191.6 | **+77%** | 113.7 |
| Dates | 13.6 | 16.8 | **+24%** | 53.7 |
| Muscle group | 14.5 | 21.8 | **+50%** | 54.9 |
| All combined | 16.3 | 17.5 | +7% | 22.0 |
| `limit=100` | 32.8 | 33.7 | +3% | 40.1 |
| `limit=100` + exercise | 105.8 | **242.5** | **+129%** | 159.6 |

| Scenario | 100k p95 | 1M p95 |
|---|---|---|
| PR, all time | 49.6 | 38.5 |
| PR, one range | 11.3 | 10.6 |
| PR, comparison | 19.8 | 11.8 |
| PR, all-time comparison | 54.9 | 39.0 |
| Bulk `POST` | 135.1 | 119.0 |

**Takeaways:** every time limit was met in these runs. The 20% rule fails with filters. Results vary between runs (the 1M run was sometimes faster), so differences of a few ms mean little. A reviewer's machine will give different numbers.

### Parallel trial (2026-12-02)

100,000 entries, same machine, 300 requests (150 for bulk). Numbers are p95 in ms; bold is over the one-request limit.

| Scenario | 1 at a time | 10 at once | 25 at once |
|---|---|---|---|
| History, first page | 28 | 99 | 156 |
| History, last page | 33 | 104 | **854** |
| Muscle group, last page | 38 | 81 | 152 |
| Exercise, first page | 105 | 231 | **621** |
| Exercise, last page | **303** | **674** | **1275** |
| Exercise, last page, `limit=100` | 234 | **730** | **1282** |
| PR, all time | 65 | **399** | **1437** |
| PR, comparison | 19 | 140 | **350** |
| Bulk `POST` | 196 | **597** | **1498** |

With the catalog-first search (patched copy):

| Scenario | 1 at a time | 10 at once | 25 at once |
|---|---|---|---|
| Exercise, first page | 18 | 75 | 172 |
| Exercise, last page | 33 | 220 | 232 |
| Exercise, last page, `limit=100` | 39 | 234 | 293 |

- Both versions returned the same bytes for one check: the last page of `exercise=press`. No errors were logged.
- The fix still misses the 20% rule (18 → 33 ms).
- The fix does nothing for PRs, bulk saves or the plain last page under load.
- Each cell is one run. The client, API and database shared one laptop, so expect noise.
- Causes of the slow parallel results were not studied. Don't state them as facts.

### Why filtered last pages are slow, and the approved fix

The first page stops after 20 matches. The last page must find every match first, then sort or skip them. The `COUNT` behind `total` also reads every match, on every page. For `exercise=press`, Postgres runs `ILIKE` on tens of thousands of names: about 45–95 ms, up to twice per request.

| Fix | Trial result | Verdict |
|---|---|---|
| `pg_trgm` index (the epic's example) | 100k: exercise last page 192 → 94 ms. 1M: 114 → 149 ms, no gain. It finds every user's matches, then discards most. | Not recommended |
| **Search the catalog first:** `exerciseName IN (SELECT normalizedName FROM exercise WHERE normalizedName ILIKE …)` | At 1M, database time only: page 47 → 13 ms, count 44 → 9 ms. At 100k through the API, last page p95: 303 → 33 ms | **Approved (AC 12).** Same results thanks to the FK. No migration. Changes only `findHistoryPage` |
| Keyset pagination | Not measured | Needs an API change that the author rejected in 3.1 |

Searching the catalog first makes these requests faster, but **doesn't meet the 20% rule** (18 → 33 ms in the parallel trial), because the last page still finds every match. The author accepted the miss on filtered pages on 2026-12-02, so keep page numbers. The README must say that NFR4 is missed there, and why. Any other missed target still goes to the author.

The fix is approved (AC 12). Put the name search in a subquery on `ExerciseEntity`, and set `exercisePattern` with `setParameter` on the main query. Keep the `LIKE` escaping (NFR15) and bound parameters, use the existing `EXISTS` subquery as the pattern, rerun `workout-history.e2e-spec.ts` unchanged, and record before/after numbers.

### Traps

1. **Every catalog exercise is mapped** (32 of 32), and a workout must use a catalog exercise (FK). To meet AC 3, the seed adds `Farmer Walk`, `Sled Push` and `Turkish Get Up` with no muscle groups, using `ExerciseRepository.upsert(rows, ['normalizedName'])`. Do it **after** `seedExercises`, which skips a catalog that isn't empty. Don't add them to `exercises.json`.
2. **Postgres allows 65,535 parameters per statement.** A set row uses 5, so 13,107 rows at most. Batches of 1,000 entries give at most 6,000 set rows.
3. **The throttle default is 100 requests a minute.** The benchmark fails without `THROTTLE_LIMIT=1000000 docker compose up -d`.
4. **Two ways to run the seed.** On the host, `npm run seed:perf` needs `DB_PASSWORD`, which has no default: Compose uses `postgres`, but `.env.example` says `change-me`. Document one path that works on a fresh clone. The script also runs in the container, which needs no `.env`: `docker compose exec api node dist/scripts/seed-perf.js`.
5. **An old API image.** Use `docker compose up --build`, or you measure old code.
6. **An exercise renamed or deleted in the database** breaks the FK. Let the seed fail; the transaction leaves no rows.

### README benchmark section

- Prerequisites, and the exact commands from a fresh clone: start with a raised limit, seed, benchmark. Run them yourself.
- Seed and benchmark options with defaults, and the 1,000,000-entry command.
- Machine spec: CPU, RAM, Docker's CPU/RAM limits, Postgres and Node versions, date.
- Final results table, the NFR4 outcome, and what was decided.

### Coding rules that apply here (from CLAUDE.md)

- Explicit arrow functions with lodash. Use `range`, `chunk`, `sortBy`, `sumBy` where they fit.
- More than 4 parameters → one params object with a `…ParamsType`. One type per file in `src/scripts/types/`.
- `for..of` is right for sequential `await`s; otherwise prefer `map`/`reduce`.
- Callers above callees. Booleans read as questions. No single-use helper files.
- The `VACUUM ANALYZE` in the script is the only raw SQL; the rule against raw SQL covers services.
- Prettier: 4 spaces, 120 columns, single quotes, no trailing commas.

### Lessons from earlier stories

- 2.1: seeding code stays in `src/scripts/`. JSON is imported by relative path so the build copies it.
- 2.2: `insertMany` fills generated ids into the entities you pass, so sets can use `entry.id`.
- 4.1: one exercise holding all 50,000 entries takes 613 ms. This dataset spreads them over 35, about 1,430 each. State this limit in the README.

### Differences from the epic

- Parallel runs were added at the author's request.
- Unmapped exercises come from the perf seed (trap 1).
- "Same dataset" excludes database-generated ids and `createdAt`.
- AC 12 was added by the author. The fix is not `pg_trgm`, because the trial showed no gain at 1M.

### Questions for the author

Work can start without answers.

1. **Unmapped exercises:** is it fine that the perf seed adds three to the catalog? Default: yes.
2. ~~**NFR4:** accept the miss on filtered pages, or change pagination?~~ Answered 2026-12-02: accept it and document it.
3. ~~**Exercise search:** apply the faster catalog-first query?~~ Answered 2026-12-02: yes (AC 12).
4. **Parallel load:** set a target for it? Default: no, report the numbers only.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 5.1]: acceptance criteria
- [Source: _bmad-output/planning-artifacts/prd.md#Performance]: NFR1–NFR7
- [Source: _bmad-output/planning-artifacts/architecture.md#Validation Issues Addressed]: item 10, pagination trade-offs
- [Source: _bmad-output/planning-artifacts/architecture.md#Structure Patterns]: script location
- [Source: _bmad-output/implementation-artifacts/4-1-personal-records-with-date-range-comparison.md#Repository]: PR speed
- [Source: src/scripts/seed-exercises.ts]: app-context pattern and `seedExercises`
- [Source: src/workout/repositories/workout-entry.repository.ts]: `insertMany`, `findHistoryPage`
- [Source: CLAUDE.md]: coding rules

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

Measured 2026-12-02 on a throwaway `wl-perf` compose project. The author's database was not used.

**100k, before AC 12**

| Scenario | p50 (ms) | p95 (ms) | Target | Result |
|---|---|---|---|---|
| History, no filter, first page | 19.8 | 31.1 | p95 < 300 ms | pass |
| History, no filter, last page | 20.8 | 28.7 | p95 < 300 ms; at most 20% above first page | pass; -7.8% pass |
| History, exercise, first page | 86.8 | 105.1 | p95 < 300 ms | pass |
| History, exercise, last page | 170.7 | 216.7 | p95 < 300 ms; at most 20% above first page | pass; +106.2% **miss** |
| History, dates, first page | 10.1 | 14.3 | p95 < 300 ms | pass |
| History, dates, last page | 14.3 | 18.5 | p95 < 300 ms; at most 20% above first page | pass; +29.6% **miss** |
| History, muscle group, first page | 16.2 | 20.6 | p95 < 300 ms | pass |
| History, muscle group, last page | 17.5 | 26.8 | p95 < 300 ms; at most 20% above first page | pass; +30.0% **miss** |
| History, unit, first page | 15.3 | 18.9 | p95 < 300 ms | pass |
| History, all filters, first page | 13.9 | 19.9 | p95 < 300 ms | pass |
| History, all filters, last page | 12.4 | 17.0 | p95 < 300 ms; at most 20% above first page | pass; -14.6% pass |
| History, limit=100, first page | 22.3 | 26.2 | p95 < 300 ms | pass |
| History, limit=100, last page | 27.7 | 32.9 | p95 < 300 ms; at most 20% above first page | pass; +25.5% **miss** |
| History, limit=100 + exercise, first page | 92.5 | 108.1 | p95 < 300 ms | pass |
| History, limit=100 + exercise, last page | 180.9 | 248.8 | p95 < 300 ms; at most 20% above first page | pass; +130.2% **miss** |
| PR, all time | 44.0 | 52.7 | p95 < 300 ms | pass |
| PR, one range | 10.0 | 12.9 | p95 < 300 ms | pass |
| PR, comparison | 10.7 | 13.7 | p95 < 300 ms | pass |
| PR, all-time comparison | 46.7 | 58.0 | p95 < 300 ms | pass |
| Bulk POST, 50 × 20 sets | 97.5 | 138.3 | p95 < 500 ms | pass |

**1M, before AC 12**

| Scenario | p50 (ms) | p95 (ms) | Target | Result |
|---|---|---|---|---|
| History, no filter, first page | 13.4 | 18.4 | p95 < 300 ms | pass |
| History, no filter, last page | 47.3 | 57.7 | p95 < 300 ms; at most 20% above first page | pass; +213.0% **miss** |
| History, exercise, first page | 45.2 | 53.0 | p95 < 300 ms | pass |
| History, exercise, last page | 88.2 | 100.0 | p95 < 300 ms; at most 20% above first page | pass; +88.8% **miss** |
| History, dates, first page | 9.0 | 13.1 | p95 < 300 ms | pass |
| History, dates, last page | 7.8 | 10.5 | p95 < 300 ms; at most 20% above first page | pass; -19.5% pass |
| History, muscle group, first page | 15.2 | 21.1 | p95 < 300 ms | pass |
| History, muscle group, last page | 18.4 | 21.7 | p95 < 300 ms; at most 20% above first page | pass; +2.6% pass |
| History, unit, first page | 13.5 | 16.8 | p95 < 300 ms | pass |
| History, all filters, first page | 12.0 | 15.2 | p95 < 300 ms | pass |
| History, all filters, last page | 12.4 | 18.7 | p95 < 300 ms; at most 20% above first page | pass; +23.3% **miss** |
| History, limit=100, first page | 16.6 | 23.9 | p95 < 300 ms | pass |
| History, limit=100, last page | 53.5 | 63.5 | p95 < 300 ms; at most 20% above first page | pass; +166.3% **miss** |
| History, limit=100 + exercise, first page | 50.3 | 54.8 | p95 < 300 ms | pass |
| History, limit=100 + exercise, last page | 93.3 | 114.4 | p95 < 300 ms; at most 20% above first page | pass; +108.7% **miss** |
| PR, all time | 28.7 | 33.5 | p95 < 300 ms | pass |
| PR, one range | 8.9 | 10.8 | p95 < 300 ms | pass |
| PR, comparison | 10.0 | 12.5 | p95 < 300 ms | pass |
| PR, all-time comparison | 30.0 | 42.9 | p95 < 300 ms | pass |
| Bulk POST, 50 × 20 sets | 90.7 | 103.3 | p95 < 500 ms | pass |

**1M, after AC 12**

| Scenario | p50 (ms) | p95 (ms) | Target | Result |
|---|---|---|---|---|
| History, no filter, first page | 15.9 | 35.3 | p95 < 300 ms | pass |
| History, no filter, last page | 59.7 | 71.5 | p95 < 300 ms; at most 20% above first page | pass; +102.2% **miss** |
| History, exercise, first page | 16.4 | 23.7 | p95 < 300 ms | pass |
| History, exercise, last page | 20.6 | 28.3 | p95 < 300 ms; at most 20% above first page | pass; +19.0% pass |
| History, dates, first page | 10.0 | 14.0 | p95 < 300 ms | pass |
| History, dates, last page | 8.5 | 12.3 | p95 < 300 ms; at most 20% above first page | pass; -12.1% pass |
| History, muscle group, first page | 19.9 | 26.7 | p95 < 300 ms | pass |
| History, muscle group, last page | 19.1 | 24.5 | p95 < 300 ms; at most 20% above first page | pass; -8.0% pass |
| History, unit, first page | 13.1 | 18.3 | p95 < 300 ms | pass |
| History, all filters, first page | 11.0 | 14.7 | p95 < 300 ms | pass |
| History, all filters, last page | 10.4 | 14.8 | p95 < 300 ms; at most 20% above first page | pass; +1.1% pass |
| History, limit=100, first page | 18.9 | 23.5 | p95 < 300 ms | pass |
| History, limit=100, last page | 62.3 | 76.8 | p95 < 300 ms; at most 20% above first page | pass; +227.3% **miss** |
| History, limit=100 + exercise, first page | 23.7 | 32.4 | p95 < 300 ms | pass |
| History, limit=100 + exercise, last page | 24.9 | 30.4 | p95 < 300 ms; at most 20% above first page | pass; -6.1% pass |
| PR, all time | 34.5 | 45.2 | p95 < 300 ms | pass |
| PR, one range | 10.5 | 14.3 | p95 < 300 ms | pass |
| PR, comparison | 11.9 | 18.8 | p95 < 300 ms | pass |
| PR, all-time comparison | 41.8 | 61.1 | p95 < 300 ms | pass |
| Bulk POST, 50 × 20 sets | 117.3 | 163.5 | p95 < 500 ms | pass |

**100k, after AC 12**

| Scenario | p50 (ms) | p95 (ms) | Target | Result |
|---|---|---|---|---|
| History, no filter, first page | 17.9 | 24.1 | p95 < 300 ms | pass |
| History, no filter, last page | 23.8 | 42.2 | p95 < 300 ms; at most 20% above first page | pass; +75.2% **miss** |
| History, exercise, first page | 19.1 | 24.6 | p95 < 300 ms | pass |
| History, exercise, last page | 21.0 | 26.2 | p95 < 300 ms; at most 20% above first page | pass; +6.6% pass |
| History, dates, first page | 9.7 | 13.2 | p95 < 300 ms | pass |
| History, dates, last page | 13.5 | 17.4 | p95 < 300 ms; at most 20% above first page | pass; +32.0% **miss** |
| History, muscle group, first page | 16.3 | 20.6 | p95 < 300 ms | pass |
| History, muscle group, last page | 17.4 | 22.1 | p95 < 300 ms; at most 20% above first page | pass; +7.6% pass |
| History, unit, first page | 16.5 | 21.3 | p95 < 300 ms | pass |
| History, all filters, first page | 11.6 | 17.0 | p95 < 300 ms | pass |
| History, all filters, last page | 10.7 | 14.9 | p95 < 300 ms; at most 20% above first page | pass; -12.5% pass |
| History, limit=100, first page | 22.0 | 27.8 | p95 < 300 ms | pass |
| History, limit=100, last page | 27.4 | 32.7 | p95 < 300 ms; at most 20% above first page | pass; +17.3% pass |
| History, limit=100 + exercise, first page | 24.5 | 29.8 | p95 < 300 ms | pass |
| History, limit=100 + exercise, last page | 26.6 | 36.8 | p95 < 300 ms; at most 20% above first page | pass; +23.8% **miss** |
| PR, all time | 44.2 | 51.1 | p95 < 300 ms | pass |
| PR, one range | 9.3 | 11.4 | p95 < 300 ms | pass |
| PR, comparison | 10.7 | 13.7 | p95 < 300 ms | pass |
| PR, all-time comparison | 45.7 | 63.6 | p95 < 300 ms | pass |
| Bulk POST, 50 × 20 sets | 98.5 | 131.2 | p95 < 500 ms | pass |

**100k, after, 10 parallel**

| Scenario | p50 (ms) | p95 (ms) | Requests/s |
|---|---|---|---|
| History, no filter, first page | 59.7 | 87.7 | 163.4 |
| History, no filter, last page | 59.5 | 80.1 | 163.4 |
| History, exercise, first page | 56.7 | 81.9 | 172.7 |
| History, exercise, last page | 60.1 | 95.5 | 155.6 |
| History, muscle group, last page | 57.1 | 93.6 | 164.4 |
| History, limit=100 + exercise, last page | 105.6 | 164.2 | 82.7 |
| PR, all time | 98.7 | 137.1 | 98.4 |
| PR, comparison | 34.0 | 49.8 | 281.9 |
| Bulk POST, 50 × 20 sets | 514.3 | 714.0 | 18.9 |

**100k, after, 25 parallel**

| Scenario | p50 (ms) | p95 (ms) | Requests/s |
|---|---|---|---|
| History, no filter, first page | 147.7 | 192.2 | 161.6 |
| History, no filter, last page | 155.6 | 212.9 | 152.1 |
| History, exercise, first page | 120.8 | 142.7 | 204.5 |
| History, exercise, last page | 144.5 | 212.3 | 161.9 |
| History, muscle group, last page | 113.8 | 138.3 | 214.7 |
| History, limit=100 + exercise, last page | 253.8 | 281.3 | 99.4 |
| PR, all time | 218.3 | 263.9 | 111.4 |
| PR, comparison | 91.5 | 125.3 | 260.5 |
| Bulk POST, 50 × 20 sets | 1142.2 | 1446.1 | 21.5 |

**T4, unfiltered last page (`EXPLAIN ANALYZE`, single runs).** 1M: Postgres reads the user's 50,000 entries, sorts them on disk (3.4 MB), then skips to the page: 77 ms (`limit=20`), 47 ms (`limit=100`). 100k: it walks the index and needs no sort: 9 ms. Possible fix, tried in SQL only: find the page ids from the index, then fetch those rows. 1M: 9 ms. 100k: 13 ms, so no gain there.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created

- T1–T3b done. Three fresh databases gave the same target-user checksum; a second seed skipped. AC 12: 11 sample responses were identical before and after, 45 unit and 75 e2e tests pass unchanged.
- Two small shared files were added that the Files table does not list (`perf.constant.ts`, `whole-number-option.helper.ts`). `benchmark.ts` cannot import `seed-perf.ts`, because that loads `AppModule` and requires `DB_PASSWORD`.
- T4: unfiltered last pages also miss the 20% rule. The author accepted this on 2026-12-02; the README explains it.
- T5/T6: the README commands were run in a clean copy without `.env` (with another database port). Build, lint, typecheck and all 120 tests pass. The final README table is the first fresh-database run after AC 12; the clean-copy run also met every time limit.

### File List

- `package.json` (modified)
- `src/scripts/seed-perf.ts` (new)
- `src/scripts/benchmark.ts` (new)
- `src/scripts/constants/perf.constant.ts` (new)
- `src/scripts/helpers/whole-number-option.helper.ts` (new)
- `src/scripts/types/seed-perf-options.type.ts` (new)
- `src/scripts/types/perf-user.type.ts` (new)
- `src/scripts/types/benchmark-options.type.ts` (new)
- `src/scripts/types/benchmark-scenario.type.ts` (new)
- `src/scripts/types/benchmark-result.type.ts` (new)
- `src/workout/repositories/workout-entry.repository.ts` (modified)
- `README.md` (new)
- `_bmad-output/planning-artifacts/architecture.md` (modified)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (modified)

## Change Log

- 2026-12-02: Added the performance seed, benchmark, faster exercise search and README benchmark section. Status: review.
