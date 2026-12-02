# Story 4.1: Personal records with date-range comparison

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a coach tracking a client's progress,
I want a client's personal records for an exercise (heaviest set, highest-volume set and best estimated 1RM, each with the date achieved), optionally compared between two periods,
so that I have objective evidence of whether the program is working.

## Acceptance Criteria

*Endpoint and response*

1. `GET /api/v1/users/:userId/personal-records` takes `exercise` (required) and `unit`, `from`, `to`, `compareFrom`, `compareTo` (optional). It returns `200 { data: { current: { range: { from, to }, records }, comparison? }, meta: { unit, message? } }`. `records` has `maxWeight`, `maxVolume` and `bestEstimated1RM`, each `{ value, unit, reps, weight, date, entryId }` or `null` (FR19, FR23). A missing range bound is `null`.
2. `exercise` is matched exactly after `normalizeExerciseName()`, so `" Bench PRESS "` finds "Bench Press". A missing `exercise` returns `400 VALIDATION_ERROR`.
3. ~~`PersonalRecordModule` imports `WorkoutModule` (for the exported `WorkoutSetRepository`) and `UnitModule`, with no circular imports. It does not import `ExerciseModule`: `normalizeExerciseName` is a plain function.~~ *(changed in review: the feature lives in `WorkoutModule`, which exports nothing.)*

*Calculation*

4. `WorkoutSetRepository.findPersonalRecordRows` runs one SQL query per range over `workout_entry ⋈ workout_set`, filtered by user, exercise and date range. The database returns only the top set for each metric (NFR5):
   - `maxWeight`: `weightKg` (FR20)
   - `maxVolume`: `reps × weightKg` (FR21)
   - `bestEstimated1RM`: `weightKg × (1 + reps / 30.0)` (FR22)
5. Ties go to the earliest set: `workoutDate ASC, id ASC` (FR25).
6. Sets are ranked on kg. With `100 kg × 5` and `225 lb × 5`, the `225 lb` set (102.06 kg) is the max weight (FR24).

*Range and comparison*

7. With `from` and/or `to`, only sets in that inclusive range count (FR26).
8. `from > to`, `compareFrom > compareTo` or an invalid date returns `400 INVALID_DATE_RANGE`, from validators on `PersonalRecordQueryDto`.
9. With `compareFrom` and `compareTo`, the response includes `comparison = { range, records, delta }`. `delta[metric] = { absolute: current − compare, percentage: (current − compare) / compare × 100 }`, with `absolute` in the response unit and both rounded to 2 dp (FR27).
10. `percentage` is `null` when the compare value is `null` or `0`. `absolute` is `null` when either side is `null`. When `current` is `null`, `percentage` is also `null`.
11. Only one of `compareFrom`/`compareTo` returns `400 VALIDATION_ERROR`. With neither, the `comparison` key is absent.

*Units*

12. `unit=lb` converts each record's `value` and `weight` from kg in `PersonalRecordResponseMapper`, rounded to 2 dp, with `unit: "lb"` and `meta.unit: "lb"` (FR28). Without `unit`, the response is in kg.
13. An unregistered `unit` returns `400 UNSUPPORTED_UNIT`.

*Empty ranges*

14. If a requested range has no sets (including an exercise the user never logged), the response is `200`, that range's three records are `null`, and `meta.message` says which range is empty (FR29).

*Tests and documentation*

15. `personal-record.service.spec.ts` covers deltas and percentages (including null and zero baselines) and the mapper's conversion and rounding (NFR26).
16. `personal-record.e2e-spec.ts` checks, on real Postgres: each formula, `reps = 1` (e1RM = weight × 31/30), `weight = 0`, ties, mixed units, one range, a two-range comparison, unit conversion, empty ranges and every error code above.
17. Swagger describes the query params, the response and the `400` envelope.
18. `npm run build`, `npm run lint`, `npm run typecheck` and `npm test` pass. Existing tests still pass unchanged.

## Tasks / Subtasks

