# Story 3.1: Filtered, paginated workout history in any unit

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a coach reviewing a client's training,
I want to list the client's workout entries filtered by exercise name, date range and muscle group, in my chosen unit and paged newest first,
so that I can find the relevant sessions quickly even in a history of 50,000+ entries.

## Acceptance Criteria

*Endpoint and response*

1. **Given** `GET /api/v1/users/:userId/workouts` with optional query params `exercise`, `from`, `to`, `muscleGroup`, `unit`, `page`, `limit`, **when** the user has entries, **then** the response is `200 { data, pagination: { page, limit, total, totalPages, hasMore } }` (no `meta`) and contains only that user's entries (FR10).
2. Each entry has the same shape as the `POST` response (`id`, `userId`, `date`, `exerciseName`, `exercise`, `sets[]`, `createdAt`). Sets are loaded through `WorkoutSetRepository.findByEntryIds` (in insertion order) and metadata through `ExerciseService.resolveMetadata`.
3. Entries are ordered `workoutDate DESC, id DESC` (FR17).

*Filters*

4. **Given** `exercise=press`, **then** the response has only entries whose `exerciseName` contains `press` case-insensitively, e.g. "Overhead Press", "Dumbbell Shoulder Press", "Push Press" (FR11). The input goes through `normalizeExerciseName()` and then LIKE-escaping, so `%`, `_` and `\` match literally and can't change the query (NFR15). A test asserts this.
5. **Given** `from` and/or `to` (`YYYY-MM-DD`), **then** only entries with `from ≤ workoutDate ≤ to` are returned. Both bounds are inclusive and each is optional (FR12).
6. `from` after `to`, or a `from`/`to` that isn't a real `YYYY-MM-DD` date, returns `400 INVALID_DATE_RANGE` from validators on `WorkoutHistoryQueryDto` (FR36).
7. **Given** `muscleGroup=shoulders` (lowercased and trimmed), **then** only entries whose `exerciseName` maps to that muscle group through `exercise.normalizedName` are returned. Unmapped exercises are excluded here but still appear in unfiltered history (FR13). An unknown muscle group returns an empty result, not an error.
8. **Given** `exercise`, `from`/`to` and `muscleGroup` together, **then** only entries that match all of them are returned (FR14).

*Unit conversion*

9. **Given** `unit=lb`, **then** every set also includes `displayWeight` (converted from `weightKg` by `UnitConversionService` in `WorkoutEntryResponseMapper`, rounded to 2 dp) and `displayUnit: "lb"` (FR15).
10. Without `unit`, sets come back in their original unit with no display fields. The `POST` response is unchanged.
11. An unregistered `unit` returns `400 UNSUPPORTED_UNIT`.

*Pagination*

12. `page` defaults to 1 and must be an integer from 1 to 100,000. `limit` defaults to 20 and must be an integer from 1 to 100. Anything else returns `400 VALIDATION_ERROR` (FR38). `pagination.page` and `pagination.limit` echo the values that were applied.
13. The repository applies `OFFSET (page − 1) × limit` `LIMIT limit` and counts every matching entry for `total` (FR16).
14. `pagination` is `{ page, limit, total, totalPages: ceil(total / limit), hasMore: page < totalPages }`.
15. **Given** pages 1…N fetched while no entries are written, including several entries on the same `workoutDate`, **when** all pages are collected, **then** every matching entry appears exactly once and in order, with none skipped or duplicated. (Writes during paging can shift rows between pages: an accepted trade-off of OFFSET.)
16. A `page` past the last page returns `200` with `data: []`, the real `total` and `hasMore: false`.
17. Pagination holds no server-side state, so any API instance can serve any page (NFR8).

*Empty results*

18. **Given** filters that match nothing, or a user with no entries, **then** the response is `200` with `data: []`, `pagination.total: 0`, `totalPages: 0`, `hasMore: false` (FR18). `total: 0` is the "nothing matched" signal; there is no message.

*Documentation and tests*

19. The Swagger document at `/api/docs` describes the query parameters (unit enum taken from the registry, `page` and `limit` default/min/max), the response schema and the `400` error envelope (`VALIDATION_ERROR`, `UNSUPPORTED_UNIT`, `INVALID_DATE_RANGE`).
20. `workout-history.e2e-spec.ts` covers each filter, combined filters, unit conversion, a full multi-page walk, a page past the end, the empty result and every error code above.
21. `npm run build`, `npm run lint`, `npm run typecheck` and `npm test` pass (NFR22, FR52). The existing `POST` e2e and concurrency suites still pass unchanged.

## Tasks / Subtasks

- [x] **T1. Pagination params** (AC 12, 17): no new config. `page` and `limit` are query params; no secret or server state.
- [x] **T2. Validation plumbing** (AC 6)
  - [x] `src/shared/validations/is-on-or-before.validator.ts`: `@IsOnOrBefore('to')`. See *Date range validation*.
  - [x] `validation-exception.factory.ts`: when every detail is `INVALID_DATE_RANGE`, the top-level code is `INVALID_DATE_RANGE`. See *Factory change*.
- [x] **T3. Constants and types** (AC 12, 14)
  - [x] `workout.constant.ts`: `DEFAULT_HISTORY_LIMIT = 20`, `MAX_HISTORY_LIMIT = 100`, `MAX_HISTORY_PAGE = 100_000`.
  - [x] Types: `history-filter.type.ts`, `get-history-params.type.ts`, `history-page.type.ts`.
- [x] **T4. Remove the cursor** (AC 12–17): no `HistoryCursorService`, no `CURSOR_SECRET`. `INVALID_CURSOR` is removed from `ErrorCodeEnum` and the `DomainException` status map.
- [x] **T5. Repositories** (AC 2–5, 7, 8, 13)
  - [x] `WorkoutEntryRepository.findHistoryPage(filter)` → `[entries, total]` via `getManyAndCount()`, with LIKE-escaping as a private method.
  - [x] `WorkoutSetRepository.findByEntryIds(entryIds)`.
- [x] **T6. Service** (AC 2, 4, 7, 13, 18): `WorkoutService.getHistory(params)` → `{ entries, total }`.
- [x] **T7. HTTP layer** (AC 1, 6, 9–12, 14, 16, 18, 19)
  - [x] `workout-history-query.dto.ts` with `page` and `limit`.
  - [x] Response DTOs: `workout-history-response.dto.ts`, `workout-history-pagination-response.dto.ts` (`page, limit, total, totalPages, hasMore`). Add optional `displayWeight`/`displayUnit` to `workout-set-response.dto.ts`.
  - [x] `WorkoutEntryResponseMapper`: inject `UnitConversionService`, add an optional `displayUnit` argument.
  - [x] `WorkoutController`: `@Get()` handler builds `totalPages`/`hasMore`; no `meta`.
- [x] **T8. e2e** (AC 1–16, 18, 20): `src/workout/tests/workout-history.e2e-spec.ts`. See *Testing*.
- [x] **T9. Verify** (AC 19, 21)
  - [x] `npm run build && npm run lint && npm run typecheck && npm test` all green.
  - [x] `grep -rnE "'(kg|lb)'" src --include=*.ts | grep -v /tests/` prints nothing.
  - [x] `/api/docs`: the `GET` shows all 7 query params (unit enum `kg, lb`, page 1–100,000 default 1, limit 1–100 default 20), the response schema and the `400` envelope.
  - [x] No migration: this story doesn't change entities. `npm run migration:generate -- src/workout/migrations/check` reports **no changes**.

## Dev Notes

### Scope boundaries (read first)

- **Only `GET` history.** No PR code, no `findPersonalRecordRows`, no `WorkoutModule.exports` (all Story 4.1).
- **No schema change, no migration.** The indexes from 2.2 already serve this query (see *Query and indexes*).
- **No `pg_trgm`, no extra "unknown muscle group" query.** Both are deferred or documented trade-offs (architecture *Validation Issues Addressed* 6).
- **Pagination is page-number OFFSET with `total`** (revised 2026-12-02 by the author; architecture *Validation Issues Addressed* 10). No cursor, no `CURSOR_SECRET`, no `INVALID_CURSOR`.
- **No service logging.** The request log line already records the call.
- **Tests stay tight.** The author pruned tests in 1-1, 2-1 and 2-2. Write only the specs in *Testing*. No `getHistory` unit spec: the e2e covers it against real SQL.
- **Do not commit or push.** The author reviews and commits.

### Files

| File | Action |
|---|---|
| `src/shared/validations/validation-exception.factory.ts` | UPDATE: top-level `INVALID_DATE_RANGE` |
| `src/shared/validations/is-on-or-before.validator.ts` | NEW |
| `src/shared/enums/error-code.enum.ts`, `src/shared/exceptions/domain.exception.ts` | UPDATE: remove `INVALID_CURSOR` |
| `src/workout/constants/workout.constant.ts` | UPDATE: history limit and page bounds |
| `src/workout/types/history-filter.type.ts` | NEW |
| `src/workout/types/get-history-params.type.ts` | NEW |
| `src/workout/types/history-page.type.ts` | NEW |
| `src/workout/services/workout.service.ts` | UPDATE: `getHistory` |
| `src/workout/repositories/workout-entry.repository.ts` | UPDATE: `findHistoryPage` |
| `src/workout/repositories/workout-set.repository.ts` | UPDATE: `findByEntryIds` |
| `src/workout/http/dto/workout-history-query.dto.ts` | NEW |
| `src/workout/http/dto/workout-history-response.dto.ts` | NEW |
| `src/workout/http/dto/workout-history-pagination-response.dto.ts` | NEW |
| `src/workout/http/dto/workout-set-response.dto.ts` | UPDATE: optional display fields |
| `src/workout/http/mappers/workout-entry-response.mapper.ts` | UPDATE: display conversion |
| `src/workout/http/controllers/workout.controller.ts` | UPDATE: `@Get()` |
| `src/workout/tests/workout-history.e2e-spec.ts` | NEW |

### Current state of the files being updated (what must keep working)

- **`WorkoutService`** has `logWorkout` (one transaction, `withRepository`-bound repos, metadata resolved after commit) and its private date helpers. Its constructor injects `DataSource`, both repositories, `ExerciseService` and `UnitConversionService`. Its constructor is unchanged. Append `getHistory` at the **end of the class**, after `formatDateInTimeZone`. The existing block (`logWorkout` and its four private callees) already reads caller-first and stays untouched. `getHistory` has no private callees.
- **`WorkoutEntryResponseMapper.toResponse({ entry, exercise })`** is used by `POST`. Adding an **optional** second argument `displayUnit?: string` keeps `POST` unchanged. When it's `undefined`, the set objects must **not** have the display keys (not even `undefined`), so build them conditionally.
- **`WorkoutController`** has `create` (`POST`). Add `list` (`GET`) next to it. Class-level `@ApiTags('workouts')` and `@Controller('users/:userId/workouts')` stay as they are.
- **Repositories** have only `insertMany` (`this.insert(...)`, which merges the RETURNING values). Don't touch them.
- **`validationExceptionFactory`**: the order of the top-level rules matters. `PAYLOAD_TOO_LARGE` if **any** detail has it, then `UNSUPPORTED_UNIT` if **every** detail has it, otherwise `VALIDATION_ERROR`. Add the `INVALID_DATE_RANGE` rule without changing the first two.
- **Must keep passing:** `create-workout.e2e-spec.ts`, `workout-concurrency.e2e-spec.ts`, `health.e2e-spec.ts`, `exercise.e2e-spec.ts`, every unit spec, the Docker seed-then-start command.

### Codebase facts that drive the design

- Path alias `~*` → `src/*`. Prettier: 4 spaces, 120 cols, single quotes, no trailing commas.
- The global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` also validates `@Query()` DTOs. An unknown query param → `400 VALIDATION_ERROR`. A repeated param (`unit=kg&unit=lb`) arrives as an array and fails `@IsString()` → `VALIDATION_ERROR`. Query values are **strings**, so `page` and `limit` need `@Type(() => Number)`.
- **The detail code comes from the first constraint key**, and class-validator reports the decorator **closest to the property first** (verified in 2.2). For `unit`, write `@IsSupportedUnit()` **above** `@IsString()`, like `CreateWorkoutSetDto`.
- A detail's code is taken from `error.contexts[firstConstraint].errorCode`. So a validator can carry `INVALID_DATE_RANGE` through `{ context: { errorCode: ErrorCodeEnum.INVALID_DATE_RANGE } }`, the same mechanism `@IsSupportedUnit()` uses.
- `ExerciseService.resolveMetadata(keys)` dedupes keys, returns `Map<normalizedName, { name, muscleGroups (sorted) }>` and returns an empty `Map` for `[]`.
- TypeORM 0.3.20 `In([])` renders `0=1` (no SQL error), but `getHistory` returns early on an empty page anyway, so it never calls `findByEntryIds([])`.
- `getManyAndCount()` runs the page query and a second `SELECT COUNT(DISTINCT("entry"."id"))` with the same `WHERE` but without `ORDER BY`/`OFFSET`/`LIMIT`.
- `date` columns are hydrated as `'YYYY-MM-DD'` strings by `getMany()`/`find()`. Use them, never `getRawMany()` (raw `pg` turns `date` into a JS `Date`) and never `new Date(workoutDate)`.
- PG 18 `uuidv7()` is monotonic within a session, so `ORDER BY id` gives insertion order. That makes `id DESC` the newest-first tie-break inside one `workoutDate`, and `ORDER BY id ASC` gives sets in request order.
- Seed data (`src/scripts/data`) maps `Overhead Press`, `Dumbbell Shoulder Press` and `Push Press` to `shoulders`. e2e suites **don't** seed: insert your own catalog fixture rows, as `create-workout.e2e-spec.ts` does.

### Query DTO

```typescript
// src/workout/http/dto/workout-history-query.dto.ts (shape; Prettier formats it)
const dateRangeContext = { context: { errorCode: ErrorCodeEnum.INVALID_DATE_RANGE } };

export class WorkoutHistoryQueryDto {
    @ApiPropertyOptional({ description: 'Partial exercise name, case-insensitive', example: 'press' })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    exercise?: string;

    @ApiPropertyOptional({ format: 'date', description: 'Inclusive lower bound (YYYY-MM-DD)', example: '2026-11-01' })
    @IsOptional()
    @IsOnOrBefore('to', dateRangeContext)
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'from must be YYYY-MM-DD', ...dateRangeContext })
    from?: string;

    @ApiPropertyOptional({ format: 'date', description: 'Inclusive upper bound (YYYY-MM-DD)', example: '2026-11-30' })
    @IsOptional()
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'to must be YYYY-MM-DD', ...dateRangeContext })
    to?: string;

    @ApiPropertyOptional({ description: 'Muscle-group code, case-insensitive', example: 'shoulders' })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    muscleGroup?: string;

    @ApiPropertyOptional({ enum: [...SUPPORTED_UNIT_CODES], description: 'Adds displayWeight/displayUnit to every set' })
    @IsOptional()
    @IsSupportedUnit() // above @IsString(): see Codebase facts
    @IsString()
    unit?: string;

    @ApiPropertyOptional({ minimum: 1, maximum: MAX_HISTORY_PAGE, default: 1, description: '1-based page number' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(MAX_HISTORY_PAGE)
    page: number = 1;

    @ApiPropertyOptional({ minimum: 1, maximum: MAX_HISTORY_LIMIT, default: DEFAULT_HISTORY_LIMIT })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(MAX_HISTORY_LIMIT)
    limit: number = DEFAULT_HISTORY_LIMIT;
}
```

- `page` and `limit` have default initializers. With `transform: true`, `plainToInstance` keeps them when the param is missing, so the service always gets numbers. They're not optional.
- `MAX_HISTORY_PAGE = 100_000` keeps `(page − 1) × limit` a small integer (≤ ~10M rows). Without a cap, `page=1e20` would build an `OFFSET` Postgres rejects → `500`.
- `CALENDAR_DATE_PATTERN` already exists in `workout.constant.ts`. `@Matches` rejects timestamps and `2026-W01`. `@IsISO8601({ strict: true })` rejects impossible dates like `2026-02-30` (both verified in 2.2). Every date decorator carries the `INVALID_DATE_RANGE` context, so whichever constraint comes first, the detail code is `INVALID_DATE_RANGE` (AC 6: "or an unparseable date").
- `from=` (empty string) is **not** skipped by `@IsOptional()` (it only skips `null`/`undefined`), so it fails `@Matches` → `INVALID_DATE_RANGE`. That's intended.
- `exercise=` and `muscleGroup=` (empty) → `VALIDATION_ERROR` via `@IsNotEmpty()`. Whitespace-only `exercise` passes and normalizes to `''`, which matches everything. That's harmless and matches how `POST` treats `exerciseName` after the 2.2 review (`@IsNotEmpty`, not `/\S/`).
- Don't `@Transform` `exercise`/`muscleGroup` in the DTO. Normalization is a business rule and belongs in the service, next to `normalizeExerciseName()`.

### Date range validation

class-validator has no real class-level decorator. A property decorator that reads the sibling value does the same job and keeps the detail on `from`, as the architecture's example shows (`{ field: 'from', issue: …, code: INVALID_DATE_RANGE }`):

```typescript
// src/shared/validations/is-on-or-before.validator.ts
export function IsOnOrBefore(property: string, validationOptions?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isOnOrBefore',
            constraints: [property],
            validator: {
                // YYYY-MM-DD strings compare correctly as strings; a missing bound always passes.
                validate: (value: unknown, args: ValidationArguments) => {
                    const other = (args.object as Record<string, unknown>)[property];
                    return isNil(other) || typeof value !== 'string' || typeof other !== 'string' || value <= other;
                },
                defaultMessage: ({ property: own }: ValidationArguments) => `${own} must be on or before ${property}`
            }
        },
        validationOptions
    );
}
```

- It lives in `src/shared/validations/` because Story 4.1 (`PersonalRecordQueryDto`) uses it twice (`from`/`to` and `compareFrom`/`compareTo`). It's a validator, like `is-supported-unit.validator.ts`, not a single-caller helper.
- A malformed `from` or `to` is already reported by `@Matches`/`@IsISO8601`. Comparing a malformed string is harmless, because every constraint on `from` carries the same code.

### Factory change

```typescript
// validation-exception.factory.ts — add after the UNSUPPORTED_UNIT rule, before the fallback
if (!isEmpty(details) && details.every((detail) => detail.code === ErrorCodeEnum.INVALID_DATE_RANGE)) {
    return new DomainException(ErrorCodeEnum.INVALID_DATE_RANGE, 'Date range is invalid.', details);
}
```

- `from=2026-12-01&to=2026-11-01` → `INVALID_DATE_RANGE`. `from=bad&unit=stn` → mixed codes → `VALIDATION_ERROR`, the same rule `UNSUPPORTED_UNIT` already follows.
- Keep the two existing rules exactly as they are. Generalizing to "every detail shares one code" is tempting, but it changes the message per code. One explicit branch is the surgical change.

### Types

```typescript
// get-history-params.type.ts — service input (no unit: services work in kg only)
export type GetHistoryParamsType = {
    userId: string;
    exercise?: string;
    from?: string;
    to?: string;
    muscleGroup?: string;
    page: number; // 1-based
    limit: number;
};

// history-filter.type.ts — repository input, already normalized
export type HistoryFilterType = {
    userId: string;
    exerciseName?: string; // normalized, NOT yet LIKE-escaped (escaping is the repository's job)
    from?: string;
    to?: string;
    muscleGroup?: string; // trimmed + lowercased
    offset: number;
    limit: number;
};

// history-page.type.ts
export type HistoryPageType = {
    entries: WorkoutEntryWithExerciseType[];
    total: number; // entries matching the filters across all pages
};
```

Reuse `WorkoutEntryWithExerciseType` from 2.2. One type per file, file name matching, `Type` suffix.

### Pagination (revised 2026-12-02)

The author replaced the signed keyset cursor with page-number pagination after reviewing measured costs (architecture *Validation Issues Addressed* 10):

- At 50k entries/user, page size 100, local Docker Postgres 18: last page via `OFFSET 49900` ~9 ms (keyset ~0.3 ms); `COUNT(DISTINCT id)` ~12 ms; worst filtered case (`exercise=press` page + count) ~160 ms. That's within NFR1 (p95 < 300 ms), but cost grows linearly with history size. The Story 5.1 benchmark measures the real p95.
- The `exercise` `ILIKE` row filter (~70 ms at 50k) dominates filtered requests in either design. `pg_trgm` stays the deferred fix.
- Trade-off: a write while a client pages shifts rows, so an entry can be repeated or skipped across pages. AC 15 only holds while no entries are written.
- A page past the end returns `data: []` with the real `total`, which tells it apart from "nothing matches" (`total: 0`).

### Repositories

```typescript
// src/workout/repositories/workout-entry.repository.ts — add below insertMany
findHistoryPage(filter: HistoryFilterType): Promise<[WorkoutEntryEntity[], number]> {
    const query = this.createQueryBuilder('entry')
        .where('entry.userId = :userId', { userId: filter.userId })
        .orderBy('entry.workoutDate', 'DESC')
        .addOrderBy('entry.id', 'DESC')
        .offset(filter.offset)
        .limit(filter.limit);

    if (!isNil(filter.exerciseName)) {
        query.andWhere(`entry.exerciseName ILIKE :exercisePattern ESCAPE '\\'`, {
            exercisePattern: `%${this.escapeLike(filter.exerciseName)}%`
        });
    }
    if (!isNil(filter.from)) {
        query.andWhere('entry.workoutDate >= :from', { from: filter.from });
    }
    if (!isNil(filter.to)) {
        query.andWhere('entry.workoutDate <= :to', { to: filter.to });
    }
    if (!isNil(filter.muscleGroup)) {
        query.andWhere((qb) => {
            const mappedExercise = qb
                .subQuery()
                .select('1')
                .from(ExerciseEntity, 'exercise')
                .innerJoin('exercise.muscleGroups', 'exerciseMuscleGroup')
                .innerJoin('exerciseMuscleGroup.muscleGroup', 'muscleGroup')
                .where('exercise.normalizedName = entry.exerciseName')
                .andWhere('muscleGroup.code = :muscleGroup', { muscleGroup: filter.muscleGroup })
                .getQuery();
            return `EXISTS ${mappedExercise}`;
        });
    }
    return query.getManyAndCount();
}

// Makes %, _ and \ match literally inside ILIKE (NFR15); the value itself is still a bound parameter.
private escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
```

- **Use `.offset()`/`.limit()`, not `.skip()`/`.take()`.** There are no joins in the main query, so they map straight to SQL `OFFSET`/`LIMIT`. `skip`/`take` exist for joined pagination.
- `ESCAPE '\\'` in the JS template literal becomes `ESCAPE '\'` in SQL. Postgres's default LIKE escape is already `\`, but say it explicitly so the intent is visible.
- **Joining exercise tables inside `WorkoutEntryRepository` is allowed.** The architecture says so explicitly: "`WorkoutEntryRepository` joins exercise tables for the muscle-group filter by `exerciseName = normalizedName`". The rule is that a repository never **injects** another repository. Using `ExerciseEntity` in a sub-query is fine and keeps the schema prefix correct (no hard-coded `workout.` in SQL).
- `EXISTS` instead of `JOIN`: an entry must appear once, and the filter doesn't need the joined columns. With unique `normalizedName` and unique `code`, a join would also give at most one row, but `EXISTS` states the intent and can never duplicate rows.
- `exerciseName` is already lowercase, so `ILIKE` and `LIKE` behave the same here. Keep `ILIKE` as specified.
- An unknown muscle group needs no special case: `EXISTS` matches nothing → empty page with `total: 0`.

```typescript
// src/workout/repositories/workout-set.repository.ts — add below insertMany
// uuidv7 ids are monotonic per session, so id order is insertion (request) order.
findByEntryIds(entryIds: string[]): Promise<WorkoutSetEntity[]> {
    return this.find({ where: { entryId: In(entryIds) }, order: { id: 'ASC' } });
}
```

### Query and indexes (NFR1, NFR4)

- `IDX_workout_entry_userId_workoutDate_id (userId, workoutDate, id)` serves `WHERE userId = $1 [AND date range] ORDER BY workoutDate DESC, id DESC OFFSET k LIMIT n` with a **backward index scan**. Postgres walks and discards the `k` skipped rows, so deep pages cost more (~9 ms at 50k). The count reuses the same index.
- The `exercise` and `muscleGroup` filters are row filters on that scan. The worst case walks one user's rows, for both the page and the count. That's accepted, measured in Story 5.1, and `pg_trgm` is the deferred fix.
- `findByEntryIds` uses `IDX_workout_set_entryId`, at most 100 keys per page.
- Per page that's **4 queries**: the page, the count, its sets and the metadata. No N+1.

### Service

```typescript
// WorkoutService — appended at the end of the class (see Current state)
async getHistory(params: GetHistoryParamsType): Promise<HistoryPageType> {
    const [entries, total] = await this.workoutEntryRepository.findHistoryPage({
        userId: params.userId,
        exerciseName: isNil(params.exercise) ? undefined : normalizeExerciseName(params.exercise),
        from: params.from,
        to: params.to,
        muscleGroup: isNil(params.muscleGroup) ? undefined : toLower(trim(params.muscleGroup)),
        offset: (params.page - 1) * params.limit,
        limit: params.limit
    });
    if (isEmpty(entries)) {
        return { entries: [], total };
    }

    const sets = await this.workoutSetRepository.findByEntryIds(entries.map((entry) => entry.id));
    const setsByEntryId = groupBy(sets, (set) => set.entryId);
    const exerciseByName = await this.exerciseService.resolveMetadata(entries.map((entry) => entry.exerciseName));

    return {
        entries: entries.map((entry) => ({
            entry: { ...entry, sets: setsByEntryId[entry.id] ?? [] },
            exercise: exerciseByName.get(entry.exerciseName) as ExerciseMetadataType
        })),
        total
    };
}
```

- `setsByEntryId[entry.id] ?? []` is defensive only in type terms. Every entry has ≥ 1 set (`@ArrayNotEmpty` on write).
- lodash: `isNil`, `isEmpty`, `groupBy` (arrow iteratee), `trim`, `toLower` (CLAUDE.md: use lodash where it fits).
- No transaction. These are reads; a concurrent insert between the page and the count at worst makes `total` off by the number of new rows.
- No `process.env`, no SQL, no `QueryBuilder`, no DTO/HTTP imports in the service (NFR21). `getHistory` takes a plain type.

### Mapper, response DTOs and controller

```typescript
// WorkoutEntryResponseMapper — inject UnitConversionService; POST keeps calling toResponse(entry)
constructor(private readonly unitConversionService: UnitConversionService) {}

toResponse({ entry, exercise }: WorkoutEntryWithExerciseType, displayUnit?: string): WorkoutEntryResponseDto {
    return {
        /* …existing fields unchanged… */
        sets: entry.sets.map((set) => ({
            /* …existing set fields unchanged… */
            ...(!isNil(displayUnit) && {
                displayWeight: round(this.unitConversionService.fromKg(set.weightKg, displayUnit), 2),
                displayUnit
            })
        }))
    };
}
```

- `displayWeight` is computed from the **unrounded** `weightKg` and then rounded. That's the only rounding, and it happens here (architecture rule). `100 lb` stored → `weightKg 45.359237` → `fromKg(…, 'lb')` → `100`. `100 kg` → `220.46`.
- `UnitModule` is already imported by `WorkoutModule`, so the mapper can inject `UnitConversionService` with no module change.
- `WorkoutSetResponseDto`: add `@ApiPropertyOptional({ description: 'weightKg in the requested unit, rounded to 2 decimals; only with ?unit', example: 220.46 }) displayWeight?: number;` and `@ApiPropertyOptional({ enum: [...SUPPORTED_UNIT_CODES], description: 'Only with ?unit' }) displayUnit?: string;`.
- **Variance:** the architecture says "nullable fields are always present as `null`". The epics AC says "with no display fields" when `unit` is absent. The AC wins. These fields are **optional (absent)**, not nullable.

```typescript
// workout-history-response.dto.ts / -pagination- (one class per file, plain classes with ! fields)
export class WorkoutHistoryPaginationResponseDto {
    @ApiProperty({ example: 1 }) page!: number;
    @ApiProperty({ example: 20 }) limit!: number;
    @ApiProperty({ description: 'Entries matching the filters across all pages', example: 57 }) total!: number;
    @ApiProperty({ example: 3 }) totalPages!: number;
    @ApiProperty({ description: 'true when page < totalPages' }) hasMore!: boolean;
}
export class WorkoutHistoryResponseDto {
    @ApiProperty({ type: [WorkoutEntryResponseDto] }) data!: WorkoutEntryResponseDto[];
    @ApiProperty({ type: WorkoutHistoryPaginationResponseDto }) pagination!: WorkoutHistoryPaginationResponseDto;
}
```

```typescript
// WorkoutController — add next to create()
@Get()
@ApiOkResponse({ type: WorkoutHistoryResponseDto })
@ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'VALIDATION_ERROR, UNSUPPORTED_UNIT or INVALID_DATE_RANGE'
})
async list(
    @Param() { userId }: UserParamDto,
    @Query() { unit, ...query }: WorkoutHistoryQueryDto
): Promise<WorkoutHistoryResponseDto> {
    const { entries, total } = await this.workoutService.getHistory({ userId, ...query });
    const totalPages = Math.ceil(total / query.limit);
    return {
        data: entries.map((entry) => this.workoutEntryResponseMapper.toResponse(entry, unit)),
        pagination: { page: query.page, limit: query.limit, total, totalPages, hasMore: query.page < totalPages }
    };
}
```

- No `meta` (author decision): `unit` is already on every set as `displayUnit`, and `total: 0` already says nothing matched.
- `unit` is split off so the service never sees it (services work in kg only). The mapper is the only display-conversion point.
- The request logger already extracts `userId` from `/users/:userId` for `GET`, so nothing changes there.
- `WorkoutModule`: no change (no `exports` until 4.1).

### Testing

**Unit:** no new unit spec. `getHistory` is covered by the e2e against real SQL.

**e2e (`npm run test:e2e`, real Postgres): `src/workout/tests/workout-history.e2e-spec.ts`**

Follow `create-workout.e2e-spec.ts`: `TestHelper.initialize()` in `beforeAll`, `truncateAll()` in `beforeEach`, `close()` in `afterAll`. Write data **through `POST /api/v1/users/:userId/workouts`**. Insert a catalog fixture inline with `dataSource.getRepository(...)` (muscle groups `shoulders`, `triceps`, `chest`; `Overhead Press` → shoulders, triceps; `Push Press` → shoulders; `Bench Press` → chest), and leave one exercise (`Mystery Lift`) unmapped.

Cases (one `it` per bullet):
- **Shape, scope and order:** user A's history returns only A's entries in `workoutDate DESC, id DESC` order (compared with a raw `SELECT id … ORDER BY`), in the `POST` shape. `pagination` is `{ page: 1, limit: 20, total: 4, totalPages: 1, hasMore: false }`.
- **`exercise` filter**, **LIKE escaping (NFR15)**, **date range**, **`muscleGroup`** (incl. unknown → empty), **combined**, **unit**: as before.
- **Pagination walk (AC 15):** 5 entries, 3 on the same date. Pages 1–3 with `limit=2` → pagination `{ total: 5, totalPages: 3 }` with `hasMore` true, true, false. The concatenated ids equal the DB order exactly.
- **Past the end (AC 16):** 2 entries, `page=2&limit=2` → `data: []`, `total: 2`, `totalPages: 1`, `hasMore: false`.
- **Empty:** a user with no entries → `pagination: { page: 1, limit: 20, total: 0, totalPages: 0, hasMore: false }`, no `meta`.
- **Errors:** `from` after `to` and `from=2026-02-30` → `INVALID_DATE_RANGE`. `unit=stn` → `UNSUPPORTED_UNIT`. `limit=0|101|abc`, `page=0|100001|abc`, `foo=1` and a non-UUID `userId` → `VALIDATION_ERROR`.

Not tested automatically: the Swagger document (checked in T9) and latency at 50k entries (Story 5.1 benchmark).

### Coding rules that bite here (CLAUDE.md, binding)

- One type per file, `…Type` suffix. Role-suffixed classes: `WorkoutHistoryQueryDto`, `…ResponseDto`.
- lodash with arrow iteratees (`groupBy(sets, (set) => set.entryId)`). Use `isNil`/`isEmpty`/`trim`/`toLower`/`last`/`round` instead of hand-rolled checks.
- `.map`/`.slice` to build values. No `for..of` is needed.
- Caller-first method order: public methods first, then private callees below their last caller. `escapeLike` goes below `findHistoryPage`.
- Booleans are predicates: `hasMore` (an API field fixed by the spec).
- `QueryBuilder` only in repositories. Rounding only in the mapper. No `'kg'`/`'lb'` literals outside the registry and tests. `process.env` only in config/validation/database/migrations and the e2e setup.
- Expected errors only as `DomainException(ErrorCodeEnum.X, …)`. No `BadRequestException`.

### Previous story intelligence (2.2 + its review)

- The review replaced the env-driven request limits with fixed constants and deleted `ArrayMaxSizeFromEnv`. **Don't make the history limits env-configurable either**: the PRD fixes default 20 and max 100.
- The review replaced `@Matches(/\S/)` with `@IsNotEmpty()` on `exerciseName`. Use `@IsNotEmpty()` for the `exercise`/`muscleGroup` query params too, for consistency.
- The review added "why" comments on entity columns (local `workoutDate` fixed at write time). Keep comments short and explain *why*, as those do. Don't narrate *what*.
- The decorator-order lesson (`@IsSupportedUnit()` above `@IsString()`) and the `@IsOptional()`-skips-null lesson both apply to the query DTO.
- `provideRepository` and the native repository constructor: the new repository methods use `this`, so nothing changes in registration.
- The 2.2 story said 3.1 would add `findByEntryIds`, `HistoryCursorService`, `CURSOR_SECRET` and `displayWeight`/`displayUnit`. After the 2026-12-02 revision, only `findByEntryIds` and the display fields remain.

### Git intelligence

- `da2e771 feat(2-1): log workout` (actually story 2.2) created the whole `src/workout` module. `5da32df fix(2-1): …` is its review fix: constant limits, `IsNotEmpty`, entity comments.
- The author commits with `feat(<story>)`/`fix(<story>)` messages. The agent never commits.
- The working tree has the author's uncommitted `CLAUDE.md` edit and an untracked `AI_WORKFLOW.md`. Leave both alone.

### Latest technical notes (pinned stack, no upgrades)

- No new packages. class-validator 0.14.1 has `ValidateBy`, `IsISO8601({ strict })`, `Matches`, `IsInt`, `Min`/`Max`. class-transformer 0.5.1 has `@Type(() => Number)`. TypeORM 0.3.20 has `createQueryBuilder`, `subQuery()`, `andWhere(qb => …)`, `.offset()`/`.limit()`, `getManyAndCount()`, and `In([])` → `0=1`. PostgreSQL 18 supports `ILIKE … ESCAPE`.
- Web research changes nothing: every version is pinned by the architecture.

### Project Structure Notes

- Paths match the architecture tree (`workout-history-query.dto.ts`, `workout-history-response.dto.ts`, `history-filter.type.ts`, `history-page.type.ts`, `workout-history.e2e-spec.ts`).
- **Variance:** extra files that aren't in the tree: `workout-history-pagination-response.dto.ts` (Swagger needs a class per nested object), `get-history-params.type.ts` (service input, mirrors `LogWorkoutParamsType`) and `src/shared/validations/is-on-or-before.validator.ts` (shared with 4.1).
- **Variance:** `displayWeight`/`displayUnit` are absent rather than `null` without `?unit` (the AC wins over the general null rule).
- **Variance:** "class-level validator" is implemented as a property validator on `from` that reads `to`, because class-validator 0.14 has no class-level decorators.
- **Variance:** the `validationExceptionFactory` gains a top-level `INVALID_DATE_RANGE` rule (the architecture lists the code but not the factory rule). Update the architecture's *Validation* row after review, if the author agrees.

### Questions for the author (decided defaults, change if wanted)

1. ~~`CURSOR_SECRET`~~: moot after the 2026-12-02 switch to page-number pagination.
2. ~~One generic empty message~~: moot after the 2026-12-02 removal of `meta`.
3. **`IsOnOrBefore` in `src/shared/validations/`** now, because 4.1 reuses it. The alternative is to keep it inline in the DTO until 4.1 moves it.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 3.1]: acceptance criteria
- [Source: _bmad-output/planning-artifacts/epics.md#Additional Requirements]: history filters, pagination, response shapes, layering
- [Source: _bmad-output/planning-artifacts/architecture.md#Data Architecture]: pagination, partial-name filter, indexes, metadata linkage
- [Source: _bmad-output/planning-artifacts/architecture.md#Validation Issues Addressed]: items 6 (history input normalization) and 10 (pagination change)
- [Source: _bmad-output/planning-artifacts/architecture.md#Integration Points]: history data flow
- [Source: _bmad-output/planning-artifacts/architecture.md#Implementation Patterns & Consistency Rules]: layers, mapper-only rounding, anti-patterns
- [Source: _bmad-output/planning-artifacts/prd.md#Endpoint Specifications, #Error Codes, Journey 3]
- [Source: _bmad-output/implementation-artifacts/2-2-log-a-workout-session-in-one-atomic-request.md]: decorator order, `@IsOptional` vs null, uuidv7 ordering, ascending index variance, e2e fixture pattern
- [Source: src/shared/validations/validation-exception.factory.ts]: detail/top-level code rules
- [Source: src/unit/validators/is-supported-unit.validator.ts]: `ValidateBy` + `context.errorCode` pattern
- [Source: node_modules/typeorm/query-builder/QueryBuilder.js:740]: `In([])` → `0=1`
- [Source: node_modules/typeorm/driver/postgres/PostgresDriver.js:609]: named-parameter regex
- [Source: AI_WORKFLOW.md]: review expectations
- [Source: CLAUDE.md]: coding style, types, repositories

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- `npm run build`, `npm run lint`, `npm run typecheck`: clean.
- `npm test`: unit 6 suites / 31 tests, e2e 5 suites / 44 tests, all passing.
- `grep -rnE "'(kg|lb)'" src --include=*.ts | grep -v /tests/`: no output. No `cursor`/`INVALID_CURSOR` left in `src`, `.env.example` or `docker-compose.yml`.
- `npm run migration:generate -- src/workout/migrations/check`: "No changes in database schema were found" (no file written).
- First (cursor) implementation: Swagger and a manual curl walk checked on `start:dev`. Mutation check: with `escapeLike` turned into a no-op, the LIKE-escaping e2e test fails (restored).
- OFFSET benchmark (local Docker Postgres 18, 50k entries/user + 50k background, 3 sets each, page size 100, 7 runs, DB time): page 1 ~0.14 ms; last page `OFFSET 49900` ~8.6 ms (keyset ~0.26 ms); `COUNT(*)` ~9 ms, `COUNT(DISTINCT id)` ~12 ms; `exercise=press` last page ~81 ms + count ~78 ms; `muscleGroup=shoulders` deep page ~18 ms; all filters deep page ~26 ms + count ~15 ms; no-match `ILIKE` ~72 ms. The benchmark rows were deleted afterwards.

### Completion Notes List

- **Revision 2026-12-02 (author decision):** history pagination switched from an HMAC-signed keyset cursor to `page` + `limit` with `OFFSET` and a `total` count. The response is now `pagination: { page, limit, total, totalPages, hasMore }`. Removed: `HistoryCursorService` + its spec, `HistoryCursorType`, `CURSOR_SECRET` (env class, `.env.example`, compose, e2e setup, local `.env`), and `INVALID_CURSOR` (enum + status map). Updated PRD (FR16, FR38, NFR8, query params, response, error table), epics (requirements, FR map, Epic 3 and Story 3.1 ACs, Story 5.1/5.2 bullets) and architecture (decisions, pagination row, data flow, tree; *Validation Issues Addressed* 10 records the change and the measurements).
- Added `MAX_HISTORY_PAGE = 100_000` (not requested): without a cap, a huge `page` builds an `OFFSET` Postgres rejects → `500`.
- No `meta` on the history response (author decision): `displayUnit` is on every set and `total: 0` signals no match. A page past the end is `data: []` with the real `total`.
- `WorkoutEntryRepository.findHistoryPage` uses `getManyAndCount()` (page + `COUNT(DISTINCT id)`), `ILIKE … ESCAPE '\'` with private `escapeLike`, and an `EXISTS` sub-query for the muscle group. `WorkoutSetRepository.findByEntryIds` orders by `id ASC`.
- The mapper adds `displayWeight`/`displayUnit` only when `unit` is given, so the `POST` response is unchanged.
- e2e `workout-history.e2e-spec.ts` (22 tests) covers shape/scope/order, every filter, combined filters, LIKE escaping, unit conversion, a 3-page walk with same-date ties, a page past the end, empty results and every error code.
- **Outside the original file list:** `create-workout-entry.dto.ts`. HEAD failed `npm run lint` (Prettier), and the `POST` e2e failed because `@IsNotEmpty()` accepts `'  '`. **Author decision:** restore `@Matches(/\S/, { message: 'exerciseName must not be blank' })`.
- Consistency note for review: the history query DTO uses `@IsNotEmpty()` for `exercise`/`muscleGroup`, so whitespace-only `exercise=%20` matches everything. The author may want `/\S/` there too.

