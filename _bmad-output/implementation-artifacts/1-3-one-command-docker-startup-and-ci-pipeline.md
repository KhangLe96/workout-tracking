# Story 1.3: One-command Docker startup and CI pipeline

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As an integrator or reviewer,
I want to start the full system with `docker compose up` and see every push checked by CI,
so that I can run the API with zero manual steps and trust that main is green.

## Acceptance Criteria

*Docker image & compose*

1. **Given** a multi-stage `Dockerfile` on `node:26-alpine` with production dependencies only, running as a non-root user, **and** `docker-compose.yml` with `db` (`postgres:18-alpine`, `pg_isready` healthcheck, named volume) and `api` (`depends_on: db: condition: service_healthy`, env from compose, `stop_grace_period`), **when** a fresh clone runs `docker compose up`, **then** the API starts with migrations applied and `GET /health` returns `200` with no manual steps (FR44, NFR13).
2. `.dockerignore` excludes `node_modules`, `dist`, `.env` and test artifacts.
3. No real secret is committed: compose falls back to a documented local-only default password, overridable from `.env` (NFR18).

*Graceful shutdown*

4. **Given** the running container, **when** it receives SIGTERM, **then** in-flight requests complete and database connections close before exit (NFR14) — the process exits on its own well inside `stop_grace_period` (exit code `143`, never `137`/SIGKILL).

*CI*

5. **Given** `.github/workflows/ci.yml`, **when** code is pushed or a PR is opened, **then** CI runs `npm ci` → lint → typecheck → `test:unit` → `test:e2e` (Testcontainers on the runner's Docker) and fails on any error.
6. `npm run build`, `npm run lint`, `npm run typecheck` and `npm test` still pass locally (NFR22, FR52).

## Tasks / Subtasks

- [x] **T1. `.dockerignore`** (AC: 2)
- [x] **T2. `Dockerfile`** (AC: 1, 4) — two stages, see *Dockerfile*.
- [x] **T3. `docker-compose.yml`** (AC: 1, 3, 4) — see *docker-compose.yml*.
- [x] **T4. `.github/workflows/ci.yml`** (AC: 5) — see *CI workflow*.
- [x] **T5. Verify** (AC: 1, 4, 6)
  - [x] `npm run build && npm run lint && npm run typecheck && npm test` green.
  - [x] Fresh-state run: `docker compose down -v && docker compose up --build -d`, then `curl -i localhost:3000/health` → `200`, body `info.database.status = "up"`; `docker compose logs api` shows JSON log lines (not the colored dev format).
  - [x] Migrations ran: `docker compose exec db psql -U postgres -d workout_tracking -c '\dt workout.*'` lists `migrations`.
  - [x] Non-root: `docker compose exec api id -u` → not `0`.
  - [x] Prod deps only: `docker compose exec api ls node_modules/.bin` has no `jest`, `ts-node`, `nest`.
  - [x] Shutdown: `time docker compose stop api` returns in ~1–2 s; `docker inspect -f '{{.State.ExitCode}}' <api container>` → `143`.
  - [x] Restart `docker compose up -d` on the existing volume → still `200` (migrations idempotent, data kept).
  - [x] CI: cannot be run locally; check the YAML carefully and note in completion notes that the first real run happens when the author pushes. Do **not** push.

## Dev Notes

### Scope boundaries (read first)

- **Four new files, no source changes.** `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/ci.yml`. Nothing under `src/`, no new npm deps, no new scripts, no new env vars.
- **Graceful shutdown already works in code** — do not add shutdown hooks, `forceCloseConnections`, signal handlers or `tini`/`init: true`. See *Graceful shutdown* for why; the work here is only to make sure Docker delivers SIGTERM to Node.
- **No seed step.** The architecture's compose command `node dist/scripts/seed-exercises.js && node dist/main.js` belongs to Story 2.1 (the seed script doesn't exist yet). In this story the API runs `node dist/main.js` only.
- **No README.** Setup docs are Story 5.2. Don't create `README.md`.
- **No new tests.** The author keeps test scope tight (see `AI_WORKFLOW.md`). Verification is the manual checklist in T5.
- **Do not commit or push** — the author reviews and commits.