- [x] **T1. Shared pieces** (AC 4, 12)
  - [x] Add `BASE_UNIT_CODE` to `unit-registry.constant.ts`.
  - [x] Add `PersonalRecordMetricEnum` in `src/workout/enums/`, and the filter and row types in `src/workout/types/`.
- [x] **T2. Repository** (AC 4–7): add `findPersonalRecordRows`. ~~Export `WorkoutSetRepository` from `WorkoutModule`.~~ *(removed in review)*
- [x] **T3. Service** (AC 2, 9–11, 14): `PersonalRecordService` and its types.
- [x] **T4. HTTP** (AC 1, 2, 8, 11–14, 17): query DTO, response DTOs, mapper, controller.
- [x] **T5. Module** (AC 3): ~~`PersonalRecordModule`, registered in `AppModule`~~ *(changed in review: registered in `WorkoutModule`)*.
- [x] **T6. Unit tests** (AC 15).
- [x] **T7. e2e tests** (AC 16).
- [x] **T8. Verify** (AC 17, 18)
  - [x] Build, lint, typecheck and all tests pass.
  - [x] `grep -rnE "'(kg|lb)'" src --include=*.ts | grep -vE '/tests/|unit-registry.constant'` prints nothing.
  - [x] `npm run migration:generate -- src/workout/migrations/check` reports no changes.
  - [x] Open `/api/docs`: six query params, the response schema and the `400` envelope are there.

## Dev Notes

### Scope (read first)

- **No database change and no migration.** The index `(userId, exerciseName, workoutDate)` already exists.
- **No catalog lookup.** An unknown exercise gives empty records, not an error (AC 14).
- **No new packages, env variables, cache or logging.**
- **Reuse:** `normalizeExerciseName`, `IsOnOrBefore`, `IsSupportedUnit`, `CALENDAR_DATE_PATTERN`, `NumericColumnTransformer`, `UserParamDto`, `UnitConversionService`. The `INVALID_DATE_RANGE` rule in `validation-exception.factory.ts` already exists.
- **Do not commit or push.** The author does that.
- Leave the author's uncommitted `CLAUDE.md` and `AI_WORKFLOW.md` alone.

### Five traps

These were checked on 2026-12-02 against PostgreSQL 18, TypeORM 0.3.20 and class-validator 0.14.1.

1. **The Epley formula breaks ties if you rank by it as written.** `150 kg × 10` and `100 kg × 30` both equal 200. Postgres computes the first as 199.9999…, because 10/30 can't be stored exactly, so the later set could win. Rank by `weightKg * (30 + reps)`, which is exact. Return `weightKg * (30 + reps) / 30.0` as the value. This is the same formula, rearranged.
2. **`ROW_NUMBER()` arrives as a string.** Compare with `'1'`, not `1`.
3. **Raw queries don't convert types.** Dates become JS `Date` objects, so use `to_char(…, 'YYYY-MM-DD')`. Numerics arrive as strings, so use `NumericColumnTransformer.from`.
4. **The metric enum can't live in `personal-record/`**, where the architecture puts it. `WorkoutSetRepository` needs it, and that would make the two modules import each other. It goes in `src/workout/enums/`. *(No longer an issue after review: there is one module.)*
5. **Decorators closest to the property report first.** Order decides the error code, so copy the DTO order below.

### Files

| File | Action |
|---|---|
| `src/unit/constants/unit-registry.constant.ts` | UPDATE: `BASE_UNIT_CODE` |
| `src/workout/enums/personal-record-metric.enum.ts` | NEW |
| `src/workout/types/personal-record-filter.type.ts`, `personal-record-row.type.ts` | NEW |
| `src/workout/repositories/workout-set.repository.ts` | UPDATE: `findPersonalRecordRows` |
| `src/workout/workout.module.ts` | UPDATE: ~~`exports: [WorkoutSetRepository]`~~ personal-record controller, service and mapper *(changed in review)* |
| ~~`src/app.module.ts`~~ | *(no change after review)* |
| ~~`src/personal-record/personal-record.module.ts`~~ | *(removed in review)* |
| `src/workout/types/*.type.ts` (6 types, see *Types*) | NEW (moved from `src/personal-record/` in review) |
| `src/workout/services/personal-record.service.ts` | NEW (moved from `src/personal-record/` in review) |
| `src/workout/http/controllers/personal-record.controller.ts` | NEW (moved from `src/personal-record/` in review) |
| `src/workout/http/dto/*.dto.ts` (see *DTOs*) | NEW (moved from `src/personal-record/` in review) |
| `src/workout/http/mappers/personal-record-response.mapper.ts` | NEW (moved from `src/personal-record/` in review) |
| `src/workout/tests/personal-record.service.spec.ts`, `personal-record.e2e-spec.ts` | NEW (moved from `src/personal-record/` in review) |

