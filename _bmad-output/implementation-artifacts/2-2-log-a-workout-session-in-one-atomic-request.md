# Story 2.2: Log a workout session in one atomic request

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a client app logging a training session,
I want to submit one or more exercises with their sets in kg or lb in one request,
so that the whole session is stored correctly on my local workout day, or rejected with clear field errors.

## Acceptance Criteria

*Endpoint and validation*

1. **Given** `POST /api/v1/users/:userId/workouts` with body `{ date?, timezone?, entries: [{ exerciseName, date?, sets: [{ reps, weight, unit }] }] }`, **when** the payload is valid, **then** the response is `201 { data: Entry[] }` in request order. Each entry has `id`, `userId`, `date` (`YYYY-MM-DD`), `exerciseName` ~~(as submitted)~~ *(changed in review)* (normalized: trimmed, lower-cased), `exercise` (`{ name, muscleGroups }` ~~or `null`~~ *(changed in review)*, always present), `sets[]` and `createdAt` (ISO-8601 UTC). Each set has `id`, `reps`, `weight` and `unit` as submitted, plus `weightKg` and `volumeKg` (`reps × weightKg`), both rounded to 2 dp. Sets are in request order (FR1, FR2, FR6).
2. An entry's `date` overrides the request-level `date` when present (FR3). The request-level `date` may be omitted only when every entry has its own `date`.
3. **Given** invalid input, **when** the request is validated, **then** each of these returns `400 VALIDATION_ERROR` with one detail per offending field path: a non-UUID `userId`; a missing resolved date (request `date` omitted and some entry has no `date`); an explicit `null` date; an invalid calendar date (e.g. `2026-02-30`) or a timestamp without an offset; an invalid IANA `timezone`; a missing, empty or blank `exerciseName`; a missing or negative `weight`, or one with more than 3 decimals; `reps` that is missing, 0, negative or not an integer; a missing `unit`; an empty `sets` array; an empty `entries` array; an unknown property (FR35).
4. An unregistered unit returns `400 UNSUPPORTED_UNIT` with the field path (e.g. `entries[1].sets[0].unit`) and the supported units in the issue. If the request has other errors too, the top-level code is `VALIDATION_ERROR` (FR34).
5. More than `MAX_ENTRIES_PER_REQUEST` (50) entries, or more than `MAX_SETS_PER_ENTRY` (20) sets in an entry, returns `413 PAYLOAD_TOO_LARGE` (FR37). Both limits are fixed constants (the PRD fixes the values and does not require them to be configurable).
6. Nothing is persisted for any rejected request.

*Dates and timezones*

7. **Given** a `YYYY-MM-DD` date, **when** the entry is stored, **then** `workoutDate` is stored exactly as submitted and `performedAt` is `null` (FR41, FR42). `timezone` is stored when given (nullable).
8. **Given** an ISO-8601 timestamp with an offset (`Z` or `±HH:MM`), **when** the entry is stored, **then** `performedAt` is the UTC instant (FR43), and `workoutDate` is the local date in `timezone` if one is given, otherwise the local date in the timestamp's own offset.
9. Unit tests cover midnight boundaries: `2026-11-25T01:00:00+07:00` → `workoutDate 2026-11-25`, but with `timezone: "America/Los_Angeles"` → `2026-11-24`; `performedAt` is `2026-11-24T18:00:00.000Z` in both cases. The rule uses native `Intl` only (no date library), and `workoutDate` stays a `YYYY-MM-DD` string throughout.

*Storage*

10. **Given** `WorkoutEntryEntity` (`id` uuidv7, `userId` uuid, `exerciseName`, ~~`exerciseKey`,~~ *(changed in review)* `exerciseName` is an FK to `exercise.normalizedName`, `workoutDate date`, `performedAt timestamptz` nullable, `timezone` nullable, `createdAt timestamptz`) and `WorkoutSetEntity` (`id` uuidv7, `entryId` FK, `reps`, `weight numeric(10,3)`, `unit varchar`, `weightKg numeric(12,6)`) using the shared `NumericColumnTransformer`, **when** the migration is generated into `src/workout/migrations/` with a kebab-case name, **then** it creates `IDX_workout_entry_userId_workoutDate_id`, ~~`IDX_workout_entry_userId_exerciseKey_workoutDate`~~ *(changed in review)* `IDX_workout_entry_userId_exerciseName_workoutDate`, `FK_workout_entry_exerciseName` and `IDX_workout_set_entryId`, has explicit PK/FK names, and has the CLAUDE.md post-generation edits.
11. **Given** a set logged as `100 lb`, **when** it is stored, **then** `weight = 100` and `unit = 'lb'` are kept verbatim and `weightKg = 45.359237` (FR4, NFR11, NFR12). ~~`exerciseKey = normalizeExerciseName(exerciseName)`.~~ *(changed in review)* The stored `exerciseName = normalizeExerciseName(submitted exerciseName)`.

*Metadata, atomicity and concurrency*

12. **Given** an exercise name that matches catalog metadata ~~case- and whitespace-insensitively (e.g. `" bench  press"`)~~ *(changed in review)* after trimming and lower-casing (e.g. `" Bench PRESS "`), **when** it is logged, **then** the response `exercise` has the catalog `name` and sorted muscle-group codes (FR8). ~~An unknown name is stored and returned with `exercise: null` (FR7).~~ *(changed in review)* A name not in the catalog (e.g. `"Mystery Lift"`, or `"bench  press"` with a double space) returns `400 VALIDATION_ERROR` at `entries[i].exerciseName`, and nothing is stored (FR7).
13. **Given** `WorkoutService.logWorkout`, which opens one `dataSource.transaction`, uses only `manager.withRepository`-bound repositories inside it, and has no HTTP types, SQL or `QueryBuilder` (NFR21), **when** any insert in the request fails, **then** no entry or set from that request is persisted (FR5, NFR9). An e2e test forces the failure.
14. **Given** at least 10 parallel requests for the same user and exercise, **when** they all complete, **then** every submitted set is stored exactly once, with no lost or duplicated rows (FR9, NFR10). `workout-concurrency.e2e-spec.ts` verifies this.
15. **Given** the Swagger document at `/api/docs`, **then** the endpoint documents the request and response schemas, the unit enum taken from the registry, and the `400`/`413` error envelope.
16. `npm run build`, `npm run lint`, `npm run typecheck` and `npm test` pass (NFR22, FR52).

## Tasks / Subtasks

- [x] **T1. Request limits** (AC 5)
  - [x] `MAX_ENTRIES_PER_REQUEST = 50` and `MAX_SETS_PER_ENTRY = 20` in `src/workout/constants/workout.constant.ts`, applied with `@ArrayMaxSize(...)` in the request DTOs. See *Request limits*.
  - [x] `src/shared/tests/e2e-env.setup.ts`: `BODY_LIMIT` raised to `8kb` so the 51-entry `413` payload fits.
- [x] **T2. Shared pieces** (AC 3, 10)
  - [x] `src/shared/transformers/numeric-column.transformer.ts`: `NumericColumnTransformer`.
  - [x] `src/shared/http/dto/user-param.dto.ts`: `UserParamDto` (`@IsUUID('all') userId`).
