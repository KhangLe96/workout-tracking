# Workout Tracking API

## Benchmark

### Run it

You need Docker with Compose, Node.js (tested with 26) and free ports 3000 and 5432 (set `DB_PORT` to use another database port). From a fresh clone:

```bash
npm ci
THROTTLE_LIMIT=1000000 docker compose up -d --build
docker compose exec api node dist/scripts/seed-perf.js
npm run benchmark
```

- `THROTTLE_LIMIT` raises the limit of 100 requests a minute, which would stop the benchmark.
- If the API is not ready yet, wait until `curl localhost:3000/health` answers.
- The seed prints the target `userId` (`0193b5c0-0000-7000-8000-00000000beef`). It skips if that user already has entries.
- The seed also runs on the host: `DB_PASSWORD=postgres npm run seed:perf`. The database settings must match the ones Compose uses.
- Each default benchmark run adds 11,000 entries and 220,000 sets for a separate user. For comparable numbers, use a freshly seeded database.

### Options

| `seed-perf` option | Default | Meaning |
|---|---|---|
| `--entries` | 50000 | entries of the target user |
| `--background-users` | 20 | other users (0 or more) |
| `--background-entries` | 2500 | entries per background user |

| `benchmark` option | Default | Meaning |
|---|---|---|
| `--requests` | 200 | measured requests per scenario |
| `--warmup` | 20 | uncounted requests per scenario |
| `--concurrency` | 1 | parallel requests; above 1, only the main scenarios run and no targets are judged |
| `--base-url` | `http://localhost:3000` | API address |

The seed inserts 100,000 entries by default. For 1,000,000, with no schema or query change, seed an empty database with:

```bash
docker compose exec api node dist/scripts/seed-perf.js --background-users 380
```

Parallel run: `npm run benchmark -- --concurrency 10`

### Test machine

Measured on 2026-12-02: Intel Core i7-9750H, 16 GB RAM. Docker had 6 CPUs and 7.8 GB. PostgreSQL 18 and one API instance (Node 26) ran in Docker Compose; the benchmark ran on the host, also with Node 26. Your numbers will differ, and they vary between runs.

### Results: 100,000 entries, one request at a time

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

### Missed target: last page at most 20% slower than the first

All time limits are met. Some last pages miss the 20% rule, and which ones varies between runs. These misses were accepted, because the pages stay far below 300 ms and page numbers are part of the API:

- **Filtered pages.** The first page can stop after enough matches. The last page has to go through all matches first.
- **Unfiltered pages.** The last page has to go through all 50,000 entries of the user. With 1,000,000 entries in the database, Postgres also sorted them on disk: 71.5 ms with 20 per page (+102.2% above the first page) and 76.8 ms with 100 per page (+227.3%).

Finding the page's ids from the index first was tried in SQL only: 77 to 9 ms at 1,000,000 entries, but 9 to 13 ms at 100,000. It was not adopted. Cursor pagination would avoid skipping rows, but it changes the API.

### Results: 1,000,000 entries, one request at a time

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

### Faster exercise search

The `exercise` filter now searches the exercise catalog first, then picks workouts by exact name. p95 in ms:

| Scenario | 100,000: before | 100,000: after | 1,000,000: before | 1,000,000: after |
|---|---|---|---|---|
| History, exercise, first page | 105.1 | 24.6 | 53.0 | 23.7 |
| History, exercise, last page | 216.7 | 26.2 | 100.0 | 28.3 |
| History, limit=100 + exercise, first page | 108.1 | 29.8 | 54.8 | 32.4 |
| History, limit=100 + exercise, last page | 248.8 | 36.8 | 114.4 | 30.4 |

### Parallel requests (information only, no target)

100,000 entries. The client, API and database shared one laptop.

| Scenario | 1 at a time, p95 (ms) | 10 at once, p95 (ms) | 25 at once, p95 (ms) | 10 at once, requests/s | 25 at once, requests/s |
|---|---|---|---|---|---|
| History, no filter, first page | 24.1 | 87.7 | 192.2 | 163.4 | 161.6 |
| History, no filter, last page | 42.2 | 80.1 | 212.9 | 163.4 | 152.1 |
| History, exercise, first page | 24.6 | 81.9 | 142.7 | 172.7 | 204.5 |
| History, exercise, last page | 26.2 | 95.5 | 212.3 | 155.6 | 161.9 |
| History, muscle group, last page | 22.1 | 93.6 | 138.3 | 164.4 | 214.7 |
| History, limit=100 + exercise, last page | 36.8 | 164.2 | 281.3 | 82.7 | 99.4 |
| PR, all time | 51.1 | 137.1 | 263.9 | 98.4 | 111.4 |
| PR, comparison | 13.7 | 49.8 | 125.3 | 281.9 | 260.5 |
| Bulk POST, 50 × 20 sets | 131.2 | 714.0 | 1446.1 | 18.9 | 21.5 |

### Limit

The data spreads the target user's 50,000 entries over 35 exercises, about 1,430 each. Personal records are slower when one exercise holds more: an earlier test with all 50,000 entries in one exercise took 613 ms.