### File List

- `src/shared/enums/error-code.enum.ts` (modified: `INVALID_CURSOR` removed)
- `src/shared/exceptions/domain.exception.ts` (modified: `INVALID_CURSOR` removed)
- `src/shared/validations/validation-exception.factory.ts` (modified)
- `src/shared/validations/is-on-or-before.validator.ts` (new)
- `src/workout/constants/workout.constant.ts` (modified)
- `src/workout/types/history-filter.type.ts` (new)
- `src/workout/types/get-history-params.type.ts` (new)
- `src/workout/types/history-page.type.ts` (new)
- `src/workout/services/workout.service.ts` (modified)
- `src/workout/repositories/workout-entry.repository.ts` (modified)
- `src/workout/repositories/workout-set.repository.ts` (modified)
- `src/workout/http/dto/workout-history-query.dto.ts` (new)
- `src/workout/http/dto/workout-history-response.dto.ts` (new)
- `src/workout/http/dto/workout-history-pagination-response.dto.ts` (new)
- `src/workout/http/dto/workout-set-response.dto.ts` (modified)
- `src/workout/http/mappers/workout-entry-response.mapper.ts` (modified)
- `src/workout/http/controllers/workout.controller.ts` (modified)
- `src/workout/tests/workout-history.e2e-spec.ts` (new)
- `_bmad-output/planning-artifacts/prd.md` (modified: pagination requirements)
- `_bmad-output/planning-artifacts/epics.md` (modified: pagination requirements and Story 3.1 ACs)
- `_bmad-output/planning-artifacts/architecture.md` (modified: pagination decision, item 10)