What must not change in the updated files:

- `WorkoutSetRepository`: `insertMany` and `findByEntryIds` stay as they are. Keep TypeORM's own constructor, because `withRepository` needs it.
- `WorkoutModule`: ~~only add `exports`~~ only add the personal-record controller, service and mapper *(changed in review)*.
- `unit-registry.constant.ts`: only add one line. `unit-registry-extension.spec.ts` replaces this file with a mock that lacks `BASE_UNIT_CODE`, so `UnitConversionService` and `IsSupportedUnit` must not use it.

### Types

```typescript
// src/unit/constants/unit-registry.constant.ts (add)
// The unit every weight is normalized to, and the default for responses that need one unit.
export const BASE_UNIT_CODE = 'kg';

// src/workout/enums/personal-record-metric.enum.ts: the values are the response keys
export enum PersonalRecordMetricEnum {
    MAX_WEIGHT = 'maxWeight',
    MAX_VOLUME = 'maxVolume',
    BEST_ESTIMATED_1RM = 'bestEstimated1RM'
}

// src/workout/types/
export type PersonalRecordFilterType = { userId: string; exerciseName: string; from?: string; to?: string };
export type PersonalRecordRowType = {
    metric: PersonalRecordMetricEnum;
    valueKg: number;
    reps: number;
    weightKg: number;
    date: string;
    entryId: string;
};

// src/workout/types/ (one file each)
export type GetPersonalRecordsParamsType = {
    userId: string;
    exercise: string;
    from?: string;
    to?: string;
    compareFrom?: string;
    compareTo?: string;
};
export type PersonalRecordSetType = Record<PersonalRecordMetricEnum, PersonalRecordRowType | null>;
export type PersonalRecordRangeType = { from?: string; to?: string; records: PersonalRecordSetType };
export type PersonalRecordDeltaType = { absoluteKg: number | null; percentage: number | null };
export type PersonalRecordComparisonType = PersonalRecordRangeType & {
    delta: Record<PersonalRecordMetricEnum, PersonalRecordDeltaType>;
};
export type PersonalRecordResultType = { current: PersonalRecordRangeType; comparison?: PersonalRecordComparisonType };
```

The architecture's `personal-record.type.ts` is dropped because `PersonalRecordRowType` already has the same fields.

### Repository

This query was run through TypeORM. Prettier will format it.

