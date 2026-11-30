# Story 1.2: Database connection, health check and real-Postgres test harness

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As an operator,
I want the API connected to PostgreSQL with migrations applied on boot and a health endpoint that checks the database,
so that I can confirm the service is ready, and feature stories can be integration-tested against a real database.

## Acceptance Criteria

*Database connection & migrations*

1. **Given** shared DataSource options in `src/shared/database/data-source-options.ts`, **when** the app initializes, **then** it connects using `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` and the schema `WORKOUT_DB_SCHEMA` (default `workout`), loading entities by `**/*.entity.{ts,js}` and migrations by `**/migrations/*.{ts,js}` with `migrationsRun: true` (NFR13).
2. The six new variables are added to `EnvironmentVariablesValidation`; a missing or invalid one fails startup with a message naming the variable (FR45). `.env.example` lists them with placeholders; no secret is committed (NFR18).
3. `src/shared/database/data-source.ts` exposes the same options to the TypeORM CLI, with `migration:generate` and `migration:run` npm scripts.
4. The `workout` schema exists before migrations run (a fresh, empty database boots without manual steps, and the migrations table lands in `workout`).

*Health check*

5. **Given** `GET /health` (unversioned, `@SkipThrottle()`) using `@nestjs/terminus` `TypeOrmHealthIndicator`, **when** the database is reachable, **then** it returns `200` with the database status `up` (FR46).
6. **When** the database is unreachable, it returns `503` with the database reported `down`, and the response holds no internal details (NFR17).

*Test harness*

7. **Given** the e2e harness, **when** `npm run test:e2e` runs, **then** a Jest global setup starts `postgres:18-alpine` with `@testcontainers/postgresql`, exports the `DB_*` variables, and a global teardown stops it.
8. `src/shared/tests/database-test.helper.ts` truncates tables between suites.
9. `src/health/tests/health.e2e-spec.ts` passes against the container.
10. `npm test` runs unit and e2e suites with one command (FR52). `npm run build`, `npm run lint` and `npm run typecheck` pass with zero errors (NFR22).

## Tasks / Subtasks

- [x] **T1. Dependencies and scripts** (AC: 1, 3, 7, 10)
  - [x] Add exact pins (no `^`): deps `typeorm` 0.3.20, `@nestjs/typeorm` 10.0.2, `pg` 8.11.3, `@nestjs/terminus` 10.2.3; devDeps `@testcontainers/postgresql` 12.2.2, `ts-node` 10.9.2, `tsconfig-paths` 4.2.0.
  - [x] Scripts: `typeorm`, `migration:generate`, `migration:run` (see *Scripts*); `test:e2e` gets `--runInBand` and drops `--passWithNoTests`.