## Change Log

- 2026-12-02: Implemented Story 3.1: `GET /api/v1/users/:userId/workouts` with exercise/date/muscle-group filters, `?unit` display conversion and HMAC-signed keyset cursor pagination. Fixed pre-existing lint/e2e failures in `create-workout-entry.dto.ts` (author chose to restore `@Matches(/\S/)`).
- 2026-12-02: Author decision: replaced cursor pagination with page-number `OFFSET` pagination plus `total`/`totalPages` (benchmarked at 50k entries/user: within NFR1). Removed `HistoryCursorService`, `CURSOR_SECRET` and `INVALID_CURSOR`. Updated the story ACs/tasks/Dev Notes, PRD, epics and architecture to match.
- 2026-12-02: Rebased onto commit 5d7055d (`exerciseKey` dropped; `exerciseName` is now the normalized FK to `exercise.normalizedName`, so `exercise` is never null). History filters and metadata lookup now use `exerciseName`; e2e test seeds every logged name in the catalog and expects normalized names. The `create-workout-entry.dto.ts` change is dropped in favor of that commit's `@IsNotEmpty`.
- 2026-12-02: Author decision: removed `meta` from the history response (`unit` duplicated each set's `displayUnit`; `total: 0` already signals no match). Deleted `WorkoutHistoryMetaResponseDto`; FR18 reworded in PRD/epics.