```typescript
// src/workout/repositories/workout-set.repository.ts
const PERSONAL_RECORD_SQL: Record<PersonalRecordMetricEnum, { value: string; rankBy: string }> = {
    [PersonalRecordMetricEnum.MAX_WEIGHT]: { value: 'set.weightKg', rankBy: 'set.weightKg' },
    [PersonalRecordMetricEnum.MAX_VOLUME]: { value: 'set.reps * set.weightKg', rankBy: 'set.reps * set.weightKg' },
    // Epley: weightKg * (1 + reps / 30). Ranked without the division, whose rounding would break ties.
    [PersonalRecordMetricEnum.BEST_ESTIMATED_1RM]: {
        value: 'set.weightKg * (30 + set.reps) / 30.0',
        rankBy: 'set.weightKg * (30 + set.reps)'
    }
};
const numericTransformer = new NumericColumnTransformer();

async findPersonalRecordRows(filter: PersonalRecordFilterType): Promise<PersonalRecordRowType[]> {
    const metrics = Object.values(PersonalRecordMetricEnum);
    const rows = await this.manager
        .createQueryBuilder()
        .select('ranked.*')
        .from((subQuery) => this.buildRankedSetsQuery(subQuery, filter), 'ranked')
        .where(metrics.map((metric) => `ranked."${metric}Rank" = 1`).join(' OR '))
        .getRawMany();

    // One set can win several metrics. pg returns ROW_NUMBER (bigint) as a string.
    return metrics.flatMap((metric) =>
        rows
            .filter((row) => row[`${metric}Rank`] === '1')
            .map((row) => ({
                metric,
                valueKg: numericTransformer.from(row[`${metric}Value`]) as number,
                reps: row.reps,
                weightKg: numericTransformer.from(row.weightKg) as number,
                date: row.date,
                entryId: row.entryId
            }))
    );
}

private buildRankedSetsQuery(
    subQuery: SelectQueryBuilder<any>,
    filter: PersonalRecordFilterType
): SelectQueryBuilder<any> {
    const query = subQuery
        .select('set.reps', 'reps')
        .addSelect('set.weightKg', 'weightKg')
        .addSelect('set.entryId', 'entryId')
        .addSelect(`to_char(entry.workoutDate, 'YYYY-MM-DD')`, 'date')
        .from(WorkoutSetEntity, 'set')
        .innerJoin('set.entry', 'entry')
        .where('entry.userId = :userId', { userId: filter.userId })
        .andWhere('entry.exerciseName = :exerciseName', { exerciseName: filter.exerciseName });

    Object.values(PersonalRecordMetricEnum).forEach((metric) => {
        const { value, rankBy } = PERSONAL_RECORD_SQL[metric];
        query
            .addSelect(value, `${metric}Value`)
            .addSelect(
                `ROW_NUMBER() OVER (ORDER BY ${rankBy} DESC, entry.workoutDate ASC, set.id ASC)`,
                `${metric}Rank`
            );
    });
    if (!isNil(filter.from)) {
        query.andWhere('entry.workoutDate >= :from', { from: filter.from });
    }
    if (!isNil(filter.to)) {
        query.andWhere('entry.workoutDate <= :to', { to: filter.to });
    }
    return query;
}
```

- The only values placed directly in the SQL text are fixed ones from our enum and map. All user input is a bound parameter.
- The tie-break `id` is the **set** id, because one entry can hold several tied sets. Set ids (`uuidv7`) follow insertion order.

**Speed**, 50,000 entries with 3 sets each, in local Docker:

| Case | Time |
|---|---|
| All-time records, 32 exercises | 28 ms |
| All-time records, 5 exercises | 104 ms |
| Two all-time ranges at once, 32 exercises | 60–150 ms |
| All 50,000 entries in **one** exercise, one range | 613 ms: over the 300 ms target |
| Same, two ranges at once | 740–890 ms after warm-up |

The last two cases are unrealistic, and Story 5.1 spreads its data over many exercises. Three `LIMIT 1` subqueries joined together were also tested: 385 ms in the worst case, but slower on normal data (64 ms against 28 ms).

### Service

```typescript
async getPersonalRecords(params: GetPersonalRecordsParamsType): Promise<PersonalRecordResultType> {
    const { userId, from, to, compareFrom, compareTo } = params;
    const exerciseName = normalizeExerciseName(params.exercise);
    const [current, compared] = await Promise.all([
        this.getRange({ userId, exerciseName, from, to }),
        isNil(compareFrom) ? undefined : this.getRange({ userId, exerciseName, from: compareFrom, to: compareTo })
    ]);
    if (isNil(compared)) {
        return { current };
    }
    return { current, comparison: { ...compared, delta: this.buildDelta(current.records, compared.records) } };
}
```

Private methods, below it in this order:

- `getRange(filter)`: call the repository, index the rows with `keyBy(rows, (row) => row.metric)`, and return `{ from, to, records }`. A metric with no row is `null`. List the three enum keys explicitly so TypeScript checks them.
- `buildDelta(current, compare)`: one `buildMetricDelta` call per metric.
- `buildMetricDelta(current: number | null, compare: number | null)`:
  - either side `null` → `{ absoluteKg: null, percentage: null }`
  - compare is `0` → `{ absoluteKg: current, percentage: null }`
  - otherwise → `{ absoluteKg: current - compare, percentage: ((current - compare) / compare) * 100 }`