- [x] **T3. Entities and migration** (AC 10, 11)
  - [x] `src/workout/entities/workout-entry.entity.ts`, `src/workout/entities/workout-set.entity.ts`.
  - [x] Generate `npm run migration:generate -- src/workout/migrations/create-workout-tables`, then apply the CLAUDE.md edits. See *Migration*.
- [x] **T4. Repositories** (AC 13): `WorkoutEntryRepository.insertMany`, `WorkoutSetRepository.insertMany`, both registered with `provideRepository`.
- [x] **T5. Service** (AC 2, 7–9, 11–13): `WorkoutService.logWorkout` and its private date rule; types `LogWorkoutParamsType`, `WorkoutEntryWithExerciseType`.
- [x] **T6. HTTP layer** (AC 1–5, 15)
  - [x] Request DTOs: `create-workout.dto.ts`, `create-workout-entry.dto.ts`, `create-workout-set.dto.ts`.
  - [x] Response DTOs: `create-workout-response.dto.ts`, `workout-entry-response.dto.ts`, `workout-set-response.dto.ts`, `workout-exercise-response.dto.ts`.
  - [x] `src/workout/constants/workout.constant.ts` (`WORKOUT_DATE_PATTERN`, `CALENDAR_DATE_PATTERN`).
  - [x] `WorkoutEntryResponseMapper` (`http/mappers`), `WorkoutController` (`POST`).
  - [x] `WorkoutModule` (imports `UnitModule`, `ExerciseModule`), added to `AppModule.imports`.
- [x] **T7. Tests** (AC 3–6, 9, 12–14): `workout.service.spec.ts`, `create-workout.e2e-spec.ts`, `workout-concurrency.e2e-spec.ts`. See *Testing*.
- [x] **T8. Verify** (AC 10, 15, 16)
  - [x] `npm run build && npm run lint && npm run typecheck && npm test` green.
  - [x] Migration drift check: after `npm run migration:run`, `npm run migration:generate -- src/workout/migrations/check` reports **no changes** (no file created).
  - [x] `grep -rnE "'(kg|lb)'" src --include=*.ts | grep -v /tests/` prints nothing.
  - [x] `npm run start:dev`, open `/api/docs`: the `POST` shows the request/response schemas, `unit` enum `kg, lb`, and `400`/`413` envelopes. One manual `curl` POST returns `201`.

## Dev Notes

### Scope boundaries (read first)

- **Only `POST`.** No `GET` history, ~~no `HistoryCursorService`, no `CURSOR_SECRET`,~~ *(no longer exist: 3.1 uses page numbers)* no `findByEntryIds`, no `displayWeight`/`displayUnit` (all Story 3.1). No PR code (4.1).
- **`WorkoutModule` exports nothing yet.** The architecture's `exports: [WorkoutSetRepository]` arrives with 4.1, which is its only consumer (CLAUDE.md: nothing speculative). *(Changed in the 4-1 review: personal records live in `WorkoutModule`, so it still exports nothing.)*
- **The mapper does not inject `UnitConversionService` yet.** POST returns sets in their original unit only. 3.1 adds display conversion.
- **No service logging.** The request log line already records the call. The architecture reserves `info` for the request log.
- **Tests stay tight** (the author pruned tests in 1-1 and 2-1). Write only the specs in *Testing*.
- **Do not commit or push.** The author reviews and commits.

### Files

| File | Action |
|---|---|
| `src/workout/workout.module.ts` | NEW |
| `src/workout/http/controllers/workout.controller.ts` | NEW |
| `src/workout/http/dto/create-workout.dto.ts` | NEW |
| `src/workout/http/dto/create-workout-entry.dto.ts` | NEW |
| `src/workout/http/dto/create-workout-set.dto.ts` | NEW |
| `src/workout/http/dto/create-workout-response.dto.ts` | NEW (`{ data: WorkoutEntryResponseDto[] }`) |
| `src/workout/http/dto/workout-entry-response.dto.ts` | NEW |
| `src/workout/http/dto/workout-set-response.dto.ts` | NEW |
| `src/workout/http/dto/workout-exercise-response.dto.ts` | NEW (`{ name, muscleGroups }`) |
| `src/workout/http/mappers/workout-entry-response.mapper.ts` | NEW |
| `src/workout/constants/workout.constant.ts` | NEW |
| `src/workout/entities/workout-entry.entity.ts` | NEW |
| `src/workout/entities/workout-set.entity.ts` | NEW |
| `src/workout/migrations/<ts>-create-workout-tables.ts` | NEW (generated) |
| `src/workout/repositories/workout-entry.repository.ts` | NEW |
| `src/workout/repositories/workout-set.repository.ts` | NEW |
| `src/workout/services/workout.service.ts` | NEW |
| `src/workout/types/log-workout-params.type.ts` | NEW |
| `src/workout/types/workout-entry-with-exercise.type.ts` | NEW |
| `src/workout/tests/workout.service.spec.ts` | NEW |
| `src/workout/tests/create-workout.e2e-spec.ts` | NEW |
| `src/workout/tests/workout-concurrency.e2e-spec.ts` | NEW |
| `src/shared/transformers/numeric-column.transformer.ts` | NEW |
| `src/shared/http/dto/user-param.dto.ts` | NEW |
| `src/shared/tests/e2e-env.setup.ts` | UPDATE: `BODY_LIMIT` `8kb` |
| `src/app.module.ts` | UPDATE: add `WorkoutModule` |

### Current state of files being updated

- **`src/app.module.ts`**: `imports: [ConfigModule.forRoot({ isGlobal: true, validate }), throttlerConfig, typeOrmConfig, HealthModule, ExerciseModule]` plus the `APP_GUARD` `ThrottlerGuard` and the `APP_FILTER` `AllExceptionsFilter`. Append `WorkoutModule` and change nothing else. `UnitModule` is reached through `WorkoutModule`, so `AppModule` doesn't import it.
- **`e2e-env.setup.ts`**: sets every variable explicitly ("so a developer's local .env cannot change e2e results"). Raise `BODY_LIMIT` from `1kb` to `8kb`: the `413` case sends 51 entries (~3.9 kB). Nothing else depends on `1kb` (the error-envelope e2e was removed in 1-1).
- **Must keep working**: `health.e2e-spec.ts`, `exercise.e2e-spec.ts`, the unit specs, `DatabaseTestHelper.truncateAll()` (it reads entity metadata, so it now also truncates `workout_entry`/`workout_set`), the Docker seed-then-start command, and `start:dev`.

### Codebase facts that drive the design

- Path alias `~*` → `src/*` (`~workout/...`, `~shared/...`, `~unit/...`, `~exercise/...`).
- Repositories: extend `Repository<Entity>`, **never override the constructor**, register with `provideRepository(RepositoryClass, EntityClass)` from `src/shared/helpers/repository.helper.ts`. `manager.withRepository(repo)` rebuilds them as `new repo.constructor(repo.target, manager)` (TypeORM 0.3.20), which is why the native constructor must stay.
- `validationExceptionFactory` (`src/shared/validations/validation-exception.factory.ts`):
  - flattens nested errors into paths like `entries[1].sets[0].unit`;
  - takes each detail's code from `error.contexts[firstConstraint].errorCode`, else `PAYLOAD_TOO_LARGE` when the first constraint is `arrayMaxSize` (`ARRAY_MAX_SIZE`), else `VALIDATION_ERROR`;
  - top-level: `PAYLOAD_TOO_LARGE` if **any** detail has it; `UNSUPPORTED_UNIT` only if **every** detail has it; otherwise `VALIDATION_ERROR`.
  - A detail joins all failed constraints of one property into `issue` (`'; '`), and its code comes from the **first** key of `error.constraints`.