- [x] **T2. Config** (AC: 2)
  - [x] Add `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `WORKOUT_DB_SCHEMA` to `EnvironmentVariablesValidation`; update `.env.example`.
- [x] **T3. DataSource wiring** (AC: 1, 3, 4)
  - [x] `src/shared/database/data-source-options.ts` → `getDataSourceOptions()`.
  - [x] `src/shared/database/data-source.ts` → default-exported `DataSource` for the CLI.
  - [x] `src/shared/config/typeorm.config.ts` → `typeOrmConfig` (`TypeOrmModule.forRootAsync`) with a private schema-creating `dataSourceFactory`; import it in `AppModule`.
- [x] **T4. Health endpoint** (AC: 5, 6)
  - [x] `src/health/health.module.ts` + `src/health/http/controllers/health.controller.ts`; import `HealthModule` in `AppModule`.
  - [x] Add the `ServiceUnavailableException` pass-through to `AllExceptionsFilter` (see *503 and the error filter*).
- [x] **T5. e2e harness** (AC: 7, 8)
  - [x] `src/shared/tests/global-setup.ts`, `src/shared/tests/global-teardown.ts`; register both in `jest-e2e.json`.
  - [x] `src/shared/tests/database-test.helper.ts` (`DatabaseTestHelper.truncateAll()`).
  - [x] `e2e-env.setup.ts`: add `WORKOUT_DB_SCHEMA=workout` (do **not** set `DB_*` there).
- [x] **T6. Tests** (AC: 4, 5, 6, 9)
  - [x] `src/health/tests/health.e2e-spec.ts`: three cases only (see *Testing*).
- [x] **T7. Verify** (AC: 10)
  - [x] `npm run format && npm run build && npm run lint && npm run typecheck && npm test` all green.
  - [x] Manual: start a local Postgres (`docker run --rm -e POSTGRES_PASSWORD=… -p 5432:5432 postgres:18-alpine`), `npm run start:dev`, `curl localhost:3000/health` → 200; stop the DB → 503. Run `npm run migration:run` once to prove the CLI wiring loads (no migrations yet → "No migrations are pending").

## Dev Notes

### Scope boundaries (read first)

- **No entities, no migrations, no transformers in this story.** Do not create `NumericColumnTransformer`, `user-param.dto.ts`, any `*.entity.ts` or any migration file. Story 2.1 creates the first entities and generates the first migration. The globs simply match nothing yet.
- **No Docker files and no CI.** `Dockerfile`, `docker-compose.yml`, `.dockerignore` and `.github/workflows/ci.yml` belong to Story 1.3.
- **Keep the test count small.** The author removed most of Story 1.1's tests in review (39 → 6 unit, 14 → 0 e2e; see `AI_WORKFLOW.md`). Write only the three e2e cases listed under *Testing*. No unit tests for the config or wiring.
- Do not touch unrelated code in `shared/` beyond the filter branch described below (CLAUDE.md: surgical changes).

### Files

| File | Action |
|---|---|
| `package.json`, `package-lock.json` | UPDATE — deps + scripts |
| `jest-e2e.json` | UPDATE — `globalSetup`, `globalTeardown` |
| `.env.example` | UPDATE — six DB vars |
| `src/app.module.ts` | UPDATE — import `typeOrmConfig`, `HealthModule` |
| `src/shared/validations/environment-variables.validation.ts` | UPDATE — six DB vars |
| `src/shared/filters/all-exceptions.filter.ts` | UPDATE — 503 pass-through |
| `src/shared/tests/e2e-env.setup.ts` | UPDATE — `WORKOUT_DB_SCHEMA` |
| `src/shared/database/data-source-options.ts` | NEW |
| `src/shared/database/data-source.ts` | NEW |
| `src/shared/config/typeorm.config.ts` | NEW (same pattern as `throttler.config.ts`) |
| `src/health/health.module.ts` | NEW |
| `src/health/http/controllers/health.controller.ts` | NEW |
| `src/health/tests/health.e2e-spec.ts` | NEW |
| `src/shared/tests/global-setup.ts`, `global-teardown.ts`, `database-test.helper.ts` | NEW |

Unchanged and must keep working: `src/main.ts`, `configureApp()` (it already has `setGlobalPrefix('api/v1', { exclude: ['health'] })`, so `/health` is unversioned with no change), `TestHelper`, the throttler guard, CORS, Swagger.

### Current state of files being updated

- **`app.module.ts`** imports `ConfigModule.forRoot({ isGlobal: true, validate })` and `throttlerConfig`, and registers `APP_GUARD` `ThrottlerGuard` + `APP_FILTER` `AllExceptionsFilter`. Add `typeOrmConfig` and `HealthModule` to `imports`; keep `ConfigModule.forRoot` first so validation runs before the TypeORM factory.
- **`environment-variables.validation.ts`** holds `EnvironmentVariablesValidation` (explicit property types + defaults, class-validator decorators) and `validate(config)` which throws `Invalid environment variable <NAME>: …`. Follow the same style.
- **`all-exceptions.filter.ts`** maps everything to a `DomainException` and serializes the envelope; `fromHttpException` sends any unknown status (incl. 503) to `500 INTERNAL_ERROR` and logs it as an error. **This would break AC 6** — see below.
- **`e2e-env.setup.ts`** sets every env var explicitly so a local `.env` can't change results. Keep that rule.
- **`jest-e2e.json`** has `setupFiles` only. **`test:e2e`** currently uses `--passWithNoTests` as a stopgap because no e2e spec existed.

### Configuration (`EnvironmentVariablesValidation`)

```ts
@IsString() @IsNotEmpty() DB_HOST: string = 'localhost';
@IsInt() @Min(1) @Max(65535) DB_PORT: number = 5432;
@IsString() @IsNotEmpty() DB_USERNAME: string = 'postgres';
@IsString() @IsNotEmpty() DB_PASSWORD!: string;            // no default: a secret (NFR18); missing → startup fails naming it
@IsString() @IsNotEmpty() DB_NAME: string = 'workout_tracking';
@Matches(/^[a-z_][a-z0-9_]*$/) WORKOUT_DB_SCHEMA: string = 'workout';  // used as an SQL identifier, so restrict it
```

- Explicit property types are mandatory (implicit conversion needs `design:type`).
- `.env.example`: one comment per line, `DB_PASSWORD=change-me` as placeholder. `.env` stays gitignored.

### DataSource wiring

**`data-source-options.ts`** — the only place besides validation and migrations that reads `process.env`:

```ts
const sourceRoot = join(__dirname, '..', '..');      // src/ under ts-jest/ts-node, dist/ when built
const extension = extname(__filename);                // '.ts' or '.js'