The service works only in kg and never rounds. If any set exists in a range, all three records exist. If none does, all three are `null`.

### DTOs

```typescript
// personal-record-query.dto.ts (Swagger decorators omitted here; add them as in WorkoutHistoryQueryDto)
const dateRangeContext = { context: { errorCode: ErrorCodeEnum.INVALID_DATE_RANGE } };
const comparePairMessage = { message: 'compareFrom and compareTo must be supplied together' };
const isComparing = (query: PersonalRecordQueryDto) => !isNil(query.compareFrom) || !isNil(query.compareTo);

export class PersonalRecordQueryDto {
    @IsString()
    @IsNotEmpty()
    exercise!: string;

    @IsOptional()
    @IsSupportedUnit() // above @IsString(): see WorkoutHistoryQueryDto
    @IsString()
    unit: string = BASE_UNIT_CODE;

    // from and to: copy both, with their decorators, from WorkoutHistoryQueryDto

    @ValidateIf(isComparing)
    @IsOnOrBefore('compareTo', dateRangeContext)
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'compareFrom must be YYYY-MM-DD', ...dateRangeContext })
    @IsDefined(comparePairMessage) // closest to the property: a missing half reports VALIDATION_ERROR
    compareFrom?: string;

    @ValidateIf(isComparing)
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'compareTo must be YYYY-MM-DD', ...dateRangeContext })
    @IsDefined(comparePairMessage)
    compareTo?: string;
}
```

Checked results:

| Input | Code | Field in `details` |
|---|---|---|
| only `compareFrom` | `VALIDATION_ERROR` | `compareTo` |
| only `compareTo` | `VALIDATION_ERROR` | `compareFrom` |
| `compareFrom` after `compareTo` | `INVALID_DATE_RANGE` | `compareFrom` |
| `compareFrom=bad`, empty, or `0000-01-01`, with a valid `compareTo` | `INVALID_DATE_RANGE` | `compareFrom` |
| `compareTo=2026-02-30` | `INVALID_DATE_RANGE` | `compareTo` |
| neither, or both on the same day | valid | none |

Response DTOs, one class per file. All fields use `!` except the optional ones. Use `nullable: true` in Swagger for anything that can be `null`.

| Class | Fields |
|---|---|
| `PersonalRecordResponseDto` | `data`, `meta` |
| `PersonalRecordDataResponseDto` | `current`, `comparison?` |
| `PersonalRecordRangeResponseDto` | `range`, `records` |
| `PersonalRecordComparisonResponseDto` | extends the range DTO, plus `delta` |
| `PersonalRecordDateRangeResponseDto` | `from`, `to` (string or `null`) |
| `PersonalRecordSetResponseDto` | the three metrics (value DTO or `null`) |
| `PersonalRecordValueResponseDto` | `value`, `unit`, `reps`, `weight`, `date`, `entryId` |
| `PersonalRecordDeltaResponseDto` | the three metrics (delta value DTO) |
| `PersonalRecordDeltaValueResponseDto` | `absolute`, `percentage` (number or `null`) |
| `PersonalRecordMetaResponseDto` | `unit`, `message?` |

### Mapper, controller, module

- **Mapper** `toResponse(result, unit): PersonalRecordResponseDto` is the only place that converts or rounds.
  - `value` and `weight`: `round(unitConversionService.fromKg(kg, unit), 2)`. Deltas in kg convert the same way. A percentage is only rounded.
  - Deltas come from the unrounded kg values, so they can differ by 0.01 from subtracting the displayed numbers. This is expected.
  - Missing `from`/`to` becomes `null`. `comparison` and `message` are left out, not set to `null` or `undefined`.
  - `message` is one of these:
    - `No entries for this exercise in the current range.`
    - `No entries for this exercise in the comparison range.`
    - `No entries for this exercise in the current and comparison ranges.`