- **Decorator order decides the detail code (verified with a probe).** class-validator reports the decorator written **closest to the property first**. So for `unit`, write `@IsSupportedUnit()` **above** `@IsString()`. A missing unit then reports `isString` first → `VALIDATION_ERROR`. In the reverse order, a missing unit is reported as `UNSUPPORTED_UNIT 'undefined'`. A plain `'stn'` passes `isString`, so it still yields `UNSUPPORTED_UNIT`.
- `@IsOptional()` skips **both** `null` and `undefined`, so it can't reject an explicit `null` date. Use `@ValidateIf((dto) => dto.date !== undefined)` instead (see *Request DTOs*).
- `DomainException` + `AllExceptionsFilter`: an unexpected `Error` becomes `500 INTERNAL_ERROR` with no internals in the body.
- `ErrorResponseDto` (`src/shared/http/dto/error-response.dto.ts`) is already registered in Swagger `extraModels`; reference it with `@ApiBadRequestResponse({ type: ErrorResponseDto })` and `@ApiPayloadTooLargeResponse({ type: ErrorResponseDto })`.
- `ExerciseService.resolveMetadata(keys: string[])` takes **already-normalized** keys and returns `Map<normalizedName, { name, muscleGroups }>` with codes sorted. Unknown keys are absent, so ~~map them to `exercise: null`~~ *(changed in review)* `logWorkout` rejects them with `400` (the parameter is now `normalizedNames`). It reads the DB on every call.
- `UnitConversionService.toKg(weight, unit)` throws a plain `Error` for an unknown unit. That can't happen after DTO validation. **No rounding** in services: `100 * 0.45359237` is `45.359237000000004`, and `numeric(12,6)` stores `45.359237`.
- e2e: `--runInBand`, one Testcontainers Postgres for all suites, `TestHelper` (`initialize()`, `getService()`, `post(url)`, `close()`), `DatabaseTestHelper.truncateAll()` in `beforeEach`. Exercise metadata is **not** seeded in e2e: suites insert their own catalog rows (see `exercise.e2e-spec.ts`).

### Request limits (fixed constants)

The PRD fixes the values (max 50 entries per request, max 20 sets per entry) and does not ask for them to be configurable, so they are constants in `src/workout/constants/workout.constant.ts`:

```typescript
// Bulk payload limits from the PRD; exceeding them returns 413 PAYLOAD_TOO_LARGE.
export const MAX_ENTRIES_PER_REQUEST = 50;
export const MAX_SETS_PER_ENTRY = 20;
```

- A plain `@ArrayMaxSize(n)` reports the `arrayMaxSize` constraint, which the existing factory already maps to `413` (no factory change).
- Swagger shows them as `minItems: 1, maxItems: <constant>` on the array properties.
- Postgres allows at most 65,535 bind parameters per statement. At 50 × 20 = 1,000 sets × 5 columns, the one-statement inserts are far below that. Don't add chunking.

### Request DTOs

```typescript
// src/workout/constants/workout.constant.ts
// A calendar date, or a timestamp with an explicit offset; @IsISO8601({ strict: true }) then rejects impossible dates.
export const WORKOUT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
export const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
```

Both regexes are needed (verified): `IsISO8601({ strict: true })` rejects `2026-02-30` but **accepts** `2026-11-25T01:00:00` (no offset) and `2026-W01`. V8's `new Date('2026-02-30T00:00:00Z')` silently rolls over to March 2, so never validate with `Date.parse`. The constant file is shared by both request DTOs and the service, so it earns its own file.

```typescript
// create-workout.dto.ts (shape; add @ApiProperty/@ApiPropertyOptional with examples)
export class CreateWorkoutDto {
    // Omitted only when every entry has its own date; an explicit null is always rejected.
    @ValidateIf(
        (dto: CreateWorkoutDto) =>
            dto.date !== undefined || !(Array.isArray(dto.entries) && dto.entries.every((entry) => entry.date !== undefined))
    )
    @IsDefined({ message: 'date is required unless every entry has its own date' })
    @Matches(WORKOUT_DATE_PATTERN, { message: 'date must be YYYY-MM-DD or an ISO-8601 timestamp with an offset' })
    @IsISO8601({ strict: true })
    date?: string;

    @IsOptional()
    @IsTimeZone()
    timezone?: string;

    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSize(MAX_ENTRIES_PER_REQUEST)
    @ValidateNested({ each: true })
    @Type(() => CreateWorkoutEntryDto)
    entries!: CreateWorkoutEntryDto[];
}

// create-workout-entry.dto.ts
export class CreateWorkoutEntryDto {
    @IsString()
    @Matches(/\S/, { message: 'exerciseName must not be blank' })
    exerciseName!: string;

    @ValidateIf((entry: CreateWorkoutEntryDto) => entry.date !== undefined)
    @Matches(WORKOUT_DATE_PATTERN, { message: 'date must be YYYY-MM-DD or an ISO-8601 timestamp with an offset' })
    @IsISO8601({ strict: true })
    date?: string;

    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSize(MAX_SETS_PER_ENTRY)
    @ValidateNested({ each: true })
    @Type(() => CreateWorkoutSetDto)
    sets!: CreateWorkoutSetDto[];
}

// create-workout-set.dto.ts
export class CreateWorkoutSetDto {
    @IsInt()
    @Min(1)
    @Max(1000)
    reps!: number;

    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0)
    @Max(10000)
    weight!: number;

    @IsSupportedUnit() // above @IsString(): a missing unit must report VALIDATION_ERROR, not UNSUPPORTED_UNIT
    @IsString()
    unit!: string;
}
```

- The date `ValidateIf` behavior was verified with a probe: `{ entries: [{}] }` → one detail on `date`; every entry dated with no request date → valid; `date: null` → rejected; an entry `date: null` → `entries[0].date`.
- `IsTimeZone` exists in class-validator 0.14.1 (it calls `Intl.DateTimeFormat` with `timeZone` and catches the `RangeError`). That's native `Intl`.
- `weight` `maxDecimalPlaces: 3` matches `numeric(10,3)`, so the stored value is exactly the submitted one (NFR12). `@Max` on `reps` and `weight` stops values that would overflow `integer` / `numeric(12,6)` and turn into a `500`. `weight ≤ 10000` keeps `weightKg` in range for any unit with a factor below 100. These two bounds are an assumption the author may change (see *Questions*).
- ~~Leave `exerciseName` verbatim. Don't add `@Transform(trim)`: AC 1 returns it as submitted, and `exerciseKey` does the normalization.~~ *(changed in review)* The service stores and returns `normalizeExerciseName(exerciseName)`; there is no `exerciseKey`.
- `UserParamDto` (`src/shared/http/dto/user-param.dto.ts`): `@ApiProperty({ format: 'uuid' }) @IsUUID('all') userId!: string;`. It lives in `shared` because 3.1 and 4.1 reuse it.
- Swagger: `@ApiProperty({ enum: [...SUPPORTED_UNIT_CODES] })` on `unit`. Spread it because the constant is `readonly`. This is the only place outside `src/unit` that imports the registry, and it reads it rather than hardcoding codes.