### Files

| File | Action |
|---|---|
| `.dockerignore` | NEW |
| `Dockerfile` | NEW |
| `docker-compose.yml` | NEW |
| `.github/workflows/ci.yml` | NEW |

Unchanged and must keep working: `src/main.ts`, `configureApp()`, `typeOrmConfig` (schema bootstrap + `migrationsRun`), `npm test` (Testcontainers), `npm run start:dev` against a local DB.

### Facts about the current code that drive the design

- **`npm run build` → `dist/main.js`** (not `dist/src/main.js`); Nest CLI rewrites the `~` aliases to relative paths at build time, so `node dist/main.js` runs **without** `tsconfig-paths` (verified in current `dist/main.js`: `require("./app.module")`). Production deps are enough at runtime.
- `tsconfig.build.json` excludes `**/*spec.ts` and `src/**/tests/**`, so the image never compiles or ships Testcontainers code.
- `getDataSourceOptions()` globs by the running file's extension (`.js` in `dist/`), so migrations load from `dist/**/migrations/*.js`. No change needed.
- `typeOrmConfig`'s `dataSourceFactory` runs `CREATE SCHEMA IF NOT EXISTS` before `migrationsRun`, and `@nestjs/typeorm` retries 9 × 3 s. With `service_healthy` the first attempt normally succeeds.
- `EnvironmentVariablesValidation` defaults: `NODE_ENV=production`, `PORT=3000`, `LOG_LEVEL=info`, `BODY_LIMIT=1mb`, `THROTTLE_TTL=60000`, `THROTTLE_LIMIT=100`, `WHITELIST_DOMAINS=localhost:*`, `DB_HOST=localhost`, `DB_PORT=5432`, `DB_USERNAME=postgres`, `DB_NAME=workout_tracking`, `WORKOUT_DB_SCHEMA=workout`. **`DB_PASSWORD` has no default** — compose must set it or the app fails at startup.
- Logger: JSON console unless `NODE_ENV=development` → the container must run with `NODE_ENV=production`.

### `.dockerignore`

```
node_modules
dist
coverage
.env
*.log
.git
.github
.idea
.vscode
.claude
_bmad
_bmad-output
docs
```

- `package-lock.json`, `tsconfig*.json`, `nest-cli.json` and `src/` must **not** be ignored (the build stage needs them).
- `dist` and `*.tsbuildinfo` must stay out: a stale `tsconfig.build.tsbuildinfo` in `dist/` makes the incremental `tsc` skip emitting.

### Dockerfile

```dockerfile
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

- **Exec-form `CMD` with `node` directly** is what makes SIGTERM reach Nest. Never `npm start`/`npm run start:prod` (npm doesn't reliably forward signals) and never shell form.
- `USER node` is the non-root user built into the official image (uid 1000). Files copied as root are read-only to it, which is fine — the app writes nothing to disk.
- Copy only what the build needs; don't `COPY . .` in the runtime stage.
- No `HEALTHCHECK` / compose healthcheck for `api` — not required by the ACs.
- Local tooling is Docker 20.10.17 / Compose v2.7.0: stick to plain Dockerfile syntax (no `# syntax=` line, no `RUN --mount`, no `COPY --chmod`, no heredocs).

### docker-compose.yml