- **Controller**: `@Controller('users/:userId/personal-records')`, `@ApiTags('personal-records')`, with the same shape as `WorkoutController.list`. Split off `unit` before calling the service: `@Query() { unit, ...query }`.
- ~~**Module**: imports `WorkoutModule` and `UnitModule` only. The providers are the service and the mapper. Don't provide `WorkoutSetRepository` again.~~ *(changed in review: `WorkoutModule` registers the controller, service and mapper.)*

### Testing

Keep the suite tight. The author removed extra tests in earlier stories.

**Unit** (`personal-record.service.spec.ts`, fake repository, real `UnitConversionService`, two `describe` blocks):

- Service: normal delta up and down, compare `null`, current `null`, compare `0`, and no comparison. Also check that the name is normalized and the repository is called once per range.
- Mapper: lb conversion and rounding, including a negative delta, `null` records, all three messages, and no message or `comparison` key when not needed.

**e2e** (`personal-record.e2e-spec.ts`): follow `workout-history.e2e-spec.ts`: same `TestHelper` setup, `truncateAll()` before each test, insert catalog exercises yourself, and log sets through `POST`.

- Shape and formulas, with a different winning set for each metric. Another user's sets and another exercise must not count.
- `" Bench PRESS "` finds the same records.
- `reps = 1` → e1RM = weight × 31/30. `weight = 0` → every value is 0.
- Ties: the earliest date wins for each metric, even when it's logged **last**. Include `150 × 10` (earlier) against `100 × 30` (later) for e1RM. Also test tied sets on one date in two entries: the first entry logged wins.
- Mixed units: `100 kg × 5` and `225 lb × 5` → max weight 102.06 kg, or 225 with `unit=lb`.
- Range: both edges count, and `from` or `to` works alone.
- Comparison: both ranges, deltas and percentages, in kg and lb.
- Comparison against a zero-weight range → percentage `null`.
- Empty: current only, comparison only, both, and a never-logged exercise.
- Errors: every row of the checked-results table that has a code, plus a missing `exercise`, `from` after `to`, `unit=stn`, an unknown param and a non-UUID `userId`.

Before finishing, change the Epley `rankBy` to `set.weightKg * (1 + set.reps / 30.0)` and confirm the tie test fails. Then restore it.

### Coding rules that apply here (from CLAUDE.md)

- One type or enum per file, with `Type`/`Enum` suffixes. Classes carry their role as a suffix.
- lodash where it fits (`isNil`, `keyBy`, `round`), with arrow functions: `keyBy(rows, (row) => row.metric)`.
- Public methods first, private methods below the one that calls them.
- Booleans read as questions: `isComparing`.
- Query code only in repositories, and rounding only in mappers.
- Prettier: 4 spaces, 120 columns, single quotes, no trailing commas.

### Lessons from earlier stories

- 3.1: the author removed extra fields (`meta` on history). PR responses **keep** `meta: { unit, message? }`.
- 3.1: `IsOnOrBefore` was written to be used here as well. Use it for both date pairs.
- 2.2: `exerciseName` holds the normalized name and points at `exercise.normalizedName`. There is no `exerciseKey`.
- 2.2: the author uses `@IsNotEmpty()` for names. `exercise=%20` therefore passes and returns empty records.

### Differences from the architecture

- The metric enum lives in `src/workout/enums/` (trap 4).
- Personal records live in `WorkoutModule` *(changed in review; `architecture.md` and `epics.md` now match)*.
- `personal-record.type.ts` is dropped, and extra small types and Swagger DTOs are added.
- "Class-level validators" are property validators, as in 3.1.
- Epley is ranked by a rearranged, equal formula (trap 1).

### Questions for the author

Work can start without answers. Each has a default.

