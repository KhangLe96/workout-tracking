# Story 1.1: Scaffold the service with config, logging, error envelope and edge protection

Status: review

## Story

As an API integrator and operator,
I want a NestJS service on the pinned stack with validated configuration, structured request-ID logging, a single error envelope, rate limiting and a CORS whitelist,
so that every later story builds on one consistent, observable, protected foundation.

## Acceptance Criteria

**Scaffold & conventions**

1. The project is set up by porting `KhangLe96/be-test` file by file (NestJS 10, be-test's exact version pins, CommonJS) with `"strict": true` added. `npm run build`, `npm run lint` and `npm run typecheck` (`tsc --noEmit`) pass with zero errors (NFR22).
2. These be-test conventions are ported: `.eslintrc.js`, the `~*` → `src/*` alias (tsconfig `paths` + Jest `moduleNameMapper`), `jest.json` (`*.spec.ts`, `npm run test:unit`) and `jest-e2e.json` (`*.e2e-spec.ts`, `npm run test:e2e`), `npm test` running both, `.prettierrc` (4 spaces, 120 cols, single quotes, no trailing commas), and `src/shared/tests/test.helper.ts` (`TestHelper` + `getTestHelperModule`).
3. None of these are ported: Winston file transports (`winston-daily-rotate-file`), `dotenv` config, the hardcoded port `3000`, the `/api` docs path, the url-examination module, `app.controller.ts`.
4. When `main.ts` bootstraps, helmet and compression are applied, a global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` is registered, routes are prefixed `api/v1` (with `health` excluded), shutdown hooks are enabled (NFR14), and Swagger UI is served at `/api/docs` (FR48).

**Configuration**

5. `@nestjs/config` is set up with a class-validator `EnvironmentVariables` class (the single typed definition). If the app starts with a missing or invalid variable (e.g. non-numeric `PORT`, unknown `LOG_LEVEL`), startup fails with a message that names the variable (FR45).
6. Config is read only through `ConfigService<EnvironmentVariables, true>`. `process.env` is read only in `src/shared/config` (later stories add the data-source options and migrations).
7. `.env.example` lists every variable with placeholders. No secrets are committed (NFR18).

**Logging & request ID**

8. be-test's winston logger (`nest-winston`) is configured from `src/shared/config/logger.config.ts`, with a Console transport only: JSON outside development and be-test's text format in development. When any request is handled, exactly one JSON request log line is emitted with timestamp, level, `requestId`, method, path, status and duration (FR47, NFR23).
9. `userId` is included when the path contains `/users/:userId` (from `req.params`, with a URL-regex fallback). A test asserts this.
10. Request bodies and headers (including authorization/cookie) are never logged. The level follows `LOG_LEVEL` (NFR25).
11. An incoming `x-request-id` is echoed in the response header. Otherwise a new UUID is generated and echoed (NFR24).

**Error envelope**

12. There is an `ErrorCodeEnum` (`VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`, `INVALID_CURSOR`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `CORS_ORIGIN_NOT_ALLOWED`, `INTERNAL_ERROR`), a `DomainException(code, message, details?)` and a global `AllExceptionsFilter`. Every error body is `{ error: { code, message, details, requestId } }`, where `details` is `[]` when empty, each detail is `{ field, issue, code }`, and `requestId` equals the `x-request-id` response header (FR39).
13. Non-domain errors are mapped as follows:
    - `400` (including malformed JSON) → `VALIDATION_ERROR`
    - unknown route → `404 NOT_FOUND`
    - body over `BODY_LIMIT` (default `1mb`) → `413 PAYLOAD_TOO_LARGE` (NFR16)
    - other exposed client errors from the body parser (e.g. 415 unsupported encoding/charset) → `400 VALIDATION_ERROR`
    - anything else → `500 INTERNAL_ERROR`
14. `500` responses contain no stack trace, SQL or internal identifiers other than the request ID. The error is logged once at `error` level with its stack (FR40, NFR17).
15. The validation `exceptionFactory` flattens nested DTO errors into field paths such as `entries[1].sets[0].unit`. This is unit-tested.
16. A shared `ErrorResponseDto` Swagger schema is available for endpoints to reference.

**Rate limiting & CORS**

17. `ThrottlerModule` reads `THROTTLE_TTL` (ms) and `THROTTLE_LIMIT`, with a global `ThrottlerGuard` (in-memory, per instance). A client that exceeds the limit gets `429` with code `RATE_LIMITED` in the standard envelope (NFR29).
18. `WHITELIST_DOMAINS` (comma-separated, `*` wildcard) is converted by `convertToRegexWhiteList` in `src/shared/helpers/array.helper.ts`. A matching `Origin` succeeds with CORS headers. A non-matching `Origin` gets `403 CORS_ORIGIN_NOT_ALLOWED` in the standard envelope. A request without `Origin` is allowed. A unit test covers `convertToRegexWhiteList`, including wildcards.

**Tests**

19. `src/shared/tests/error-envelope.e2e-spec.ts` (run by `npm run test:e2e`) asserts all of the following:
    - `GET /api/docs` → `200`
    - the envelope for `404`, `413`, malformed-JSON `400` and a forced `500`
    - `x-request-id` propagation
    - the `429` (in a dedicated test; the harness otherwise raises the limit for determinism, NFR28)
    - the allowed, rejected and no-origin CORS cases

## Tasks / Subtasks

- [x] **T1. Write `package.json` and install** (AC 1, 3)
  - [x] Pins are listed in Dev Notes → *Dependencies*. Use exact versions (no `^`/`~`). Remove the packages listed there.
  - [x] Scripts are listed in Dev Notes → *Scripts*.
  - [x] Run `npm install` and commit `package-lock.json`.
- [x] **T2. Port the tooling configs** (AC 1, 2): `.eslintrc.js` (verbatim), `.prettierrc` (verbatim), `jest.json` and `jest-e2e.json` (be-test plus `setupFiles` for e2e), `tsconfig.json` (be-test plus `"strict": true`), `tsconfig.build.json`, `nest-cli.json` (only the `**/*.json` asset rule), `.gitignore` (be-test's plus `*.tsbuildinfo`).
- [x] **T3. Config** (AC 5–7)
  - [x] Write `src/shared/config/environment-variables.ts` with the `EnvironmentVariables` class and `validate()`.
  - [x] Wire `ConfigModule.forRoot({ isGlobal: true, validate })` in `AppModule`.
  - [x] Write `.env.example`.
  - [x] Write the unit test `src/shared/tests/environment-variables.spec.ts`: a non-numeric `PORT` and an unknown `LOG_LEVEL` each throw with the variable name, and an empty config yields the defaults.
- [x] **T4. Error contract** (AC 12–16)
  - [x] `ErrorCodeEnum`, `ErrorDetailType`, `ErrorResponseType`.
  - [x] `DomainException`.
  - [x] `AllExceptionsFilter` (`APP_FILTER`).
  - [x] `validationExceptionFactory`.
  - [x] Swagger DTOs: `ErrorResponseDto`, `ErrorBodyResponseDto`, `ErrorDetailResponseDto`.
  - [x] Unit tests `all-exceptions.filter.spec.ts` (every mapping row in Dev Notes) and `validation-exception.factory.spec.ts` (nested path flattening, `UNSUPPORTED_UNIT` and `413` rules).
- [x] **T5. Logger and request ID** (AC 8–11)
  - [x] Port `logger.config.ts`: a JSON console, the be-test text format in development, no file transports, plus `silent`.
  - [x] Add `requestLoggerMiddleware`, `resolveRequestId` and `extractUserId`.
  - [x] Write the unit test `request-logger.middleware.spec.ts`. It covers: one log line on `finish` with the required fields; `userId` from params and from the URL fallback; no body or headers in the line; an incoming ID reused (≤ 128 chars); an over-long ID replaced; the ID echoed in the header.
- [x] **T6. Throttler and CORS** (AC 17, 18)
  - [x] `throttler.config.ts` (`forRootAsync` + `ConfigService`) and a global `APP_GUARD` `ThrottlerGuard`.
  - [x] Port `array.helper.ts` and write `array.helper.spec.ts` (exact host, `*` port wildcard, `*.` subdomain wildcard, dots are literal, no partial match).
  - [x] `cors.config.ts`: the origin callback rejects with `DomainException(CORS_ORIGIN_NOT_ALLOWED)`.
- [x] **T7. Bootstrap** (AC 4, 8, 11, 13)
  - [x] `swagger.config.ts`, at `api/docs`, with `extraModels: [ErrorResponseDto]`.
  - [x] `app-setup.config.ts` `configureApp(app)` in the exact order given in Dev Notes.
  - [x] `main.ts`: `NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false })` → `configureApp` → `listen(PORT)`.
- [x] **T8. e2e harness and tests** (AC 2, 19)
  - [x] Port `TestHelper`. It calls `configureApp` and accepts extra controllers via `TestHelperOptionsType`.
  - [x] Write `e2e-env.setup.ts` and `mocks/error-probe.controller.ts`.
  - [x] Write `error-envelope.e2e-spec.ts` covering every case in AC 20 plus `userId` logging (see Testing).
- [x] **T9. Verify** (AC 1): `npm run build && npm run lint && npm run typecheck && npm test` all pass. Do one manual run: `npm run start:dev`, then open `/api/docs` in a browser and confirm that Swagger UI renders under helmet's CSP. Commit in small, meaningful steps (iterative commits are a graded deliverable).

## Dev Notes

### Scope boundaries (read first)

- **There is no database in this story.** Do not add TypeORM, `pg`, `@nestjs/terminus`, Testcontainers, the `/health` controller, Docker or CI. Those belong to Stories 1.2 and 1.3. `npm run test:e2e` must pass **without Docker**.
- **Env vars in this story:** only those 1.1 uses, which are `NODE_ENV`, `PORT`, `LOG_LEVEL`, `BODY_LIMIT`, `THROTTLE_TTL`, `THROTTLE_LIMIT` and `WHITELIST_DOMAINS`. Later stories add `DB_*` and `WORKOUT_DB_SCHEMA` (1.2), `MAX_ENTRIES_PER_REQUEST` and `MAX_SETS_PER_ENTRY` (2.2), and `CURSOR_SECRET` (3.1). This follows the CLAUDE.md rule "nothing speculative".
- **No feature modules and no unit registry.** `UNSUPPORTED_UNIT` exists only in the enum. The validation factory must not import anything unit-specific (see the *Validation exception factory* section below).
- The only routes are Swagger (`/api/docs`) and test-only probe routes. A 404 for everything else is expected.

### Dependencies (exact pins, from be-test `package.json`)

**dependencies:**
- `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`: 10.0.0
- `@nestjs/swagger` 7.3.0, `swagger-ui-express` 5.0.0
- `@nestjs/throttler` 5.1.2
- **`@nestjs/config` 3.2.0** (new)
- `class-transformer` 0.5.1, `class-validator` 0.14.1
- `compression` 1.7.4, `helmet` 7.1.0
- `lodash` 4.17.21, `@types/lodash` 4.14.202
- `nest-winston` 1.9.4, `winston` 3.11.0
- `reflect-metadata` 0.1.13, `rxjs` 7.8.1

**devDependencies:**
- `@nestjs/cli`, `@nestjs/schematics`, `@nestjs/testing`: 10.0.0
- `@types/express` 4.17.21, `@types/jest` 29.5.12, `@types/node` 20.11.19, `@types/supertest` 6.0.2
- **`@types/compression` 1.7.5** (new, needed for strict mode)
- `@typescript-eslint/eslint-plugin` and `@typescript-eslint/parser` 7.0.1
- `eslint` 8.56.0, `eslint-config-prettier` 9.1.0, `eslint-plugin-prettier` 5.1.3
- `jest` 29.7.0, `ts-jest` 29.1.2, `prettier` 3.2.5, `supertest` 6.3.4
- `typescript` 5.1.3

**Removed from be-test:** `@nestjs/axios`, `dotenv`, `winston-daily-rotate-file`, `ts-loader`, `ts-node`, `tsconfig-paths`. Nothing uses them. `@nestjs/cli` brings its own path rewriting for `nest build`. Story 1.2 may re-add `ts-node` for the TypeORM CLI. Do not add it now.

Environment: Node v26.13.1, npm 11.20.0 locally. Do **not** upgrade any pin. The architecture accepts that these versions are unpatched.

### Scripts

| Script | Command |
|---|---|
| `build` | `nest build` |
| `start` | `nest start` |
| `start:dev` | `nest start --watch` |
| `start:prod` | `node dist/main` |
| `format` | `prettier --write "src/**/*.ts"` |
| `lint` | `eslint "src/**/*.ts"` (**no `--fix`**, so CI fails on violations) |
| `typecheck` | `tsc --noEmit` |
| `test:unit` | `jest --config jest.json` |
| `test:e2e` | `jest --config jest-e2e.json` |
| `test` | `npm run test:unit && npm run test:e2e` |

Do not port `test:debug`, `start:debug`, `test:watch` or `test:cov`. `test:debug` needs ts-node, and the others are not required.

### Tooling configs

- `tsconfig.json`: be-test verbatim (`module: commonjs`, `target: es2021`, decorators + `emitDecoratorMetadata`, `esModuleInterop`, `resolveJsonModule`, `incremental`, `baseUrl: ./`, `paths: { "~*": ["src/*"] }`, `skipLibCheck`) **plus `"strict": true`**.
  - `incremental` + `tsc --noEmit` writes `tsconfig.tsbuildinfo`, so add `*.tsbuildinfo` to `.gitignore`.
- **Alias usage:** `~*` maps to `src/*` with **no slash**, so imports are written `~shared/config/app-setup.config` and `~app.module`. The Jest mapper is `"^~(.*)$": "<rootDir>/src/$1"`.
- `tsconfig.build.json`: be-test's `exclude` (`node_modules`, `test`, `dist`, `**/*spec.ts`) plus `"src/**/tests/**"`, so test helpers and probe controllers never reach `dist/`.
- `jest.json`: be-test verbatim.
- `jest-e2e.json`: be-test plus `"setupFiles": ["<rootDir>/src/shared/tests/e2e-env.setup.ts"]`. Both keep `testTimeout: 100000` and `forceExit: true`.
- `nest-cli.json`: `{ "collection": "@nestjs/schematics", "sourceRoot": "src", "compilerOptions": { "assets": [{ "include": "**/*.json", "watchAssets": false }] } }`. Story 2.1 relies on this rule.
- `.eslintrc.js`: verbatim. It uses 2-space indentation because it is ignored by ESLint and not covered by `format`, so leave it as is.

### Target file tree (create exactly these)

```
.env.example  .gitignore  package.json  package-lock.json
tsconfig.json  tsconfig.build.json  nest-cli.json  jest.json  jest-e2e.json  .eslintrc.js  .prettierrc
src/main.ts
src/app.module.ts                               # ConfigModule.forRoot (global, validate), throttlerConfig, APP_GUARD ThrottlerGuard, APP_FILTER AllExceptionsFilter
src/shared/config/environment-variables.ts      # EnvironmentVariables + validate()
src/shared/config/app-setup.config.ts           # configureApp(app)
src/shared/config/logger.config.ts              # createWinstonLogger(), requestLoggerMiddleware, resolveRequestId, extractUserId
src/shared/config/throttler.config.ts           # throttlerConfig = ThrottlerModule.forRootAsync(...)
src/shared/config/cors.config.ts                # buildCorsOptions(whitelistDomains): CorsOptions
src/shared/config/swagger.config.ts             # setupSwagger(app)
src/shared/enums/error-code.enum.ts             # ErrorCodeEnum
src/shared/enums/log-level.enum.ts              # LogLevelEnum (winston npm levels + silent)
src/shared/enums/node-environment.enum.ts       # NodeEnvironmentEnum (development | production | test)
src/shared/exceptions/domain.exception.ts       # DomainException
src/shared/filters/all-exceptions.filter.ts     # AllExceptionsFilter
src/shared/validation/validation-exception.factory.ts
src/shared/types/error-detail.type.ts           # ErrorDetailType { field, issue, code }
src/shared/types/error-response.type.ts         # ErrorResponseType
src/shared/types/test-helper-options.type.ts    # TestHelperOptionsType { overrideBuilder?, controllers? }
src/shared/http/dto/error-response.dto.ts
src/shared/http/dto/error-body-response.dto.ts
src/shared/http/dto/error-detail-response.dto.ts
src/shared/helpers/array.helper.ts              # convertToRegexWhiteList (ported verbatim)
src/shared/tests/test.helper.ts
src/shared/tests/e2e-env.setup.ts
src/shared/tests/mocks/error-probe.controller.ts
src/shared/tests/error-envelope.e2e-spec.ts
src/shared/tests/all-exceptions.filter.spec.ts
src/shared/tests/validation-exception.factory.spec.ts
src/shared/tests/environment-variables.spec.ts
src/shared/tests/request-logger.middleware.spec.ts
src/shared/tests/array.helper.spec.ts
src/shared/tests/mocks/nested-validation.dto.ts # fixture DTO classes for the factory spec
```

Do **not** create `user-param.dto.ts`, `numeric-column.transformer.ts`, `database/` or `health/`. Later stories own them.

- **Enum files:** if you think `LogLevelEnum` or `NodeEnvironmentEnum` are overkill, `@IsIn([...])` over a constant is acceptable. Whichever you choose, keep one enum or type per file with the right suffix (CLAUDE.md).

### Coding rules that bite in this story (CLAUDE.md, binding)

- **Types and naming:**
  - Use one `type` per file, with a `Type` suffix and a matching file name. Enums use the `Enum` suffix.
  - Classes carry a role suffix (`…Filter`, `…Exception`, `…Dto`, `…Controller`).
  - Booleans start with `is`/`does`/`has`/`can` (`isValidOrigin`, `isExposed`).
- **lodash:**
  - Use the arrow form: `groupBy(errors, error => error.field)`, never `groupBy(errors, 'field')`.
  - Use `isNil`, `isEmpty`, `uniq` and similar instead of hand-rolled checks.
- **Iteration and ordering:**
  - Prefer `.map`/`.flatMap`/`.reduce` over `for..of` when building values.
  - Order methods caller-first: `catch()` at the top, private helpers below in call order.
- **Helpers and parameters:**
  - Helpers stay private to their file unless they are reused. The exception is `logger.config.ts` exporting `resolveRequestId`/`extractUserId`, because the spec tests them.
  - More than 4 params → use a `…ParamsType` object.
- **Logging:**
  - No `console.*` anywhere. Use `new Logger(Class.name)`.
  - Log structured objects, e.g. `logger.log({ message: 'request completed', requestId, ... })`.
- **Formatting:** Prettier with 4 spaces, single quotes, no trailing commas, 120 cols. Run `npm run format` before `lint`.

### Configuration (`environment-variables.ts`)

```ts
export class EnvironmentVariables {
    @IsEnum(NodeEnvironmentEnum) NODE_ENV: NodeEnvironmentEnum = NodeEnvironmentEnum.PRODUCTION;
    @IsInt() @Min(1) @Max(65535) PORT: number = 3000;
    @IsEnum(LogLevelEnum) LOG_LEVEL: LogLevelEnum = LogLevelEnum.INFO;          // error|warn|info|http|verbose|debug|silly|silent
    @Matches(/^\d+(b|kb|mb)$/i) BODY_LIMIT: string = '1mb';
    @IsInt() @Min(1) THROTTLE_TTL: number = 60000;                               // milliseconds (throttler v5)
    @IsInt() @Min(1) THROTTLE_LIMIT: number = 100;
    @IsString() @IsNotEmpty() WHITELIST_DOMAINS: string = 'localhost:*';         // comma-separated; split in cors.config
}
export function validate(config: Record<string, unknown>): EnvironmentVariables { /* plainToInstance(..., { enableImplicitConversion: true }) → validateSync → throw new Error naming each failing property + constraints */ }
```

- **Explicit property types** (`PORT: number = 3000`) are mandatory. Without them, `design:type` metadata is missing and implicit conversion silently fails.
- **The error message must include the property name**, e.g. `Invalid environment variable PORT: PORT must be an integer number`. The spec asserts on the name.
- **`ConfigModule.forRoot` validates synchronously when `app.module.ts` is imported.** Changing `process.env` after the import has no effect. This is why the e2e `429` test uses a per-route `@Throttle` override (see Testing) instead of env.
- **Reading config:** use `ConfigService<EnvironmentVariables, true>` and `config.get('PORT', { infer: true })`.
- **`.env.example`** contains every variable above, with the defaults as placeholders and a comment per line.
- **`.env` stays gitignored.** `@nestjs/config` loads `.env` by default. Keep that for local dev: real env vars win over the file.

### Bootstrap order (`configureApp(app: NestExpressApplication)`) — exact order

1. `app.useLogger(createWinstonLogger(config))`. The app is created with `bufferLogs: true`, so earlier logs are flushed here.
2. `app.use(requestLoggerMiddleware)`. This **must be first**, so that body-parser 400/413 and CORS 403 errors carry the ID and get a log line.
3. `app.use(helmet())`, then `app.use(compression())`.
4. `app.useBodyParser('json', { limit: BODY_LIMIT })`. This is verified to exist in platform-express 10.0.0 with the signature `useBodyParser(parser, options?)`. The app is created with `bodyParser: false`, so this is the only parser. No urlencoded parser is added.
5. `app.enableCors(buildCorsOptions(WHITELIST_DOMAINS))`.
6. `app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationExceptionFactory }))`.
7. `app.setGlobalPrefix('api/v1', { exclude: ['health'] })`.
8. `setupSwagger(app)`, which uses `SwaggerModule.setup('api/docs', ...)` (not affected by the global prefix).
9. `app.enableShutdownHooks()`.

**Shared by `main.ts` and `TestHelper`:** both call `configureApp`, so the e2e suite exercises the real pipeline. Never duplicate setup in `TestHelper`. The be-test version re-registered the `ValidationPipe`; remove that.

### Logger (`logger.config.ts`)

- **`createWinstonLogger(config)`** returns `WinstonModule.createLogger({ level, transports: [new transports.Console({ format, silent })] })`:
  - `silent = LOG_LEVEL === 'silent'`.
  - `level = LOG_LEVEL` when not silent.
  - Outside development, `format = format.combine(format.timestamp(), format.json())`. This produces one JSON object per line with `timestamp`, `level`, `message`, `context` and every structured field.
  - In development, use be-test's `cli + splat + timestamp + printf(formatLog)`, extended to append the remaining structured fields as JSON so `requestId` etc. are still visible.
  - be-test imports `TransformableInfo` from `logform` (a winston dependency). That is fine.
- **nest-winston 1.9.4 `log(obj)`** destructures `{ message, level='info', ...meta }` and passes `meta` as fields. Its `error(err)` adds `stack` when given an `Error`. Verified in the package source.
- **`requestLoggerMiddleware(req, res, next)`:**
  - `const requestId = resolveRequestId(req.header('x-request-id'))`. This reuses the incoming value only if it is non-empty and ≤ 128 chars; otherwise it uses `randomUUID()` from `node:crypto`.
  - `res.locals.requestId = requestId`, then `res.setHeader('x-request-id', requestId)`.
  - `const start = process.hrtime.bigint()`.
  - `res.on('finish', () => logger.log({ message: 'request completed', requestId, method: req.method, path: req.path, statusCode: res.statusCode, durationMs, userId }))`. Use `path`, never `originalUrl`/query, because cursors live in the query. Omit `userId` when it is undefined (`omitBy(..., isNil)`).
  - `next()`.
- **`extractUserId(req)`** returns `req.params?.userId ?? req.originalUrl.match(/\/users\/([0-9a-f-]{36})(?:\/|\?|$)/i)?.[1]`. Express may have cleared `req.params` by the time `finish` fires, which is why the fallback is mandatory.
- **What is never logged:** `req.body`, `req.headers`, cookies or the query string.

### Error contract

**`DomainException extends HttpException`.** Its constructor is `(code: ErrorCodeEnum, message: string, details: ErrorDetailType[] = [])`. The HTTP status is looked up from a **private** `const` `Record<ErrorCodeEnum, HttpStatus>` inside `domain.exception.ts`; `Record` makes the mapping exhaustive at compile time:

| Codes | HTTP status |
|---|---|
| `VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`, `INVALID_CURSOR` | 400 |
| `CORS_ORIGIN_NOT_ALLOWED` | 403 |
| `NOT_FOUND` | 404 |
| `PAYLOAD_TOO_LARGE` | 413 |
| `RATE_LIMITED` | 429 |
| `INTERNAL_ERROR` | 500 |

Expose `code` and `details` as readonly properties.

**`AllExceptionsFilter` (`@Catch()`, registered as `APP_FILTER` in `AppModule`).** `requestId = response.locals.requestId`. It maps exceptions in this order:

| Input | Status / code | Message |
|---|---|---|
| `DomainException` | its own status / code / details | its message |
| `HttpException` 404 (Nest's `Cannot GET …`) | 404 `NOT_FOUND` | `Route not found.` (do not echo the path) |
| `HttpException` 413 | 413 `PAYLOAD_TOO_LARGE` | `Request body is too large.` |
| `HttpException` 429 (`ThrottlerException`) | 429 `RATE_LIMITED` | `Too many requests, please retry later.` |
| `HttpException` 400 (incl. malformed JSON → Nest maps body-parser `SyntaxError` to `BadRequestException`) | 400 `VALIDATION_ERROR` | `Request body is not valid JSON.` for SyntaxError-origin, else a generic validation message |
| `http-errors` object with `expose === true` and `status === 413` (body-parser `entity.too.large`, not wrapped by Nest) | 413 `PAYLOAD_TOO_LARGE` | `Request body is too large.` |
| `http-errors` object with `expose === true` and any other 4xx (415 `encoding.unsupported`/`charset.unsupported`, 400) | 400 `VALIDATION_ERROR` | generic |
| anything else (incl. other `HttpException`s, raw `Error`) | 500 `INTERNAL_ERROR` | `An unexpected error occurred.` + `logger.error({ message: 'Unhandled exception', requestId, stack })` exactly once |

**Notes on the filter:**
- **Mapping verified against `@nestjs/core` 10.0.0 `RoutesResolver.mapExternalException`:** only `SyntaxError`/`URIError` are wrapped into `BadRequestException`. Other body-parser errors arrive raw, so detect them by shape (`typeof err.status === 'number' && err.expose === true`) and keep a typed guard private to the filter.
- **Errors raised outside the router still reach the filter:** Nest's 404 handler and the express error handler both run global filters (including `APP_FILTER`). If a manual test shows otherwise, fall back to `app.useGlobalFilters(new AllExceptionsFilter())` in `configureApp`. The e2e suite is the proof.
- **Never put any of these in a response:** `exception.message` from non-domain errors, `stack`, SQL or `err.type`. Only the fixed messages above.
- **Body shape:** always `{ error: { code, message, details, requestId } }` (`ErrorResponseType`), with `details` defaulting to `[]`.

**`validationExceptionFactory(errors: ValidationError[]): DomainException`**
- **Flattening:** recursively flatten `children`. Build the path from `property`. A numeric property (an array index) becomes `[n]`; anything else becomes `.prop` (no leading dot at the root). Expected result: `entries[1].sets[0].unit`.
- **One detail per field path:**
  - `issue` = that path's constraint messages joined with `'; '`.
  - `code` = the first constraint `contexts[name]?.errorCode` if present, otherwise `PAYLOAD_TOO_LARGE` if the constraint name is `arrayMaxSize`, otherwise `VALIDATION_ERROR`.
  - This keeps `shared/` free of unit knowledge. Story 2.1's `@IsSupportedUnit()` will set `context: { errorCode: ErrorCodeEnum.UNSUPPORTED_UNIT }`. Use the `ARRAY_MAX_SIZE` constant exported by class-validator rather than the string literal.
- **Top-level result, in this order:**
  1. If any detail has code `PAYLOAD_TOO_LARGE` → `413 PAYLOAD_TOO_LARGE`.
  2. Else if every detail is `UNSUPPORTED_UNIT` → `400 UNSUPPORTED_UNIT`.
  3. Else → `400 VALIDATION_ERROR`, with message `Request validation failed.`
- **Whitelist errors:** `forbidNonWhitelisted` errors (constraint `whitelistValidation`) become a normal `VALIDATION_ERROR` detail for that field.

**Swagger DTOs:** `ErrorDetailResponseDto { field, issue, code }`, `ErrorBodyResponseDto { code (enum: ErrorCodeEnum), message, details: ErrorDetailResponseDto[] (type: [ErrorDetailResponseDto]), requestId }` and `ErrorResponseDto { error: ErrorBodyResponseDto }`.
- Use explicit `@ApiProperty`. There is no Swagger CLI plugin in `nest-cli.json`.
- Register them through `SwaggerModule.createDocument(app, config, { extraModels: [ErrorResponseDto] })` so the schema exists before any endpoint references it.

### Throttler and CORS

- **`throttler.config.ts`:** `ThrottlerModule.forRootAsync({ inject: [ConfigService], useFactory: (config: ConfigService<EnvironmentVariables, true>) => [{ ttl: config.get('THROTTLE_TTL', { infer: true }), limit: config.get('THROTTLE_LIMIT', { infer: true }) }] })`.
  - In v5, `ttl` is in **ms**.
  - The array form names the throttler `default`.
  - Register `{ provide: APP_GUARD, useClass: ThrottlerGuard }` in `AppModule` (same as be-test).
- **`cors.config.ts`:** keep be-test's origin callback logic:
  - no `Origin` → allow;
  - strip `https://`/`http://`;
  - test the origin against `convertToRegexWhiteList(WHITELIST_DOMAINS.split(',').map(trim))`;
  - otherwise `callback(new DomainException(ErrorCodeEnum.CORS_ORIGIN_NOT_ALLOWED, 'Origin is not allowed.'), false)`.
  - **Deliberately return 403 via `DomainException`, not be-test's `BadRequestException`.** Do not echo the origin in the response message.
- **`array.helper.ts`:** port verbatim (the regex `^${item.replace(/\./g,'\\.').replace(/\*/g,'.*')}$`). Only the formatting may change, to satisfy Prettier and the arrow style.

### Testing

**Unit tests** (`npm run test:unit`, no network, no Docker):
- `environment-variables.spec.ts`
- `all-exceptions.filter.spec.ts`: one test per mapping row, using a mocked `ArgumentsHost` with `res.locals.requestId`. It asserts the status, the body and that `logger.error` is called once only for 500s.
- `validation-exception.factory.spec.ts`: run real `class-validator` `validate()` on the fixture DTOs in `tests/mocks/nested-validation.dto.ts` (`{ entries: [{ sets: [{ unit }] }] }` with `@ValidateNested({ each: true })` + `@Type`) to get a real `entries[1].sets[0].unit` path. It also checks the context-code rule (a fixture with `context: { errorCode: UNSUPPORTED_UNIT }`) and the `ArrayMaxSize` → 413 rule.
- `request-logger.middleware.spec.ts`: a fake `req`/`res` (`EventEmitter` + `locals`/`setHeader`), with `jest.spyOn(Logger.prototype, 'log')` or an injected logger.
- `array.helper.spec.ts`

**e2e tests** (`npm run test:e2e`, in-process app via `TestHelper`, **no DB**):

`e2e-env.setup.ts` (Jest `setupFiles`) must set **every** env var explicitly, so a developer's local `.env` cannot change the results:
- `NODE_ENV=test`, `LOG_LEVEL=silent`
- `THROTTLE_TTL=60000`, `THROTTLE_LIMIT=10000`
- `BODY_LIMIT=1kb`
- `WHITELIST_DOMAINS=localhost:*,*.allowed.test`

`TestHelper` (ported from be-test):
- `initialize(options?: TestHelperOptionsType)` builds `Test.createTestingModule({ imports: [AppModule], controllers: options?.controllers ?? [] })`, applies `overrideBuilder`, compiles, then `createNestApplication<NestExpressApplication>({ bodyParser: false, bufferLogs: true })`, then `configureApp(app)`, then `init()`.
- Keep `close`, `getService` and `getTestHelperModule`. Keep `get(url)` and add `post(url)`. Add only what this suite needs.

`mocks/error-probe.controller.ts` (`@Controller('__test')`, so its routes live under `/api/v1/__test/...`):
- `GET boom`: throws `new Error('SELECT secret FROM internal')`. The test asserts the body contains no `SELECT`, no `secret` and no `stack`.
- `GET throttled`: decorated `@Throttle({ default: { limit: 2, ttl: 60000 } })`. The test sends three calls and expects the third to return `429 RATE_LIMITED`. Using a per-route override is deterministic and independent of the env limit.
- `POST echo`: takes `@Body()` and returns it. Use it for the malformed JSON and the 2 kb body (with `BODY_LIMIT=1kb`).
- `GET users/:userId/probe`: returns `{}`. Use it for the `userId` log assertion (spy on the request logger's `Logger.log`, or on `Logger.prototype.log`, and match `userId` in the `request completed` call).

`error-envelope.e2e-spec.ts` cases:
- `GET /api/docs` → 200.
- `GET /api/v1/nope` → 404 `NOT_FOUND` envelope.
- `POST __test/echo` with a 2 kb JSON body → 413 `PAYLOAD_TOO_LARGE`.
- `POST __test/echo` with `{bad json` (`Content-Type: application/json`) → 400 `VALIDATION_ERROR`.
- `GET __test/boom` → 500 `INTERNAL_ERROR` with no leakage.
- `x-request-id: abc-123` → echoed in the header and present in `body.error.requestId`.
- No incoming ID → the header is a UUID and matches `body.error.requestId`.
- An over-long incoming ID (200 chars) → replaced.
- 429 via `__test/throttled`.
- CORS: `Origin: http://localhost:4200` on `__test/users/<uuid>/probe` → 200 with `access-control-allow-origin: http://localhost:4200`; `Origin: https://api.allowed.test` → 200 (subdomain wildcard). `Origin: https://evil.example` → 403 `CORS_ORIGIN_NOT_ALLOWED` envelope with a request ID. No `Origin` → not rejected.
- A `userId` log line via `__test/users/<uuid>/probe`.

**For every envelope assertion:** `details` is an array, `requestId === res.headers['x-request-id']`, and no extra keys are present.

**Determinism (NFR28):** no wall-clock sleeps, no reliance on test order. Each `describe` creates and closes its own `TestHelper`.

### Previous story / git intelligence

This is the first story. The repo contains only planning docs, `_bmad/`, `.claude/`, `CLAUDE.md` and an empty `docs/`. There is no `package.json` or `.gitignore` yet, so everything is created fresh (nothing to preserve).

The architecture records one earlier attempt: an initial Story 1.1 cut used the Nest 12 CLI, generated an ESM-only project with Vitest, oxlint, `@nestjs/observe` and `@nestjs/mau`, and needed Jest ESM workarounds. The author then switched to NestJS 10 + be-test pins. **Do not run `nest new`. Do not use ESM, Vitest or pino.**

### Verified technical facts (checked against the package sources for the pinned versions)

- `@nestjs/platform-express@10.0.0` has `useBodyParser<Options>(parser: 'json'|..., options?: Omit<Options,'verify'>)`.
- `@nestjs/core@10.0.0` `RoutesResolver.mapExternalException` wraps only `SyntaxError`/`URIError` into `BadRequestException`. Other middleware errors reach the global filters raw, through `setErrorHandler`.
- `@nestjs/throttler@5.1.2`:
  - `Throttle(options: Record<string, { limit?, ttl? }>)` (named-throttler form) and `SkipThrottle(skip?: Record<string, boolean>)`;
  - `ttl` is in ms.
- `@nestjs/config@3.2.0`: `forRoot` is synchronous. `validate(config)` runs at call time, and its return value is assigned back to `process.env` and the validated config.
- `nest-winston@1.9.4`: `log(objectMessage)` spreads every field except `message`/`level` into the winston meta.

### Known conflicts / decisions to flag

- **`EnvironmentVariables` has no role suffix.** CLAUDE.md asks for a role suffix on classes, but the architecture and epics name the class `EnvironmentVariables` explicitly. Keep the documented name and mention the conflict in the completion notes. Renaming is the author's call.
- **Default `THROTTLE_LIMIT=100` per 60 s.** be-test's `.env.example` used 10. 100 is a placeholder default; record it in `.env.example`.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 1.1] — the acceptance criteria
- [Source: _bmad-output/planning-artifacts/epics.md#Additional Requirements] — the starter template and the cross-cutting platform
- [Source: _bmad-output/planning-artifacts/architecture.md#Selected Starter: be-test (NestJS 10) ported file by file] — the port and do-not-port lists
- [Source: _bmad-output/planning-artifacts/architecture.md#Versions] — the pins
- [Source: _bmad-output/planning-artifacts/architecture.md#Infrastructure & Deployment] — config vars, logging, request ID and bootstrap order
- [Source: _bmad-output/planning-artifacts/architecture.md#API & Communication Patterns] — error codes, error flow and validation
- [Source: _bmad-output/planning-artifacts/architecture.md#Validation Issues Addressed] — items 2 (filter mapping) and 3 (`userId` in logs)
- [Source: _bmad-output/planning-artifacts/architecture.md#Implementation Patterns & Consistency Rules] — logging, errors and config access
- [Source: _bmad-output/planning-artifacts/prd.md#Error Codes], [#Rate Limits], [#CORS], NFR16, NFR22–NFR25, NFR28, NFR29
- [Source: CLAUDE.md] — the coding style and types rules (binding; CLAUDE.md wins over the architecture)
- be-test sources: `https://github.com/KhangLe96/be-test` (`package.json`, `.eslintrc.js`, `.prettierrc`, `jest*.json`, `tsconfig*.json`, `nest-cli.json`, `src/main.ts`, `src/config/logger.config.ts`, `src/config/throttler.config.ts`, `src/core/helpers/array.helper.ts`, `src/core/tests/test.helper.ts`)

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- `Reflect.getMetadata is not a function` in the isolated `environment-variables.spec.ts`: Nest loads `reflect-metadata` itself, a bare unit test does not, so the class-transformer-based specs import it explicitly.
- The winston JSON-format test was flaky: Jest's `console._stdout` differs between single-file and multi-file runs. The test now spies on `transports.Console.prototype.log` and reads the formatted line from `info[Symbol.for('message')]`.
- `npm run format` (be-test `.prettierrc`, Prettier 3 default `arrowParens: "always"`) rewrites `x => …` to `(x) => …`. Kept the formatter output, since lint enforces Prettier.

### Implementation Plan

Followed T1→T9 in order with red→green per task: package/tooling → env config → error contract → logger/request-id → throttler/CORS → bootstrap (`configureApp`, shared by `main.ts` and `TestHelper`) → e2e harness → full verification + manual run. Every non-domain error is mapped by the filter to a `DomainException`, then serialized once, so there is a single envelope code path and no extra result type.

### Completion Notes List

- Ultimate context engine analysis completed: comprehensive developer guide created.
- All 9 tasks are done. `npm run build && npm run lint && npm run typecheck && npm test` all pass: 39 unit tests across 5 suites and 14 e2e tests in 1 suite, with no Docker or DB.
- Manual run: `npm run start:dev` (NODE_ENV=development):
  - `/api/docs` returns 200.
  - Swagger HTML loads only external same-origin scripts (`swagger-ui-bundle.js`, `swagger-ui-init.js`), which helmet's default `script-src 'self'` CSP allows. All assets return 200.
  - The `/api/docs-json` schemas include `ErrorResponseDto`, `ErrorBodyResponseDto`, `ErrorDetailResponseDto` and `ErrorCodeEnum`.
  - `PORT=abc` fails startup with `Invalid environment variable PORT: …`.
  - The production run emits one JSON line per request (`timestamp`, `level`, `requestId`, `method`, `path`, `statusCode`, `durationMs`).
  - **Not done by the agent:** a visual check in a real browser. Please open `/api/docs` once to confirm the UI renders.
- **Decision (malformed JSON detection):** Nest 10.0.0 wraps body-parser's `SyntaxError` as `new BadRequestException(err.message)` and drops the original, so the filter recognizes it with `/\bJSON\b/` on the message (V8 JSON.parse messages always contain "JSON"). Other 400s get the generic message. Both outcomes are `VALIDATION_ERROR`, so only the message text depends on this heuristic.
- **Decision (filter structure):** the filter maps every exception to a `DomainException` and serializes that. A 500 is logged when the mapped code is `INTERNAL_ERROR`, so a deliberately thrown `DomainException(INTERNAL_ERROR)` is logged too.
- **Decision (factory messages):** the spec doesn't define these, so the top-level messages are `Request body is too large.` (413) and `Request contains an unsupported unit.` (`UNSUPPORTED_UNIT`). An empty detail list is never reported as `UNSUPPORTED_UNIT` (`every()` on `[]` would be vacuously true).
- **Flagged conflict:** `EnvironmentVariables` has no role suffix (CLAUDE.md), but the documented name was kept as the Dev Notes instruct. Renaming is the author's call.
- `THROTTLE_LIMIT` defaults to 100 per 60 s (be-test used 10). This is recorded in `.env.example`.
- T8 says "every case in AC 20". There is no AC 20, so this was read as AC 19, and all AC 19 cases are covered.
- All changes are left uncommitted in the working tree for the author to review and commit.

### File List

- .env.example
- .eslintrc.js
- .gitignore
- .prettierrc
- jest.json
- jest-e2e.json
- nest-cli.json
- package.json
- package-lock.json
- tsconfig.json
- tsconfig.build.json
- src/main.ts
- src/app.module.ts
- src/shared/config/app-setup.config.ts
- src/shared/config/cors.config.ts
- src/shared/config/environment-variables.ts
- src/shared/config/logger.config.ts
- src/shared/config/swagger.config.ts
- src/shared/config/throttler.config.ts
- src/shared/enums/error-code.enum.ts
- src/shared/enums/log-level.enum.ts
- src/shared/enums/node-environment.enum.ts
- src/shared/exceptions/domain.exception.ts
- src/shared/filters/all-exceptions.filter.ts
- src/shared/helpers/array.helper.ts
- src/shared/http/dto/error-body-response.dto.ts
- src/shared/http/dto/error-detail-response.dto.ts
- src/shared/http/dto/error-response.dto.ts
- src/shared/types/error-detail.type.ts
- src/shared/types/error-response.type.ts
- src/shared/types/test-helper-options.type.ts
- src/shared/validation/validation-exception.factory.ts
- src/shared/tests/all-exceptions.filter.spec.ts
- src/shared/tests/array.helper.spec.ts
- src/shared/tests/e2e-env.setup.ts
- src/shared/tests/environment-variables.spec.ts
- src/shared/tests/error-envelope.e2e-spec.ts
- src/shared/tests/mocks/error-probe.controller.ts
- src/shared/tests/mocks/nested-validation.dto.ts
- src/shared/tests/request-logger.middleware.spec.ts
- src/shared/tests/test.helper.ts
- src/shared/tests/validation-exception.factory.spec.ts
- _bmad-output/implementation-artifacts/sprint-status.yaml
- _bmad-output/implementation-artifacts/1-1-scaffold-the-service-with-config-logging-error-envelope-and-edge-protection.md

## Change Log

- 2026-11-30: Implemented Story 1.1. The service is scaffolded from be-test (NestJS 10, strict TS), with validated env config, a winston JSON logger with request IDs, a single error envelope, a throttler, a CORS whitelist and Swagger at `/api/docs`. Added 39 unit tests and 14 e2e tests. Status is now review.