### Date rule (private in `WorkoutService`)

```typescript
// Inside WorkoutService (private, below its caller)
private resolveWorkoutDate(date: string, timezone: string | undefined): Pick<WorkoutEntryEntity, 'workoutDate' | 'performedAt'> {
    if (CALENDAR_DATE_PATTERN.test(date)) {
        return { workoutDate: date, performedAt: null };
    }
    const performedAt = new Date(date);
    // Without a timezone, the local day in the timestamp's own offset is its date part.
    const workoutDate = timezone ? this.formatDateInTimeZone(performedAt, timezone) : date.slice(0, 10);
    return { workoutDate, performedAt };
}

private formatDateInTimeZone(instant: Date, timezone: string): string {
    // en-CA formats as YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}
```

- Verified on Node 26: `2026-11-25T01:00:00+07:00` with `America/Los_Angeles` → `2026-11-24`, and `toISOString()` → `2026-11-24T18:00:00.000Z`.
- `date.slice(0, 10)` is correct for both `Z` and `±HH:MM`: an ISO timestamp's date part is already the calendar day in its own offset. The DTO regex guarantees the shape.
- Never `new Date(workoutDate)` (that shifts the day in non-UTC zones). `workoutDate` stays a string end to end.
- The rule stays **private** in the service (architecture: "private date rule in `workout.service.ts`"; CLAUDE.md: single-caller helpers stay private). `workout.service.spec.ts` tests it through `logWorkout`.

### Entities

*(changed in review)* The sketch below is the original plan. In the code, `exerciseKey` is gone: `exerciseName` holds the normalized name and has `@ManyToOne(() => ExerciseEntity)` with `@JoinColumn({ name: 'exerciseName', referencedColumnName: 'normalizedName', foreignKeyConstraintName: 'FK_workout_entry_exerciseName' })`, and the second index is `IDX_workout_entry_userId_exerciseName_workoutDate`.

```typescript
// src/workout/entities/workout-entry.entity.ts
@Entity('workout_entry')
@Index('IDX_workout_entry_userId_workoutDate_id', ['userId', 'workoutDate', 'id'])
@Index('IDX_workout_entry_userId_exerciseKey_workoutDate', ['userId', 'exerciseKey', 'workoutDate'])
export class WorkoutEntryEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_workout_entry_id' })
    id!: string;

    @Column({ type: 'uuid' })
    userId!: string;

    @Column({ type: 'varchar' })
    exerciseName!: string;

    @Column({ type: 'varchar' })
    exerciseKey!: string;

    @Column({ type: 'date' })
    workoutDate!: string; // 'YYYY-MM-DD', never Date

    @Column({ type: 'timestamptz', nullable: true })
    performedAt!: Date | null;

    @Column({ type: 'varchar', nullable: true })
    timezone!: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    @OneToMany(() => WorkoutSetEntity, (set) => set.entry)
    sets!: WorkoutSetEntity[];
}
```

```typescript
// src/workout/entities/workout-set.entity.ts
@Entity('workout_set')
export class WorkoutSetEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_workout_set_id' })
    id!: string;

    @Index('IDX_workout_set_entryId')
    @Column({ type: 'uuid' })
    entryId!: string;

    @Column({ type: 'integer' })
    reps!: number;

    @Column({ type: 'numeric', precision: 10, scale: 3, transformer: new NumericColumnTransformer() })
    weight!: number;

    @Column({ type: 'varchar' })
    unit!: string;

    @Column({ type: 'numeric', precision: 12, scale: 6, transformer: new NumericColumnTransformer() })
    weightKg!: number;

    @ManyToOne(() => WorkoutEntryEntity, (entry) => entry.sets, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'entryId', foreignKeyConstraintName: 'FK_workout_set_entryId' })
    entry!: WorkoutEntryEntity;
}
```

- **Index direction:** the architecture writes `(userId, workoutDate DESC, id DESC)`. TypeORM 0.3.20's `@Index` has no per-column sort order, and a hand-edited `DESC` would break the drift check. A B-tree is scanned backward for `ORDER BY workoutDate DESC, id DESC`, so the ascending index serves the history query just as well. Keep it ascending and record this as a variance.
- ~~**No FK and no relation** from `workout_entry` to `exercise` (joined on `exerciseKey = normalizedName`, so mapping changes apply retroactively and unknown names still log).~~ *(changed in review)* FK `workout_entry.exerciseName` → `exercise.normalizedName`, no `ON DELETE`/`ON UPDATE` action: unknown names are rejected, and a catalog exercise with workouts cannot be deleted or have its `normalizedName` changed.
- `unit` is `varchar`, never a PG enum (NFR19).
- `createdAt`: `now()` is the transaction start, so all entries of one request share it. That's expected.
- **Set order:** there is no position column. The POST response keeps request order from memory. PG 18 `uuidv7()` is monotonic within one session, so for 3.1, `ORDER BY id` inside an entry gives insertion order.

```typescript
// src/shared/transformers/numeric-column.transformer.ts
export class NumericColumnTransformer implements ValueTransformer {
    to(value: number | null): number | null {
        return value;
    }

    // pg returns numeric as a string to avoid precision loss
    from(value: string | null): number | null {
        return isNil(value) ? null : Number(value);
    }
}
```

This is the only place a numeric string becomes a `number`. No `parseFloat` anywhere else.

### Migration

1. Have the local DB up with the exercise migration applied: `docker compose up -d db` (use the `DB_PORT` from your `.env`, possibly `55432`), then boot once (`npm run start:dev`) or `npm run migration:run`.
2. `npm run migration:generate -- src/workout/migrations/create-workout-tables` creates `src/workout/migrations/<ts>-create-workout-tables.ts` with class `CreateWorkoutTables<ts>`.
3. CLAUDE.md post-generation edits:
   - remove the `name = 'CreateWorkoutTables<ts>'` property;
   - add `const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';` and replace every `"workout"."…"` with `${schema}."…"` in `up` **and** `down`, including the FK `REFERENCES` target and the `CREATE INDEX … ON` targets;
   - one clause or column per line (see the exercise migration for the house format).
4. Check it contains `PK_workout_entry_id`, `PK_workout_set_id`, `FK_workout_set_entryId` (`ON DELETE CASCADE`), `IDX_workout_entry_userId_workoutDate_id`, ~~`IDX_workout_entry_userId_exerciseKey_workoutDate`~~ *(changed in review)* `IDX_workout_entry_userId_exerciseName_workoutDate`, `FK_workout_entry_exerciseName`, `IDX_workout_set_entryId`, `DEFAULT uuidv7()`, `numeric(10,3)`, `numeric(12,6)`, `timestamptz`. Nothing may be auto-named (`PK_3f4…`, `IDX_<hash>`). If something is, fix the decorator and regenerate. Don't rename by hand.
5. `npm run migration:run`, then the drift check (T8) must report no changes.
6. If you regenerate after the migration has already run locally, `typeorm migration:revert` first, delete the file, and rebuild `dist/` (`nest build` leaves stale migration files in `dist/`, which the glob would load).