1. **Worst-case speed:** one exercise with all 50,000 entries takes 613 ms. Default: accept it and let Story 5.1 measure realistic data.
2. **Zero byte in `exercise`:** Postgres rejects `exercise=%00`, so this endpoint would return `500`. The history filter binds the same kind of input, so it probably does too. Default: leave both for a separate fix.

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 4.1]: acceptance criteria
- [Source: _bmad-output/planning-artifacts/architecture.md#Data Architecture]: PR query and indexes
- [Source: _bmad-output/planning-artifacts/architecture.md#Validation Issues Addressed]: item 4 (comparison), item 11 (`meta`)
- [Source: _bmad-output/planning-artifacts/architecture.md#Architectural Boundaries]: module rules
- [Source: _bmad-output/planning-artifacts/prd.md#Personal Records]: FR19–FR29, NFR2, NFR5, NFR26
- [Source: _bmad-output/implementation-artifacts/3-1-filtered-paginated-workout-history-in-any-unit.md]: validators, DTO order, e2e pattern
- [Source: src/workout/http/dto/workout-history-query.dto.ts]: DTO to copy from
- [Source: CLAUDE.md]: coding rules

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- Tests were written first and failed before the code existed.
- With the Epley `rankBy` changed to `set.weightKg * (1 + set.reps / 30.0)`, only the e1RM tie test failed. Restored afterwards.
- `npm test`: unit 45/45, e2e 74/75. The failure is `create-workout.e2e-spec.ts` › "reports every invalid field of one request". It also fails on a clean copy of HEAD (1f487ed), so this story did not cause it.
- Cause: commit `66980a2` replaced the blank-name check with `@IsNotEmpty()`, which accepts spaces. The author approved changing the test's name from `'  '` to `''`. Final `npm test`: unit 45/45, e2e 75/75.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created
- T1–T7 are done: 13 unit tests and 30 e2e tests for this story pass.
- T8: build, lint, typecheck, all tests, the unit-literal grep, the migration check and the Swagger JSON are clean. Exception to AC 18 ("existing tests unchanged"): one existing test input was changed, with the author's approval.
- Author's decision after implementation: personal records live in `WorkoutModule`, because they have no entities or repositories of their own. `PersonalRecordModule` was removed and its files moved to `src/workout/`. `WorkoutSetRepository` is no longer exported. This replaces AC 3 and T5; behaviour is unchanged.

### File List

- `src/unit/constants/unit-registry.constant.ts` (modified)
- `src/workout/repositories/workout-set.repository.ts` (modified)
- `src/workout/workout.module.ts` (modified)
- `src/workout/tests/create-workout.e2e-spec.ts` (modified)
- `src/workout/http/controllers/personal-record.controller.ts` (new)
- `src/workout/http/dto/personal-record-comparison-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-data-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-date-range-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-delta-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-delta-value-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-meta-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-query.dto.ts` (new)
- `src/workout/http/dto/personal-record-range-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-set-response.dto.ts` (new)
- `src/workout/http/dto/personal-record-value-response.dto.ts` (new)
- `src/workout/http/mappers/personal-record-response.mapper.ts` (new)
- `src/workout/services/personal-record.service.ts` (new)
- `src/workout/tests/personal-record.e2e-spec.ts` (new)
- `src/workout/tests/personal-record.service.spec.ts` (new)
- `src/workout/types/get-personal-records-params.type.ts` (new)
- `src/workout/types/personal-record-comparison.type.ts` (new)
- `src/workout/types/personal-record-delta.type.ts` (new)
- `src/workout/types/personal-record-range.type.ts` (new)
- `src/workout/types/personal-record-result.type.ts` (new)
- `src/workout/types/personal-record-set.type.ts` (new)
- `src/workout/enums/personal-record-metric.enum.ts` (new)
- `src/workout/types/personal-record-filter.type.ts` (new)
- `src/workout/types/personal-record-row.type.ts` (new)
- `_bmad-output/implementation-artifacts/4-1-personal-records-with-date-range-comparison.md` (modified)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (modified)

## Change Log

- 2026-12-02: Implemented the personal-records endpoint (T1–T7). T8 waits on an existing failing test.
- 2026-12-02: Fixed the failing existing test with the author's approval. All tests pass; moved to review.
- 2026-12-02: Moved personal records into `WorkoutModule` (author's decision, replaces AC 3 and T5). All tests pass.
- 2026-12-02: Updated `architecture.md`, `epics.md`, story 2-2 and `AI_WORKFLOW.md` to match.
