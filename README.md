# Workout Tracking API

A REST API for logging gym workouts. A coach's app or a client's app can use it to:

-   **Log workouts.** Save many exercises and sets in one request, in kg or lb.
-   **Browse history.** Filter by exercise, dates and muscle group. Show weights in either unit.
-   **See personal records (PRs).** Best weight, best set volume and best estimated one-rep max, with a comparison
    between two date ranges.

There is no login. The `userId` in the URL can be any UUID.

## Contents

1. [Quick start](#quick-start)
2. [Architecture](#architecture)
3. [API](#api)
4. [Technology choices](#technology-choices)
5. [Database schema](#database-schema)
6. [Testing](#testing)
7. [Trade-offs and what changes at scale](#trade-offs-and-what-changes-at-scale)
8. [Benchmark](#benchmark)

How AI was used: [AI_WORKFLOW.md](AI_WORKFLOW.md).

## Quick start

### Option 1: everything in Docker

You need Docker with Compose. Ports 3000 and 5432 must be free. Don't create a `.env` file.

```bash
docker compose up -d --build
```

This starts PostgreSQL, creates the tables, adds 32 exercises and starts the API. When it is ready, this answers with
`"status":"ok"`:

```bash
curl localhost:3000/health
```

Interactive API docs: <http://localhost:3000/api/docs>

-   **Port 5432 is busy?** Use `DB_PORT=55433 docker compose up -d --build`.
-   **You changed the code?** Keep `--build`. Without it, Compose can start the old image.

### Option 2: local development

You need Docker with Compose and Node.js (tested with 26). Only the database runs in Docker. If the API container is
running, stop it first, because both use port 3000.

```bash
cp .env.example .env
docker compose up -d db
npm ci
npm run seed:exercises
npm run start:dev
```

## Architecture

The app uses a **modular architecture** with **dependency injection (DI)**. The goal is high cohesion and low coupling:

-   **High cohesion:** each module holds everything for one business area. For example, `workout/` holds logging,
    history and personal records, because all three work on the same tables.
-   **Low coupling:** a module imports the modules it needs, and NestJS injects their exported services into
    constructors. For example, `WorkoutModule` imports `ExerciseModule` and gets `ExerciseService`. It cannot inject
    `ExerciseRepository`, because that is not exported.

The code is organized as **package by feature**, not package by layer. There is no single `controllers/` or `services/`
folder for the whole app. Each feature has its own, so most changes stay inside one folder.

```text
src/
├── main.ts                  starts the app
├── app.module.ts            connects the modules
│
├── workout/                 FEATURE: log workouts, history, personal records
│   ├── workout.module.ts
│   ├── http/
│   │   ├── controllers/     read the request, call a service
│   │   ├── dto/             request and response shapes, input validation
│   │   └── mappers/         build the response: convert units, round
│   ├── services/            business rules
│   ├── repositories/        all database queries
│   ├── entities/            database tables
│   ├── migrations/
│   ├── constants/  enums/  types/
│   └── tests/
│
├── exercise/                FEATURE: exercise catalog and muscle groups
│   ├── exercise.module.ts
│   ├── services/
│   ├── repositories/
│   ├── entities/
│   ├── migrations/
│   ├── helpers/  types/
│   └── tests/
│
├── unit/                    FEATURE: weight units (kg, lb)
│   ├── unit.module.ts
│   ├── services/
│   ├── validators/
│   ├── constants/
│   └── tests/
│
├── health/                  FEATURE: health check
│   ├── health.module.ts
│   ├── http/controllers/
│   └── tests/
│
├── shared/                  used by every feature: config, database setup, errors, validation
└── scripts/                 seed data and benchmark
```

Inside a feature, a request goes through controller → service → repository. The mapper then builds the response.

Each request gets one log line. Bodies and query strings are never logged.

## API

| Endpoint                                     | Does         | Success                                   |
| -------------------------------------------- | ------------ | ----------------------------------------- |
| `POST /api/v1/users/:userId/workouts`        | log workouts | `201 { data }`                            |
| `GET /api/v1/users/:userId/workouts`         | history      | `200 { data, pagination }`                |
| `GET /api/v1/users/:userId/personal-records` | PRs          | `200 { data, meta }`                      |
| `GET /health`                                | health check | `200`, or `503` when the database is down |

Interactive docs (with the app running): <http://localhost:3000/api/docs>

## Technology choices

**NestJS.** The brief recommends it. Its modules, dependency injection, validation and OpenAPI support fit the layers
above.

**PostgreSQL 18**, because it has:

-   transactions, so a request is saved fully or not at all
-   foreign keys, so every workout points to a real exercise
-   window functions, so PRs are found inside the database
-   exact `numeric` weights, with no floating-point storage errors

## Database schema

| Table                   | What it holds                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `workout_entry`         | one exercise on one day for one user. `exerciseName` is a foreign key to `exercise.normalizedName`        |
| `workout_set`           | one set. `weight numeric(10,3)` and `unit` as sent, plus `weightKg numeric(12,6)`. Deleted with its entry |
| `exercise`              | `name` for display, unique `normalizedName`                                                               |
| `muscle_group`          | unique `code`                                                                                             |
| `exercise_muscle_group` | links exercises and muscle groups, many to many                                                           |

### Why link by normalized name

`normalizedName` is the name trimmed and in lower case. The foreign key means a workout can't name an unknown exercise.
An exercise that has workouts can't be deleted, and its `normalizedName` can't be changed.

### Indexes

Query plans were checked with `EXPLAIN` on 100,000 entries.

| Index                                               | Serves                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `IDX_workout_entry_userId_workoutDate_id`           | history order, date filter and first pages. It is stored ascending and read backwards    |
| `IDX_workout_entry_userId_exerciseName_workoutDate` | PRs, and the count for the `exercise` filter                                             |
| `IDX_workout_set_entryId`                           | the sets of an entry                                                                     |
| `UQ_exercise_normalizedName`                        | unique names; target of the foreign key; used on the first page of the `exercise` filter |
| `UQ_muscle_group_code`                              | unique codes                                                                             |

## Testing

```bash
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run test:e2e
```

-   `test:unit` needs no Docker.
-   `test:e2e` needs Docker. It starts its own PostgreSQL and removes it afterwards.
-   `npm test` runs both. GitHub Actions runs all the steps above on every push and pull request.

### Code coverage

| Command                 | Tests          | Needs Docker | Report                     |
| ----------------------- | -------------- | ------------ | -------------------------- |
| `npm run test:cov:unit` | unit           | no           | `coverage/unit/index.html` |
| `npm run test:cov:e2e`  | e2e            | yes          | `coverage/e2e/index.html`  |
| `npm run test:cov`      | both, combined | yes          | `coverage/all/index.html`  |

## Trade-offs and what changes at scale

| Topic          | Today                               | Becomes a problem when                                      | Then                                                                                                                                            |
| -------------- | ----------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Login          | none; anyone can use any `userId`   | real users have data                                        | add login and coach–client permissions                                                                                                          |
| Rate limits    | counted in memory, per API instance | there is more than one instance                             | share the counts in Redis                                                                                                                       |
| PRs            | calculated on each read             | one exercise has a huge history: 50,000 entries took 613 ms | cache or precompute them                                                                                                                        |
| Client retries | a repeated request is saved twice   | networks are unreliable                                     | add idempotency keys                                                                                                                            |
| Deep pages     | skipping rows gets slower           | users have very long histories                              | cursor pagination (continue after the last row seen). It skips nothing, but removes page numbers and changes the API, so page numbers were kept |

## Benchmark

### Run it

You need Docker with Compose, Node.js (tested with 26) and free ports 3000 and 5432 (set `DB_PORT` to use another
database port). From a fresh clone:

```bash
npm ci
THROTTLE_LIMIT=1000000 docker compose up -d --build
docker compose exec api node dist/scripts/seed-perf.js
npm run benchmark
```

-   `THROTTLE_LIMIT` raises the limit of 100 requests a minute, which would stop the benchmark.
-   If the API is not ready yet, wait until `curl localhost:3000/health` answers.
-   The seed prints the target `userId` (`0193b5c0-0000-7000-8000-00000000beef`). It skips if that user already has
    entries.
-   The seed also runs on the host: `DB_PASSWORD=postgres npm run seed:perf`. The database settings must match the ones
    Compose uses.
-   Each default benchmark run adds 11,000 entries and 220,000 sets for a separate user. For comparable numbers, use a
    freshly seeded database.

### Options

| `seed-perf` option     | Default | Meaning                     |
| ---------------------- | ------- | --------------------------- |
| `--entries`            | 50000   | entries of the target user  |
| `--background-users`   | 20      | other users (0 or more)     |
| `--background-entries` | 2500    | entries per background user |

| `benchmark` option | Default                 | Meaning                                                                           |
| ------------------ | ----------------------- | --------------------------------------------------------------------------------- |
| `--requests`       | 200                     | measured requests per scenario                                                    |
| `--warmup`         | 20                      | uncounted requests per scenario                                                   |
| `--concurrency`    | 1                       | parallel requests; above 1, only the main scenarios run and no targets are judged |
| `--base-url`       | `http://localhost:3000` | API address                                                                       |

The seed inserts 100,000 entries by default. For 1,000,000, with no schema or query change, seed an empty database with:

```bash
docker compose exec api node dist/scripts/seed-perf.js --background-users 380
```

Parallel run: `npm run benchmark -- --concurrency 10`

### Test machine

Measured on 2026-12-02: Intel Core i7-9750H, 16 GB RAM. Docker had 6 CPUs and 7.8 GB. PostgreSQL 18 and one API instance
(Node 26) ran in Docker Compose; the benchmark ran on the host, also with Node 26. Your numbers will differ, and they
vary between runs.

### Results: 100,000 entries, one request at a time

| Scenario                                  | p50 (ms) | p95 (ms) | Target                                     | Result                |
| ----------------------------------------- | -------- | -------- | ------------------------------------------ | --------------------- |
| History, no filter, first page            | 17.9     | 24.1     | p95 < 300 ms                               | pass                  |
| History, no filter, last page             | 23.8     | 42.2     | p95 < 300 ms; at most 20% above first page | pass; +75.2% **miss** |
| History, exercise, first page             | 19.1     | 24.6     | p95 < 300 ms                               | pass                  |
| History, exercise, last page              | 21.0     | 26.2     | p95 < 300 ms; at most 20% above first page | pass; +6.6% pass      |
| History, dates, first page                | 9.7      | 13.2     | p95 < 300 ms                               | pass                  |
| History, dates, last page                 | 13.5     | 17.4     | p95 < 300 ms; at most 20% above first page | pass; +32.0% **miss** |
| History, muscle group, first page         | 16.3     | 20.6     | p95 < 300 ms                               | pass                  |
| History, muscle group, last page          | 17.4     | 22.1     | p95 < 300 ms; at most 20% above first page | pass; +7.6% pass      |
| History, unit, first page                 | 16.5     | 21.3     | p95 < 300 ms                               | pass                  |
| History, all filters, first page          | 11.6     | 17.0     | p95 < 300 ms                               | pass                  |
| History, all filters, last page           | 10.7     | 14.9     | p95 < 300 ms; at most 20% above first page | pass; -12.5% pass     |
| History, limit=100, first page            | 22.0     | 27.8     | p95 < 300 ms                               | pass                  |
| History, limit=100, last page             | 27.4     | 32.7     | p95 < 300 ms; at most 20% above first page | pass; +17.3% pass     |
| History, limit=100 + exercise, first page | 24.5     | 29.8     | p95 < 300 ms                               | pass                  |
| History, limit=100 + exercise, last page  | 26.6     | 36.8     | p95 < 300 ms; at most 20% above first page | pass; +23.8% **miss** |
| PR, all time                              | 44.2     | 51.1     | p95 < 300 ms                               | pass                  |
| PR, one range                             | 9.3      | 11.4     | p95 < 300 ms                               | pass                  |
| PR, comparison                            | 10.7     | 13.7     | p95 < 300 ms                               | pass                  |
| PR, all-time comparison                   | 45.7     | 63.6     | p95 < 300 ms                               | pass                  |
| Bulk POST, 50 × 20 sets                   | 98.5     | 131.2    | p95 < 500 ms                               | pass                  |

### Results: 1,000,000 entries, one request at a time

| Scenario                                  | p50 (ms) | p95 (ms) | Target                                     | Result                 |
| ----------------------------------------- | -------- | -------- | ------------------------------------------ | ---------------------- |
| History, no filter, first page            | 15.9     | 35.3     | p95 < 300 ms                               | pass                   |
| History, no filter, last page             | 59.7     | 71.5     | p95 < 300 ms; at most 20% above first page | pass                   |
| History, exercise, first page             | 16.4     | 23.7     | p95 < 300 ms                               | pass                   |
| History, exercise, last page              | 20.6     | 28.3     | p95 < 300 ms; at most 20% above first page | pass; +19.0% pass      |
| History, dates, first page                | 10.0     | 14.0     | p95 < 300 ms                               | pass                   |
| History, dates, last page                 | 8.5      | 12.3     | p95 < 300 ms; at most 20% above first page | pass; -12.1% pass      |
| History, muscle group, first page         | 19.9     | 26.7     | p95 < 300 ms                               | pass                   |
| History, muscle group, last page          | 19.1     | 24.5     | p95 < 300 ms; at most 20% above first page | pass; -8.0% pass       |
| History, unit, first page                 | 13.1     | 18.3     | p95 < 300 ms                               | pass                   |
| History, all filters, first page          | 11.0     | 14.7     | p95 < 300 ms                               | pass                   |
| History, all filters, last page           | 10.4     | 14.8     | p95 < 300 ms; at most 20% above first page | pass; +1.1% pass       |
| History, limit=100, first page            | 18.9     | 23.5     | p95 < 300 ms                               | pass                   |
| History, limit=100, last page             | 62.3     | 76.8     | p95 < 300 ms; at most 20% above first page | pass; +227.3% **miss** |
| History, limit=100 + exercise, first page | 23.7     | 32.4     | p95 < 300 ms                               | pass                   |
| History, limit=100 + exercise, last page  | 24.9     | 30.4     | p95 < 300 ms; at most 20% above first page | pass; -6.1% pass       |
| PR, all time                              | 34.5     | 45.2     | p95 < 300 ms                               | pass                   |
| PR, one range                             | 10.5     | 14.3     | p95 < 300 ms                               | pass                   |
| PR, comparison                            | 11.9     | 18.8     | p95 < 300 ms                               | pass                   |
| PR, all-time comparison                   | 41.8     | 61.1     | p95 < 300 ms                               | pass                   |
| Bulk POST, 50 × 20 sets                   | 117.3    | 163.5    | p95 < 500 ms                               | pass                   |

### Faster exercise search

The `exercise` filter now searches the exercise catalog first, then picks workouts by exact name. p95 in ms:

| Scenario                                  | 100,000: before | 100,000: after | 1,000,000: before | 1,000,000: after |
| ----------------------------------------- | --------------- | -------------- | ----------------- | ---------------- |
| History, exercise, first page             | 105.1           | 24.6           | 53.0              | 23.7             |
| History, exercise, last page              | 216.7           | 26.2           | 100.0             | 28.3             |
| History, limit=100 + exercise, first page | 108.1           | 29.8           | 54.8              | 32.4             |
| History, limit=100 + exercise, last page  | 248.8           | 36.8           | 114.4             | 30.4             |

### Parallel requests (information only, no target)

100,000 entries. The client, API and database shared one laptop.

| Scenario                                 | 1 at a time, p95 (ms) | 10 at once, p95 (ms) | 25 at once, p95 (ms) | 10 at once, requests/s | 25 at once, requests/s |
| ---------------------------------------- | --------------------- | -------------------- | -------------------- | ---------------------- | ---------------------- |
| History, no filter, first page           | 24.1                  | 87.7                 | 192.2                | 163.4                  | 161.6                  |
| History, no filter, last page            | 42.2                  | 80.1                 | 212.9                | 163.4                  | 152.1                  |
| History, exercise, first page            | 24.6                  | 81.9                 | 142.7                | 172.7                  | 204.5                  |
| History, exercise, last page             | 26.2                  | 95.5                 | 212.3                | 155.6                  | 161.9                  |
| History, muscle group, last page         | 22.1                  | 93.6                 | 138.3                | 164.4                  | 214.7                  |
| History, limit=100 + exercise, last page | 36.8                  | 164.2                | 281.3                | 82.7                   | 99.4                   |
| PR, all time                             | 51.1                  | 137.1                | 263.9                | 98.4                   | 111.4                  |
| PR, comparison                           | 13.7                  | 49.8                 | 125.3                | 281.9                  | 260.5                  |
| Bulk POST, 50 × 20 sets                  | 131.2                 | 714.0                | 1446.1               | 18.9                   | 21.5                   |