### Repositories

```typescript
// src/workout/repositories/workout-entry.repository.ts
export class WorkoutEntryRepository extends Repository<WorkoutEntryEntity> {
    async insertMany(entries: WorkoutEntryEntity[]): Promise<WorkoutEntryEntity[]> {
        await this.insert(entries);
        return entries;
    }
}
// WorkoutSetRepository: same shape for WorkoutSetEntity.
```

- `Repository.insert` runs one multi-row `INSERT … RETURNING` and **merges the generated columns (`id`, `createdAt`) back into the passed objects** (verified in `ReturningResultsEntityUpdator.js`, `manager.merge(metadata.target, entity, …)`). So the returned array keeps request order and has ids. Build the objects with `this.workoutEntryRepository.create({...})` in the service, or pass plain objects typed as the entity. Either works with `insert`.
- Don't use `save()`: it adds per-entity work and reloads, and NFR3 (50 × 20 in < 500 ms) wants exactly two statements.
- No `QueryBuilder` needed here. Repositories don't call each other or open transactions.

### Service

*(changed in review)* The sketch below is the original plan. In the code, `logWorkout` first normalizes the names and calls `resolveMetadata` (unknown → `DomainException(VALIDATION_ERROR)`), then runs the transaction; `buildEntry` stores `exerciseName: normalizeExerciseName(entry.exerciseName)`, and the response uses the map from before the transaction.

```typescript
// src/workout/services/workout.service.ts (behavior and layering sketch; Prettier formats it)
@Injectable()
export class WorkoutService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly workoutEntryRepository: WorkoutEntryRepository,
        private readonly workoutSetRepository: WorkoutSetRepository,
        private readonly exerciseService: ExerciseService,
        private readonly unitConversionService: UnitConversionService
    ) {}

    async logWorkout(params: LogWorkoutParamsType): Promise<WorkoutEntryWithExerciseType[]> {
        const entries = await this.dataSource.transaction(async (manager) => {
            const entryRepository = manager.withRepository(this.workoutEntryRepository);
            const setRepository = manager.withRepository(this.workoutSetRepository);

            const savedEntries = await entryRepository.insertMany(params.entries.map((entry) => this.buildEntry(params, entry)));
            const savedSets = await setRepository.insertMany(
                savedEntries.flatMap((savedEntry, index) =>
                    params.entries[index].sets.map((set) => this.buildSet(savedEntry.id, set))
                )
            );
            const setsByEntryId = groupBy(savedSets, (set) => set.entryId);
            return savedEntries.map((savedEntry) => ({ ...savedEntry, sets: setsByEntryId[savedEntry.id] }));
        });

        const exerciseByKey = await this.exerciseService.resolveMetadata(entries.map((entry) => entry.exerciseKey));
        return entries.map((entry) => ({ entry, exercise: exerciseByKey.get(entry.exerciseKey) ?? null }));
    }

    private buildEntry(params, entry) { /* userId, exerciseName verbatim, exerciseKey = normalizeExerciseName(...),
                                           ...resolveWorkoutDate(entry.date ?? params.date, params.timezone),
                                           timezone: params.timezone ?? null */ }
    private buildSet(entryId, set) { /* reps, weight, unit verbatim, weightKg = unitConversionService.toKg(weight, unit) */ }
    private resolveWorkoutDate(...) { /* see Date rule */ }
    private formatDateInTimeZone(...) { /* see Date rule */ }
}
```

- **Transaction rule:** inside the callback, use **only** the `withRepository`-bound instances. Calling `this.workoutEntryRepository` there would write outside the transaction.
- ~~`resolveMetadata` runs **after** the transaction: it's a read of catalog data and doesn't need to hold the transaction open. If it throws, the workout is already committed and the client gets a `500`. That's acceptable (a catalog read failing means the DB is down) and keeps the write path short.~~ *(changed in review)* `resolveMetadata` runs **before** the transaction: unknown names throw `DomainException(VALIDATION_ERROR)` with one detail per `entries[i].exerciseName`, so they are a `400`, not an FK violation (`500`). The same map builds the response. If a catalog row is deleted between the check and the insert, the FK rejects it as a `500` (accepted).
- `entry.date ?? params.date`: the DTO guarantees one of them is set. TypeScript still sees `string | undefined`, so type the parameter as `string` and use `as string`, or throw a plain `Error` (a programming error → `500`). Pick one, don't add a `DomainException`: the service assumes valid input. *(changed in review: the service does throw a `DomainException` for unknown exercises, which only the catalog can check.)*
- `groupBy` uses an arrow iteratee (CLAUDE.md). Method order is caller-first: `logWorkout`, `buildEntry`, `buildSet`, `resolveWorkoutDate`, `formatDateInTimeZone`.
- The service has no `process.env`, no SQL, no `manager.query`/`manager.find`, and no DTO or HTTP imports (NFR21). It takes `LogWorkoutParamsType`, a plain type that the DTO happens to match structurally.

### Types

```typescript
// src/workout/types/log-workout-params.type.ts
export type LogWorkoutParamsType = {
    userId: string;
    date?: string;
    timezone?: string;
    entries: {
        exerciseName: string;
        date?: string;
        sets: { reps: number; weight: number; unit: string }[];
    }[];
};

// src/workout/types/workout-entry-with-exercise.type.ts
export type WorkoutEntryWithExerciseType = {
    entry: WorkoutEntryEntity; // with `sets`
    exercise: ExerciseMetadataType | null;
};
```

The nested entry and set shapes stay inline: each is used only inside this type, and splitting them would add two files for no reuse. 3.1 reuses `WorkoutEntryWithExerciseType` for history rows.

### Response mapper and controller

```typescript
// src/workout/http/mappers/workout-entry-response.mapper.ts
@Injectable()
export class WorkoutEntryResponseMapper {
    toResponse({ entry, exercise }: WorkoutEntryWithExerciseType): WorkoutEntryResponseDto {
        return {
            id: entry.id,
            userId: entry.userId,
            date: entry.workoutDate,
            exerciseName: entry.exerciseName,
            exercise,
            sets: entry.sets.map((set) => ({
                id: set.id,
                reps: set.reps,
                weight: set.weight,
                unit: set.unit,
                weightKg: round(set.weightKg, 2),
                volumeKg: round(set.reps * set.weightKg, 2)
            })),
            createdAt: entry.createdAt.toISOString()
        };
    }
}
```

- **Rounding happens only here** (lodash `round`). `volumeKg` is computed from the unrounded `weightKg`, then rounded. It isn't stored.
- `weight` is returned as submitted (≤ 3 dp, enforced by the DTO) and isn't rounded: AC 1 says "as submitted".
- `exercise` is always present (`null` when unknown). `performedAt` and `timezone` are **not** in the response (AC 1 lists the fields; 3.1 returns the same shape).