```yaml
services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_USER: ${DB_USERNAME:-postgres}
      POSTGRES_PASSWORD: ${DB_PASSWORD:-postgres}
      POSTGRES_DB: ${DB_NAME:-workout_tracking}
    ports:
      - '${DB_PORT:-5432}:5432'
    volumes:
      - db-data:/var/lib/postgresql
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U "$${POSTGRES_USER}" -d "$${POSTGRES_DB}"']
      interval: 5s
      timeout: 5s
      retries: 10

  api:
    build: .
    depends_on:
      db:
        condition: service_healthy
    environment:
      NODE_ENV: production
      PORT: 3000
      DB_HOST: db
      DB_PORT: 5432
      DB_USERNAME: ${DB_USERNAME:-postgres}
      DB_PASSWORD: ${DB_PASSWORD:-postgres}
      DB_NAME: ${DB_NAME:-workout_tracking}
      WORKOUT_DB_SCHEMA: ${WORKOUT_DB_SCHEMA:-workout}
      LOG_LEVEL: ${LOG_LEVEL:-info}
      BODY_LIMIT: ${BODY_LIMIT:-1mb}
      THROTTLE_TTL: ${THROTTLE_TTL:-60000}
      THROTTLE_LIMIT: ${THROTTLE_LIMIT:-100}
      WHITELIST_DOMAINS: ${WHITELIST_DOMAINS:-localhost:*}
    ports:
      - '3000:3000'
    stop_grace_period: 30s

volumes:
  db-data:
```