export function getDataSourceOptions(): DataSourceOptions {
    const env = validate(process.env);                // reuse the validation class: one set of defaults, CLI validated too
    return {
        type: 'postgres',
        host: env.DB_HOST, port: env.DB_PORT, username: env.DB_USERNAME, password: env.DB_PASSWORD, database: env.DB_NAME,
        schema: env.WORKOUT_DB_SCHEMA,
        entities: [join(sourceRoot, `**/*.entity${extension}`)],
        migrations: [join(sourceRoot, `**/migrations/*${extension}`)],
        migrationsRun: true
    };
}
```

- **Why the extension trick (do not "simplify" to `{ts,js}`):** `tsconfig.json` has `declaration: true`, so `dist/` contains `*.d.ts`. A literal `**/migrations/*.{ts,js}` glob in `dist/` matches `1234-Create.d.ts`, and TypeORM `require`s it → syntax error at boot. Using the running file's own extension gives `.ts` under ts-jest/ts-node and `.js` in `dist/`. This still satisfies AC 1's intent; mention it in completion notes.
- **Globs must be absolute** (`__dirname`-based). TypeORM resolves relative globs against `process.cwd()`.
- `synchronize` stays off (default). Never enable it.

**`data-source.ts`** (CLI):

```ts
export default new DataSource(getDataSourceOptions());
```

The CLI does not run the schema-creating factory; it expects the schema to exist (it does after the first app boot or e2e run). Note this in completion notes.

**`typeorm.config.ts`** (app):

```ts
export const typeOrmConfig = TypeOrmModule.forRootAsync({
    useFactory: () => getDataSourceOptions(),
    dataSourceFactory: async options => createDataSource(options!)   // private function below in the same file
});
```

`createDataSource(options)`: open a short-lived `new DataSource({ ...options, entities: [], migrations: [], migrationsRun: false })`, `initialize()`, run `CREATE SCHEMA IF NOT EXISTS "<schema>"`, `destroy()`, then `return new DataSource(options)` (Nest calls `initialize()` itself, which runs migrations).

- **Why this is needed (verified in typeorm 0.3.20 source):** TypeORM never creates a Postgres schema. `MigrationExecutor` creates the migrations table **inside** `options.schema`, so on an empty DB `migrationsRun` fails with `schema "workout" does not exist`. That is what AC 4 guards.
- The factory runs inside `@nestjs/typeorm`'s retry pipe (default 9 attempts × 3 s), so a DB that comes up late is still handled.
- The raw `CREATE SCHEMA` lives in DB bootstrap wiring, not in a service, so the CLAUDE.md "no raw SQL in services" rule is not broken. The schema name is safe to interpolate because `WORKOUT_DB_SCHEMA` is regex-validated; still quote it.
- Keep `getDataSourceOptions` evaluated lazily in `useFactory` (not a module-level constant), so `process.env` is read after `ConfigModule` validation and after the e2e global setup has exported `DB_*`.

### Scripts

| Script | Command |
|---|---|
| `typeorm` | `node --env-file-if-exists=.env -r ts-node/register -r tsconfig-paths/register ./node_modules/typeorm/cli.js -d src/shared/database/data-source.ts` |
| `migration:generate` | `npm run typeorm -- migration:generate` (usage: `npm run migration:generate -- src/<feature>/migrations/<Name>`) |
| `migration:run` | `npm run typeorm -- migration:run` |
| `test:e2e` | `jest --config jest-e2e.json --runInBand` |

- **`tsconfig-paths` is required:** `data-source.ts` (and Story 2.1's entities) import via the `~` alias, which plain ts-node can't resolve.
- **`ts-node` is required:** Node 26 can strip types natively, but not `experimentalDecorators`/`emitDecoratorMetadata`, which entities need.
- **`.env` for the CLI** comes from Node's own `--env-file-if-exists` (Node ≥ 22.9). Do not add `dotenv` (explicitly dropped in Story 1.1).
- If `-d` placement in the `typeorm` script trips yargs for `migration:generate`, move `-d src/shared/database/data-source.ts` into each of the two scripts instead. Verify both scripts actually run.
- **`--runInBand` is mandatory:** all e2e suites share one database and truncate between suites; parallel workers would truncate each other's data.
- `--passWithNoTests` is dropped because `health.e2e-spec.ts` now exists.

### Health endpoint

```ts
@ApiTags('health')
@Controller('health')
@SkipThrottle()
export class HealthController {
    constructor(
        private readonly healthCheckService: HealthCheckService,
        private readonly typeOrmHealthIndicator: TypeOrmHealthIndicator
    ) {}

    @Get()
    @HealthCheck()
    check(): Promise<HealthCheckResult> {
        return this.healthCheckService.check([() => this.typeOrmHealthIndicator.pingCheck('database')]);
    }
}
```

- `HealthModule` imports `TerminusModule` and declares the controller. It depends on nothing feature-level.
- `@SkipThrottle()` in throttler 5.1.2 skips the `default` throttler (the only one).
- `@HealthCheck()` adds the Swagger 200/503 response schemas when `@nestjs/swagger` is installed.
- Responses (terminus format, verified in 10.2.3 source):
  - up → `200 { status: 'ok', info: { database: { status: 'up' } }, error: {}, details: { database: { status: 'up' } } }`
  - down → `HealthCheckService.check` throws `new ServiceUnavailableException(result)` with `{ status: 'error', info: {}, error: { database: { status: 'down' } }, details: {…} }`. For a generic connection error `pingCheck` adds **no** message, so no host/port/driver text leaks (NFR17). A timeout adds only `timeout of 1000ms exceeded`.

### 503 and the error filter

Without a change, `AllExceptionsFilter.fromHttpException` turns terminus's 503 into `500 INTERNAL_ERROR` and logs a spurious error — AC 6 fails.

**Change (keep it minimal):** in `catch()`, before mapping, if `exception instanceof ServiceUnavailableException`, respond `503` with `exception.getResponse()` as-is and return. Only terminus throws it in this app. Do not log it (terminus already logs `Health Check has failed!` through the Nest logger).

- This keeps `/health` in terminus's standard format for both 200 and 503 (what probes and Docker healthchecks expect) and keeps "only `AllExceptionsFilter` builds error responses" true.
- The `x-request-id` header is still set by the request middleware.
- Do not add a new `ErrorCodeEnum` value.

### e2e harness

**`global-setup.ts`** (Jest `globalSetup`, runs once in the parent process):

```ts
export default async function globalSetup(): Promise<void> {
    const container = await new PostgreSqlContainer('postgres:18-alpine').start();
    (globalThis as { postgresContainer?: StartedPostgreSqlContainer }).postgresContainer = container;
    process.env.DB_HOST = container.getHost();
    process.env.DB_PORT = String(container.getPort());
    process.env.DB_USERNAME = container.getUsername();
    process.env.DB_PASSWORD = container.getPassword();
    process.env.DB_NAME = container.getDatabase();
}
```

**`global-teardown.ts`**: `await (globalThis as {…}).postgresContainer?.stop()`. Globals set in `globalSetup` are readable in `globalTeardown` (same parent process).

- **No `~` alias imports in these two files.** Jest transpiles `globalSetup`/`globalTeardown` with ts-jest but does **not** apply `moduleNameMapper` to them. Import only from packages.
- Pass the image explicitly: testcontainers ≥ 11 has no default image.
- `process.env` set in `globalSetup` is inherited by the test run (with `--runInBand` the tests run in the same process).
- `@testcontainers/postgresql` 12.2.2 is CommonJS (no `"type": "module"`), engines `node >= 22.22` — fine with Jest CJS and Node 26.
- Local Docker is 20.10.17. If testcontainers fails to talk to it, report the error; do not change pins.

**`jest-e2e.json`**: add `"globalSetup": "<rootDir>/src/shared/tests/global-setup.ts"` and `"globalTeardown": "<rootDir>/src/shared/tests/global-teardown.ts"`. Keep `setupFiles`.

**`e2e-env.setup.ts`**: add `process.env.WORKOUT_DB_SCHEMA = 'workout';`. Never set `DB_*` here — it would overwrite the container's values.

**`database-test.helper.ts`** — a `getTestHelperModule` helper class:

```ts
export class DatabaseTestHelper {
    constructor(private readonly testHelper: TestHelper) {}

    async truncateAll(): Promise<void> {
        const dataSource = await this.testHelper.getService(DataSource);
        const tablePaths = dataSource.entityMetadatas.map(metadata => `"${metadata.schema}"."${metadata.tableName}"`);
        if (isEmpty(tablePaths)) {
            return;
        }
        await dataSource.query(`TRUNCATE ${tablePaths.join(', ')} RESTART IDENTITY CASCADE`);
    }
}
```

- Table list comes from entity metadata, so new entities are picked up automatically. Today it is a no-op (no entities).
- Usage in later suites: `await testHelper.getTestHelperModule(DatabaseTestHelper).truncateAll()` in `beforeAll` after `initialize()`.
- Raw SQL is fine here: test helper, not a service.

### Testing

`src/health/tests/health.e2e-spec.ts` — exactly these three cases, each `describe` with its own `TestHelper` (`initialize` in `beforeAll`, `close` in `afterAll`):

1. **Up:** `GET /health` → `200`, `body.info.database.status === 'up'`.
2. **Schema + migrations ran (AC 4):** via `DataSource`, assert a table `migrations` exists in schema `workout` (e.g. `dataSource.query` on `information_schema.tables` with bound params `$1`, `$2`). This proves the schema was created and `migrationsRun` executed (TypeORM creates the migrations table even with zero migrations).
3. **Down (separate `describe` and app):** `await (await testHelper.getService(DataSource)).destroy()`, then `GET /health` → `503`, `body.error.database.status === 'down'`, body has no `message` field under `database`. `app.close()` afterwards is safe: `@nestjs/typeorm` 10.0.2 only destroys the DataSource when `isInitialized` (verified in source).

Determinism (NFR28): no sleeps, no order dependence; the down case uses its own app instance.

### Coding rules that bite here (CLAUDE.md, binding)

- One type per file with `Type` suffix; no new types are expected in this story. The inline `globalThis` cast in setup/teardown is fine.
- Classes carry a role suffix: `HealthController`, `HealthModule`, `DatabaseTestHelper`.
- Booleans as predicates (`isInitialized`, `isEmpty`). lodash `isEmpty`/`isNil` over hand-rolled checks; arrow-form iteratees.
- Caller-first ordering: in `typeorm.config.ts` the exported `typeOrmConfig` goes above the private `createDataSource`.
- Helpers stay private to their file unless reused (`createDataSource` is not exported).
- Prettier: 4 spaces, single quotes, no trailing commas, 120 cols; `npm run format` rewrites `x => …` to `(x) => …` — keep the formatter output.
- No `console.*`. `process.env` only in `shared/validations`, `shared/database/data-source-options.ts` and the e2e setup files.
- Folder names are plural where they hold many things (`validations`, `enums`, `tests`) — the author corrected `validation/` → `validations/` in 1.1 review.

### Previous story intelligence (1.1)

- `EnvironmentVariablesValidation` (not `EnvironmentVariables`) in `src/shared/validations/` — the architecture still uses the old name/path; follow the code.
- `configureApp(app)` is shared by `main.ts` and `TestHelper`; never duplicate setup in tests.
- `TestHelper.getService(type)` is typed as returning a `Promise` but returns synchronously; `await` it.
- Reviewer removed tests that only re-asserted framework behavior; keep tests to what the ACs demand.
- `reflect-metadata` is loaded by Nest; any bare unit test using class-transformer must import it (not relevant unless you add one — don't).
- Changes are left uncommitted; the author reviews and commits (no commits, no branches).

### Git intelligence

- `dd092cc feat(1-1)` scaffolded everything under `src/shared/`; `50c0496 fix(1-1)` renamed the env class/folder and deleted 4 unit specs, 1 e2e spec and 2 mocks.
- No DB packages are installed yet; `node_modules/.bin` has no `typeorm`/`ts-node`.

### Verified technical facts (package sources for the pinned versions)

- `@nestjs/terminus@10.2.3`: peers accept Nest 10, `@nestjs/typeorm` 10, `reflect-metadata` 0.1.x. `TypeOrmHealthIndicator.pingCheck` default timeout 1000 ms; generic failure → `HealthCheckError('database is not available', { database: { status: 'down' } })`; `HealthCheckService.check` throws `ServiceUnavailableException(result)`.
- `@nestjs/typeorm@10.0.2`: peers `typeorm ^0.3.0`; `forRootAsync` supports `dataSourceFactory`; initializes the returned DataSource if not initialized; retry defaults 9 × 3000 ms; shutdown destroys only an initialized DataSource.
- `typeorm@0.3.20`: no automatic `CREATE SCHEMA`; migrations table built in `options.schema`; peer `ts-node ^10.7.0`, `pg ^8.5.1`.
- `@testcontainers/postgresql@12.2.2` → `testcontainers ^12.2.2`, CJS, `node >= 22.22`.

### Project Structure Notes

- Paths follow the architecture tree (`src/shared/database/`, `src/health/{health.module.ts,http/controllers,tests}`, `src/shared/tests/{global-setup,global-teardown,database-test.helper}.ts`).
- **Variance:** `typeorm.config.ts` is placed in `src/shared/config/` (mirrors `throttler.config.ts`); the architecture tree doesn't list a file for the `TypeOrmModule` registration.
- **Variance:** globs use the running file's extension instead of the literal `{ts,js}` (see *DataSource wiring*).
- **Variance:** the architecture tree lists `error-envelope.e2e-spec.ts` with a "migrations applied" assertion; that spec was removed in 1.1 review, so the assertion lives in `health.e2e-spec.ts`.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 1.2] — acceptance criteria
- [Source: _bmad-output/planning-artifacts/epics.md#Additional Requirements] — infrastructure & tooling, DataSource options, Testcontainers harness
- [Source: _bmad-output/planning-artifacts/architecture.md#Versions] — pins
- [Source: _bmad-output/planning-artifacts/architecture.md#Data Architecture] — schema, migrations, `migrationsRun`
- [Source: _bmad-output/planning-artifacts/architecture.md#Infrastructure & Deployment] — config vars, testing infra
- [Source: _bmad-output/planning-artifacts/architecture.md#Architectural Boundaries] — glob-loading risk under ts-jest
- [Source: _bmad-output/planning-artifacts/architecture.md#Complete Project Directory Structure] — file locations
- [Source: _bmad-output/planning-artifacts/prd.md] — FR45, FR46, FR52, NFR13, NFR17, NFR18, NFR27, NFR28
- [Source: _bmad-output/implementation-artifacts/1-1-scaffold-the-service-with-config-logging-error-envelope-and-edge-protection.md] — conventions, review outcome
- [Source: AI_WORKFLOW.md] — reviewer's test-scope and naming corrections
- [Source: CLAUDE.md] — coding, types, DB-access and migration rules (binding)

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- Red check: with the original `AllExceptionsFilter` restored, the down case fails (`Expected: 503, Received: 500`); with the pass-through it passes.
- Manual run used port 55432 for Postgres (5432 already taken by another local container); DB vars passed on the command line override `.env`.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- T1: Pinned `typeorm` 0.3.20, `@nestjs/typeorm` 10.0.2, `pg` 8.11.3, `@nestjs/terminus` 10.2.3; dev `@testcontainers/postgresql` 12.2.2, `ts-node` 10.9.2, `tsconfig-paths` 4.2.0. Added `typeorm`, `migration:generate`, `migration:run`; `test:e2e` now `--runInBand` without `--passWithNoTests`. `-d` in the shared `typeorm` script works for both `migration:run` and `migration:generate` (verified).
- T2: Six DB vars added to `EnvironmentVariablesValidation`; `DB_PASSWORD` has no default, so a missing value fails startup with `Invalid environment variable DB_PASSWORD: …` (verified). `.env.example` uses `DB_PASSWORD=change-me`.
- T3: `getDataSourceOptions()` reuses `validate(process.env)`. Globs are absolute and use the running file's extension (`.ts` under ts-jest/ts-node, `.js` in `dist/`) instead of the literal `{ts,js}`, because `dist/` contains `*.d.ts` files that would be `require`d. `typeOrmConfig` uses a private `createDataSource` that runs `CREATE SCHEMA IF NOT EXISTS` on a short-lived connection before returning the real DataSource (AC 4).
- The TypeORM CLI does not run that factory: `migration:run` on a database without the `workout` schema fails with `schema "workout" does not exist`; after one app boot (or e2e run) it reports "No migrations are pending" (verified).
- T4: `GET /health` (unversioned, `@SkipThrottle()`) with terminus `pingCheck('database')`. `AllExceptionsFilter` passes `ServiceUnavailableException` through as `503` with terminus's body, unlogged by the filter. Manual: up → 200 `{status:'ok',…}`; DB stopped → 503 `{status:'error', error:{database:{status:'down'}}}`, no host/driver details, `x-request-id` still set.
- T5: Jest `globalSetup`/`globalTeardown` start/stop `postgres:18-alpine` via Testcontainers (works with local Docker 20.10.17) and export `DB_*`. `e2e-env.setup.ts` sets only `WORKOUT_DB_SCHEMA`. `DatabaseTestHelper.truncateAll()` truncates tables from entity metadata (no-op today, no entities).
- T6: `health.e2e-spec.ts` has the three specified cases (up, schema + migrations table, down).
- T7: `format`, `build`, `lint`, `typecheck` clean; `npm test` → 6 unit + 3 e2e passing. Terminus logs `Health Check has failed!` during the down case; that's expected output, not a failure.

### File List

- `package.json` (modified)
- `package-lock.json` (modified)
- `jest-e2e.json` (modified)
- `.env.example` (modified)
- `src/app.module.ts` (modified)
- `src/shared/validations/environment-variables.validation.ts` (modified)
- `src/shared/filters/all-exceptions.filter.ts` (modified)
- `src/shared/tests/e2e-env.setup.ts` (modified)
- `src/shared/database/data-source-options.ts` (new)
- `src/shared/database/data-source.ts` (new)
- `src/shared/config/typeorm.config.ts` (new)
- `src/health/health.module.ts` (new)
- `src/health/http/controllers/health.controller.ts` (new)
- `src/health/tests/health.e2e-spec.ts` (new)
- `src/shared/tests/global-setup.ts` (new)
- `src/shared/tests/global-teardown.ts` (new)
- `src/shared/tests/database-test.helper.ts` (new)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (modified)

## Change Log

- 2026-12-01: Implemented Story 1.2: PostgreSQL connection with schema bootstrap and migrations on boot, `/health` endpoint with 503 pass-through, TypeORM CLI scripts, Testcontainers e2e harness. Status → review.