```typescript
// src/workout/http/controllers/workout.controller.ts
@ApiTags('workouts')
@Controller('users/:userId/workouts')
export class WorkoutController {
    constructor(
        private readonly workoutService: WorkoutService,
        private readonly workoutEntryResponseMapper: WorkoutEntryResponseMapper
    ) {}

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiCreatedResponse({ type: CreateWorkoutResponseDto })
    @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'VALIDATION_ERROR or UNSUPPORTED_UNIT' })
    @ApiPayloadTooLargeResponse({ type: ErrorResponseDto, description: 'PAYLOAD_TOO_LARGE' })
    async create(@Param() { userId }: UserParamDto, @Body() dto: CreateWorkoutDto): Promise<CreateWorkoutResponseDto> {
        const entries = await this.workoutService.logWorkout({ userId, ...dto });
        return { data: entries.map((entry) => this.workoutEntryResponseMapper.toResponse(entry)) };
    }
}
```

- The global prefix `api/v1` makes the route `/api/v1/users/:userId/workouts`. The request logger already picks up `userId` from `/users/:userId`.
- `WorkoutModule`:
  ```typescript
  @Module({
      imports: [UnitModule, ExerciseModule],
      controllers: [WorkoutController],
      providers: [
          provideRepository(WorkoutEntryRepository, WorkoutEntryEntity),
          provideRepository(WorkoutSetRepository, WorkoutSetEntity),
          WorkoutService,
          WorkoutEntryResponseMapper
      ]
  })
  export class WorkoutModule {}
  ```
- Response DTO classes carry `@ApiProperty` (`format: 'date'` on `date`, `format: 'date-time'` on `createdAt`, `nullable: true, type: WorkoutExerciseResponseDto` on `exercise`, `enum: [...SUPPORTED_UNIT_CODES]` on the set `unit`). They're plain classes with `!` fields, like `ErrorResponseDto`.

### Concurrency

Insert-only writes, one transaction per request, no locks, no unique constraint across entries. Parallel requests for the same user and exercise therefore never conflict, and each set gets its own uuidv7 id. A client retry creates duplicate entries, which is accepted in v1 (PRD Journey 1; idempotency is deferred). The e2e test proves this rather than adding any mechanism.

### Testing

**Unit (`npm run test:unit`, no DB): `src/workout/tests/workout.service.spec.ts`**

Build `WorkoutService` with lightweight fakes. Don't use a Nest testing module:
- `dataSource = { transaction: (work) => work(manager) }`, `manager = { withRepository: (repository) => repository }`;
- the entry and set repositories are `{ insertMany: jest.fn(async (rows) => rows.map((row, index) => ({ ...row, id: \`id-${index}\`, createdAt: new Date(0) }))) }`. Give the set rows real `entryId`s from the entry fake;
- `exerciseService = { resolveMetadata: jest.fn(async () => new Map()) }`; a real `new UnitConversionService()`.

Cases (assert on the rows passed to `insertMany`):
- `2026-11-25T01:00:00+07:00`, no timezone → `workoutDate '2026-11-25'`, `performedAt.toISOString() === '2026-11-24T18:00:00.000Z'`.
- The same with `timezone: 'America/Los_Angeles'` → `workoutDate '2026-11-24'`, the same `performedAt`, `timezone` stored.
- `2026-11-24T23:30:00Z` with `Asia/Ho_Chi_Minh` → `2026-11-25` (crosses midnight forward).
- `2026-11-24` date-only → `workoutDate '2026-11-24'`, `performedAt null`.
- The entry `date` overrides the request `date`.
- `100 lb` → `weight 100`, `unit 'lb'`, `weightKg` ≈ `45.359237` (`toBeCloseTo(…, 6)`). ~~`exerciseName ' Bench  PRESS'` → `exerciseKey 'bench press'`, `exerciseName` unchanged.~~ *(changed in review)* `exerciseName ' Bench PRESS '` → stored `'bench press'`. A new case: unknown names (`'Mystery Lift'`, `'bench  press'`) → `DomainException` with their field paths, and nothing is inserted.

**e2e (`npm run test:e2e`, real Postgres)**

`src/workout/tests/create-workout.e2e-spec.ts`. Follow `exercise.e2e-spec.ts`: `TestHelper.initialize()` in `beforeAll`, `truncateAll()` in `beforeEach`, `close()` in `afterAll`. Insert a catalog fixture (`muscle_group` `chest`, `triceps`; `exercise` `Bench Press` / `bench press` mapped to both) through `dataSource.getRepository(...)` in the tests that need it. Raw `dataSource.query` counts are fine in tests.
- **Happy path:** two entries ~~(`' bench  press'` in kg with 2 sets; `'Mystery Lift'` in lb with its own `date`)~~ *(changed in review)* (`' Bench PRESS '` in kg with 2 sets; `'Squat'` in lb with its own `date`; the catalog fixture is inserted in `beforeEach`) → `201`. Check request order, set order, `exercise: { name: 'Bench Press', muscleGroups: ['chest', 'triceps'] }`, ~~`exercise: null`~~ `exercise: { name: 'Squat', muscleGroups: ['quads'] }`, normalized `exerciseName`s, `weightKg`/`volumeKg` 2-dp values (`100 lb` → `45.36`, `volumeKg` for 5 reps → `226.8`), the entry date override, `createdAt` ending in `Z`. Then check the DB: `weight = 100`, `unit = 'lb'`, `"weightKg" = 45.359237` (read via `query`, compare as a number).
- **Timestamp:** `date: '2026-11-25T01:00:00+07:00', timezone: 'America/Los_Angeles'` → response `date '2026-11-24'`, DB `performedAt` = `2026-11-24T18:00:00.000Z`.
- **Validation (one request, several bad fields):** assert `400 VALIDATION_ERROR` and the exact detail `field`s, e.g. `entries[0].sets[0].reps` (0), `entries[0].sets[1].weight` (−1), `entries[1].exerciseName` (`'  '`), `entries[1].sets` (`[]`). Separate small cases: `entries: []`; a missing resolved date (`date`); `date: null`; `2026-02-30`; `2026-11-25T01:00:00` (no offset); `timezone: 'Mars/Base'`; non-UUID `userId`; a missing `unit` → `VALIDATION_ERROR` (the decorator-order guard); an unknown property → `VALIDATION_ERROR`.
- **Unsupported unit:** only `entries[1].sets[0].unit = 'stn'` → `400 UNSUPPORTED_UNIT`, detail field `entries[1].sets[0].unit`, issue contains `Supported: kg, lb`. `'stn'` plus `reps: 0` → top-level `VALIDATION_ERROR`.
- **413:** `MAX_ENTRIES_PER_REQUEST + 1` entries → `413 PAYLOAD_TOO_LARGE`; one entry with `MAX_SETS_PER_ENTRY + 1` sets → `413`.
- **Nothing persisted on rejection:** after the 400/413 cases, `workout_entry` and `workout_set` counts are 0.
- **Atomicity (AC 13):** `jest.spyOn(WorkoutSetRepository.prototype, 'insertMany').mockRejectedValueOnce(new Error('forced'))`, then POST a valid body → `500 INTERNAL_ERROR`, and `workout_entry` count is **0** (the entries were inserted, then rolled back). A prototype spy also applies to the `withRepository`-rebuilt instance. Restore the spy after the test.