- **Postgres 18 volume path (critical, verified on the local image):** `postgres:18-alpine` declares `VOLUME /var/lib/postgresql` with `PGDATA=/var/lib/postgresql/18/docker`. Mount the named volume at **`/var/lib/postgresql`**. The pre-18 habit `…:/var/lib/postgresql/data` makes the v18 entrypoint refuse to start.
- **How the env works:** Compose reads the project `.env` only to interpolate `${…}`. `DB_HOST`, `DB_PORT` (inside the network), `NODE_ENV` and `PORT` are hardcoded because the developer's local `.env` has `DB_HOST=localhost` and `NODE_ENV=development`, which would break the container. Everything else falls back to the validation defaults, so a fresh clone with no `.env` works.
- **`postgres` default password (AC 3):** a local-only fallback so `docker compose up` needs no manual step. It's not a secret; a real deployment sets `DB_PASSWORD`. `.env.example` keeps `change-me`; no change needed there. Note: Postgres sets the password only when the volume is first initialized — if `DB_PASSWORD` changes later, run `docker compose down -v`.
- **DB port is published from `${DB_PORT:-5432}`** so the architecture's dev flow (`docker compose up db` + `npm run start:dev`) works, and a developer whose 5432 is taken (the author's is — see Story 1.2 debug log) sets `DB_PORT=55432` in `.env` and both compose and `start:dev` follow it. The `api` service always uses `db:5432` internally.
- `THROTTLE_*` are interpolated so Story 5.1's benchmark can raise the limit through `.env`, as its AC requires.
- `$$` escapes `$` so `pg_isready` reads the variables inside the container.
- Omit the top-level `version:` key (obsolete in Compose v2).
- **Forward note for Story 2.1 (don't do it now):** when the seed is added, the command must keep Node as PID 1: `command: sh -c "node dist/scripts/seed-exercises.js && exec node dist/main.js"`. Without `exec`, `sh` is PID 1, swallows SIGTERM, and the container is SIGKILLed after the grace period — breaking AC 4. Record this in completion notes.

### Graceful shutdown (why no code change is needed — verified in installed sources)

- `configureApp()` already calls `app.enableShutdownHooks()`; Nest listens for SIGTERM.
- On SIGTERM Nest runs `callDestroyHook` → `callBeforeShutdownHook` → `dispose()` → `callShutdownHook` (`@nestjs/core` 10.0.0, `nest-application-context.js`), then re-raises the signal (`process.kill(process.pid, signal)`) → exit code `143`.
- `dispose()` → `ExpressAdapter.close()` → `httpServer.close()`: stops accepting connections and waits for in-flight requests. `forceCloseConnections` is off, so open sockets aren't destroyed. Node ≥ 19 also closes idle keep-alive connections in `server.close()`, so it doesn't hang.
- Only after that, `TypeOrmCoreModule.onApplicationShutdown` destroys the DataSource (`@nestjs/typeorm` 10.0.2) → DB connections close after in-flight requests finish. This is exactly NFR14.
- Docker's part: exec-form `CMD ["node", …]` (Node is PID 1 and gets the signal) and `stop_grace_period: 30s` (the 10 s default is enough today; 30 s leaves headroom for the 500 ms bulk requests of Epic 2).

### CI workflow

```yaml
name: CI

on:
  push:
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run test:unit
      - run: npm run test:e2e
```

- Steps run in order and the job stops at the first failure (AC 5).
- `ubuntu-latest` runners have Docker, so the existing Jest `globalSetup` starts `postgres:18-alpine` via Testcontainers with no extra config. Don't add a `services: postgres` block — the harness manages its own container.
- `e2e-env.setup.ts` sets every non-DB env var, and `globalSetup` exports `DB_*`, so CI needs no `env:` block and no secrets.
- Use the `@v5` majors (Node 24 action runtime); the `@v4` majors run on the deprecated Node 20 action runtime.
- `push` + `pull_request` both trigger, so a PR branch runs twice. That matches the AC wording; fine for this project.
- Don't add `npm run build` or coverage steps — not in the AC.

### Coding rules that bite here (CLAUDE.md, binding)

- Surgical changes: no edits to existing files. If something in `src/` seems to need a change to make Docker work, stop and report it instead of changing it.
- No secrets committed; `.env` stays gitignored and dockerignored.
- YAML: 2-space indent, single-quoted strings where quoting is needed (matches the snippets above).

### Previous story intelligence (1.2)

- DB wiring, schema bootstrap, `migrationsRun` and `/health` (200/503) are done and e2e-tested. This story only packages them.
- The author's local Postgres port 5432 is taken by another container (1.2 used 55432). Expect `docker compose up` to fail with "port is already allocated" unless `DB_PORT` is set in `.env`; that is the intended override, not a bug.
- The TypeORM CLI (`npm run migration:run`) is a dev-only tool (`ts-node`, `tsconfig-paths` are devDeps) and is not used in the container — migrations run on app boot.
- Testcontainers works with local Docker 20.10.17.
- No commits, no branches.

### Git intelligence

- `6d25b49 feat(1-2)`: DB connection, health, harness — 19 files, all in `src/`, `package*.json`, `jest-e2e.json`, `.env.example`.
- `dd092cc`/`50c0496` (1-1): scaffold, then review fix that renamed the env class and removed most tests.
- No Docker or CI files exist yet.

### Latest technical notes

- `postgres:18-alpine` (local image is 18.7): `PGDATA=/var/lib/postgresql/18/docker`, `VOLUME /var/lib/postgresql` — mount there.
- `node:26-alpine`: matches local Node v26.13.1; ships npm 11, which reads the existing `package-lock.json`.
- `actions/checkout@v5`, `actions/setup-node@v5`: Node 24 runtime; `setup-node` `cache: npm` keys on `package-lock.json`.

### Project Structure Notes

- Paths match the architecture tree (`.dockerignore`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml` at the root).
- **Variance:** `api` runs `node dist/main.js` instead of the architecture's `seed-exercises && main` command — the seed arrives in Story 2.1.
- **Variance:** the `db` port is published (`${DB_PORT:-5432}`), which the architecture doesn't specify; it enables the documented `docker compose up db` + `start:dev` flow.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 1.3] — acceptance criteria
- [Source: _bmad-output/planning-artifacts/epics.md#Additional Requirements] — infrastructure & tooling, graceful shutdown
- [Source: _bmad-output/planning-artifacts/architecture.md#Infrastructure & Deployment] — runtime, compose, CI, shutdown (lines ~241–249)
- [Source: _bmad-output/planning-artifacts/architecture.md#Complete Project Directory Structure] — root file locations
- [Source: _bmad-output/planning-artifacts/architecture.md] — development/deployment structure (`docker compose up db` + `start:dev`)
- [Source: _bmad-output/planning-artifacts/prd.md] — FR44, NFR13, NFR14, NFR18, NFR22
- [Source: _bmad-output/implementation-artifacts/1-2-database-connection-health-check-and-real-postgres-test-harness.md] — DB wiring, harness, port 55432 note
- [Source: AI_WORKFLOW.md] — test-scope and review expectations
- [Source: CLAUDE.md] — surgical changes, no secrets

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- First Docker run: `docker compose stop api` exited cleanly in 0.35 s but with exit code `0`, not `143`. Cause: Node was PID 1, and Linux drops signals sent to PID 1 unless a handler is installed. Nest removes its SIGTERM handler and re-raises the signal (`process.kill(process.pid, signal)`), so that second SIGTERM was ignored and Node exited 0 once the event loop drained. The same image run with `docker run --init` exited `143`. Fixed with `init: true` on `api` (approved by the author; this overrides the Dev Notes line that ruled out `init: true`).
- First Docker run: `node_modules/.bin` contained `ts-node` (and `tsc`). typeorm declares `ts-node` as an optional peer, so the lockfile marks it `devOptional`, and `npm ci --omit=dev` keeps devOptional packages. Fixed with `npm ci --omit=dev --omit=optional` in the runtime stage (approved by the author). A side-by-side install showed this also drops `typescript`, `pg-cloudflare` (Cloudflare Workers only) and `protobufjs`/`long`/`lodash.camelcase` (optional gRPC path). None of them are used at runtime.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- Added `.dockerignore`, `Dockerfile`, `docker-compose.yml` and `.github/workflows/ci.yml` as written in Dev Notes, with two changes the author approved: `init: true` on `api` and `--omit=optional` on the runtime `npm ci` (see Debug Log). No changes under `src/` and no new deps, scripts or env vars.
- T5 checklist results (all pass): build/lint/typecheck green; unit 6/6 and e2e 3/3 pass. Fresh `down -v && up --build -d` → `GET /health` 200 with `database.status = "up"` and JSON logs. `workout.migrations` exists; `id -u` = 1000; no `jest`/`ts-node`/`nest`/`tsc` in `node_modules/.bin`; `docker compose stop api` takes ~0.3 s with exit code `143`. Restart on the existing volume → 200. The image contains only `dist`, `node_modules` and `package*.json` (no `.env`).
- In-flight request draining (AC 4) relies on the existing Nest shutdown sequence described in Dev Notes (`httpServer.close()` runs before the DataSource is destroyed). There is no slow endpoint yet, so it was not exercised with a live long-running request.
- CI cannot run locally. `ci.yml` parses as valid YAML and the steps are in AC 5 order. The first real run happens when the author pushes; nothing was pushed or committed.
- Forward note for Story 2.1: with `init: true`, docker-init sends SIGTERM only to its direct child. Keep `exec` when adding the seed (`sh -c "node dist/scripts/seed-exercises.js && exec node dist/main.js"`) so Node, not `sh`, receives the signal.
- In my environment `docker compose up` worked with `DB_PORT=5432` from the local `.env`, since 5432 was free at the time. If it is taken again, set `DB_PORT=55432` in `.env`.

### File List

- `.dockerignore` (new)
- `Dockerfile` (new)
- `docker-compose.yml` (new)
- `.github/workflows/ci.yml` (new)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (modified)
- `_bmad-output/implementation-artifacts/1-3-one-command-docker-startup-and-ci-pipeline.md` (modified)

## Change Log

- 2026-12-01: Implemented Story 1.3. Added Docker image, compose stack and CI workflow. Deviations from the Dev Notes approved by the author: `init: true` for exit code 143, and `--omit=optional` to keep ts-node/typescript out of the image.