`src/workout/tests/workout-concurrency.e2e-spec.ts` (AC 14): `Promise.all` of 10 POSTs for the same `userId`, each one `Bench Press` entry with 3 distinct sets (e.g. `reps = requestIndex + 1`, `weight = setIndex * 10`). All return `201`. The DB has 10 entries and 30 sets, the set ids are distinct, and the multiset of `(reps, weight)` pairs equals what was sent. The e2e throttle limit (10000) and `1kb` body limit both allow this.

Not tested automatically: the Swagger document (checked manually in T8), and 50 × 20 latency (Story 5.1 benchmark).

### Coding rules that bite here (CLAUDE.md, binding)

- One type per file with the `…Type` suffix. Classes get role suffixes (`…Entity`, `…Repository`, `…Service`, `…Controller`, `…Dto`, `…ResponseDto`, `…Mapper`, `…Module`, `…Transformer`).
- lodash with arrow iteratees (`groupBy(sets, (set) => set.entryId)`), `isNil` in the transformer, `round` in the mapper, `once` in the env validator.
- `.map`/`.flatMap` to build rows. No `for..of` is needed anywhere in this story.
- Caller-first method order. Booleans are predicates (`isCatalogPopulated` style).
- No `'kg'`/`'lb'` literals outside the registry and tests. No `process.env` outside `src/shared/config`, `src/shared/validations`, `src/shared/database` and migration `schema` constants.
- Prettier: 4 spaces, 120 cols, single quotes, no trailing commas.

### Previous story intelligence (2.1)

- `provideRepository` exists precisely for this story: the architecture's `constructor(dataSource)` repository shape crashes under `withRepository`.
- Seeding lives only in `src/scripts/`, and e2e suites insert their own catalog rows. Don't import `seedExercises` in workout tests: keep the fixture minimal and inline.
- TypeORM 0.3.20 ignores an explicit `@Unique` name when it adds a single-column unique to an existing table. This story creates new tables only (no `@Unique`), so it shouldn't apply, but still check the generated SQL for `UQ_`/`IDX_` hashes.
- Migration rename pitfalls: TypeORM records migrations by class name, and `nest build` leaves stale files in `dist/`. Generate once with the final kebab-case name.
- Review style from 1-1 and 2-1 (`AI_WORKFLOW.md`): the author prunes extra tests and files, enforces role suffixes, plural folders and file names that match their contents, and asks for docs to match the reviewed code.

### Git intelligence

- `61bcef1 feat(2-1)` / `734d451 fix(2-1)`: created `src/unit`, `src/exercise`, `src/scripts`, `provideRepository`; the exercise migration is the formatting reference.
- `c715743 docs(bmad)`: architecture/epics/prd synced with the 2-1 review (DB-owned catalog, `muscle_group` table, `provideRepository`).
- Commits are made by the author (`feat(2-2): …`).

### Latest technical notes (pinned stack, no upgrades)

- class-validator 0.14.1: `IsTimeZone`, `IsISO8601({ strict: true })` (validator.js; strict rejects impossible dates), `ValidateBy`, `ARRAY_MAX_SIZE`, `ValidateIf`. TypeORM 0.3.20: `primaryKeyConstraintName`, `foreignKeyConstraintName`, named `@Index`, `insert` merging RETURNING values into the passed objects. PostgreSQL 18: native `uuidv7()`, monotonic within a session. Node 26: full ICU, so `Intl` knows every IANA zone.
- No web research changes anything: all versions are pinned by the architecture.

### Project Structure Notes

- Paths match the architecture tree (`src/workout/**`, `src/shared/http/dto/user-param.dto.ts`, `src/shared/transformers/numeric-column.transformer.ts`).
- **Variance:** the request limits are fixed constants, not env variables (see *Request limits*); the architecture and epics docs were updated to match.
- **Variance:** `IDX_workout_entry_userId_workoutDate_id` is ascending (TypeORM can't express `DESC`). A backward index scan serves the `DESC` order.
- **Variance:** extra files not in the tree: `create-workout-response.dto.ts`, `workout-exercise-response.dto.ts` (Swagger needs classes), `workout-entry-with-exercise.type.ts`, `workout.constant.ts`. No `workout-test.helper.ts` (fixtures stay inline until 3.1 needs shared builders).
- **Variance:** `WorkoutModule` has no `exports` until 4.1.
- Update the architecture doc's tree and index line after review, if the author agrees.

### Questions for the author (decided defaults, change if wanted)

1. **Request `date` optional when every entry has its own `date`?** This story says yes, and an explicit `null` is always rejected. The alternative is to always require the request-level `date`.
2. **Upper bounds:** `reps ≤ 1000`, `weight ≤ 10000`, `weight` ≤ 3 decimals. Without bounds, oversize values reach Postgres and come back as `500`.
3. **Lazy env-read validator** for the limits vs. a check in the controller with `ConfigService` (cleaner config access, but validation would leave the DTO layer and the `ArrayMaxSize` → `413` path).

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 2.2]: acceptance criteria
- [Source: _bmad-output/planning-artifacts/epics.md#Additional Requirements]: data model, dates, concurrency, response shapes, layering
- [Source: _bmad-output/planning-artifacts/architecture.md#Data Architecture]: weight/date columns, indexes, concurrency, metadata linkage
- [Source: _bmad-output/planning-artifacts/architecture.md#Implementation Patterns & Consistency Rules]: repository shape, transactions, mapping, anti-patterns
- [Source: _bmad-output/planning-artifacts/architecture.md#Complete Project Directory Structure]: `workout/` tree
- [Source: _bmad-output/planning-artifacts/prd.md#Endpoint Specifications, #Data Schemas, #Error Codes, Journey 1, Journey 4]
- [Source: _bmad-output/implementation-artifacts/2-1-unit-registry-and-configurable-exercise-metadata.md]: `provideRepository`, `IsSupportedUnit` context code, e2e fixture pattern, migration pitfalls
- [Source: src/shared/validations/validation-exception.factory.ts]: detail/top-level code rules
- [Source: node_modules/typeorm/query-builder/ReturningResultsEntityUpdator.js]: generated values merged into inserted objects
- [Source: node_modules/class-validator/cjs/decorator/string/IsTimeZone.js]: `Intl`-based check
- [Source: AI_WORKFLOW.md]: review expectations
- [Source: CLAUDE.md]: coding style, types, repositories, migrations

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- Unit spec fakes needed `create`: the service builds rows with `repository.create(...)` (pure construction, no DB call), so the fakes return the row unchanged.
- Mutation check of AC 13: writing entries through the unbound `this.workoutEntryRepository` makes the e2e rollback test fail (entries count 1), so the test really guards the transaction. Reverted.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- Implemented `POST /api/v1/users/:userId/workouts` exactly as specified in Dev Notes: request limits as `@ArrayMaxSize` over fixed constants (reuses the factory's `arrayMaxSize` → 413 mapping, no factory change), `NumericColumnTransformer`, `UserParamDto`, both entities, generated migration, `insertMany` repositories, `WorkoutService.logWorkout` (one transaction, `withRepository`-bound repos only, private `Intl` date rule, metadata resolved ~~after commit~~ before the transaction to reject unknown exercises), DTOs, mapper (rounding only there), controller and `WorkoutModule` (no exports).
- Migrations split per table at the author's request, then regenerated for the exercise FK: `1796162486962-create-workout-entry-table.ts` (table, its two indexes, `FK_workout_entry_exerciseName`), then `1796162493012-create-workout-set-table.ts` (table, `IDX_workout_set_entryId`, `FK_workout_set_entryId`). Both generated, not hand-written: the entry migration was generated with `WorkoutSetEntity` and the `sets` relation temporarily hidden, then the set migration after restoring them. Every PK/FK/IDX name is explicit (no hashes). Post-generation edits applied (no `name`, `schema` constant, one clause per line). Drift check after `migration:run`: "No changes in database schema were found".
- `entry.date ?? params.date` is cast `as string` (DTO guarantees one is set). The only `DomainException` in the service is the unknown-exercise check.
- Exercise FK (author decision in review, rejecting the earlier no-FK recommendation): `normalizeExerciseName` is trim + lower-case only; `workout_entry.exerciseKey` removed; `exerciseName` stores the normalized name with `FK_workout_entry_exerciseName` → `exercise.normalizedName`; `logWorkout` checks the catalog before the transaction (unknown → `400 VALIDATION_ERROR` at `entries[i].exerciseName`); response `exercise` is never `null`. Both workout migrations regenerated (unpushed), drift check clean. Tests: catalog fixture in `beforeEach`, new unit and e2e cases for unknown names (`Mystery Lift`, `bench  press`).
- Rows are built with `this.workout…Repository.create(...)` outside the bound repos: `create` only instantiates the entity and does not write, so all writes still go through the transaction-bound instances.
- Tests: `workout.service.spec.ts` (6 cases: midnight boundaries with and without timezone, forward crossing, calendar date, entry override, lb conversion and key normalization); `create-workout.e2e-spec.ts` (happy path + DB check, timestamp/timezone, multi-field 400, 9 single-field 400 cases including the missing-unit decorator-order guard, UNSUPPORTED_UNIT alone and mixed, two 413 cases, zero rows after every rejection, forced set-insert failure rollback); `workout-concurrency.e2e-spec.ts` (10 parallel requests → 10 entries, 30 distinct sets, identical (reps, weight) multiset).
- Verification: `npm run build`, `lint`, `typecheck` clean; `npm test` 31 unit + 22 e2e passing; `'kg'|'lb'` literal grep outside tests prints nothing; Swagger shows request/response schemas, unit enum `kg, lb` from the registry, and 400/413 `ErrorResponseDto`; manual curl (`nest start` on PORT=3001, since the Docker API holds 3000) returned 201 with `date 2026-11-24`, `weightKg 45.36`, `volumeKg 226.8`.
- Bind-parameter note: one INSERT per table per request. At 50 × 20 = 1,000 sets × 5 columns this is far below Postgres's 65,535 limit; limits above ~13k sets per request would need chunking.
- Variances: ascending `IDX_workout_entry_userId_workoutDate_id`; fixed-constant request limits (no env variables); extra response DTO/type/constant files; `WorkoutModule` exports nothing until 4.1.
- Defaults taken for the author's open questions: request `date` optional when every entry has its own; `reps ≤ 1000`, `weight ≤ 10000` (≤ 3 dp).
- Request limits changed to fixed constants at the author's request (option 2): the PRD fixes 50/20 and does not require configurability. Removed `ArrayMaxSizeFromEnv`, the two env variables (env class, `.env.example`, `docker-compose.yml`, e2e setup); e2e `BODY_LIMIT` raised to `8kb` for the 51-entry case. Architecture (validation, configuration, anti-patterns, e2e setup comment) and epics (config vars, Story 2.2 AC) updated. Swagger shows `maxItems` 50/20.

### File List
- `src/app.module.ts`
- `src/shared/tests/e2e-env.setup.ts`
- `src/shared/transformers/numeric-column.transformer.ts` (new)
- `src/shared/http/dto/user-param.dto.ts` (new)
- `src/workout/workout.module.ts` (new)
- `src/workout/constants/workout.constant.ts` (new)
- `src/workout/entities/workout-entry.entity.ts` (new)
- `src/workout/entities/workout-set.entity.ts` (new)
- `src/workout/migrations/1796162486962-create-workout-entry-table.ts` (new)
- `src/workout/migrations/1796162493012-create-workout-set-table.ts` (new)
- `src/workout/repositories/workout-entry.repository.ts` (new)
- `src/workout/repositories/workout-set.repository.ts` (new)
- `src/workout/services/workout.service.ts` (new)
- `src/workout/types/log-workout-params.type.ts` (new)
- `src/workout/types/workout-entry-with-exercise.type.ts` (new)
- `src/workout/http/controllers/workout.controller.ts` (new)
- `src/workout/http/dto/create-workout.dto.ts` (new)
- `src/workout/http/dto/create-workout-entry.dto.ts` (new)
- `src/workout/http/dto/create-workout-set.dto.ts` (new)
- `src/workout/http/dto/create-workout-response.dto.ts` (new)
- `src/workout/http/dto/workout-entry-response.dto.ts` (new)
- `src/workout/http/dto/workout-set-response.dto.ts` (new)
- `src/workout/http/dto/workout-exercise-response.dto.ts` (new)
- `src/workout/http/mappers/workout-entry-response.mapper.ts` (new)
- `src/workout/tests/workout.service.spec.ts` (new)
- `src/workout/tests/create-workout.e2e-spec.ts` (new)
- `src/workout/tests/workout-concurrency.e2e-spec.ts` (new)
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `_bmad-output/planning-artifacts/architecture.md`
- `_bmad-output/planning-artifacts/epics.md`
- `src/exercise/helpers/exercise-name.helper.ts`
- `src/exercise/tests/exercise-name.helper.spec.ts`
- `src/exercise/services/exercise.service.ts`
- `_bmad-output/planning-artifacts/prd.md`
- `_bmad-output/implementation-artifacts/2-1-unit-registry-and-configurable-exercise-metadata.md`
- `AI_WORKFLOW.md`

## Change Log

- 2026-12-02: Implemented Story 2.2: atomic `POST /users/:userId/workouts` with env-driven request limits, workout entry/set tables and migration, timezone-aware date rule, unit tests and e2e (validation, 413, rollback, concurrency). Status → review.
- 2026-12-02: Split the workout migration into `create-workout-entry-table` and `create-workout-set-table` (both regenerated; drift check clean).
- 2026-12-02: Request limits changed from env variables to fixed constants (`@ArrayMaxSize`); removed `ArrayMaxSizeFromEnv` and the two env variables; e2e `BODY_LIMIT` 8kb; architecture/epics updated.
- 2026-12-02: Exercise identity changed (author decision): `workout_entry.exerciseName` stores the normalized name (trim + lower-case) with an FK to `exercise.normalizedName`; `exerciseKey` removed; unknown exercises rejected with `400`; response `exercise` always present. Migrations regenerated; ACs 1, 10, 11, 12 and Dev Notes marked *(changed in review)*; PRD FR7/FR8, architecture, epics and the 2-1 story updated.
- 2026-12-02: Story 3.1 dropped cursor pagination: `HistoryCursorService`/`CURSOR_SECRET` mention struck through.
