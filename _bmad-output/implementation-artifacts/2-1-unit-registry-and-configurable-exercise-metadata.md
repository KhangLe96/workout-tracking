# Story 2.1: Unit registry and configurable exercise metadata

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As an operator,
I want supported weight units defined in one registry and the exercise → muscle-group mapping stored as data in the database (seeded from data files on a fresh install),
so that I can add a unit or change a mapping without touching business logic.

## Acceptance Criteria

*Unit registry*

1. **Given** `UNIT_REGISTRY` (`{ kg: 1, lb: 0.45359237 }`) and `SUPPORTED_UNIT_CODES` in `src/unit/constants/unit-registry.constant.ts`, **when** `UnitConversionService` (`toKg`, `fromKg`, `isSupported`, `supportedCodes`) is used, **then** `toKg(100, 'lb')` returns `45.359237` and `fromKg(45.359237, 'lb')` round-trips to `100` within 0.001 kg (FR30, NFR11, NFR12).
2. The registry is the only place unit codes or factors appear. No `'kg' | 'lb'` literals exist anywhere else in `src/` except test files.
3. **Given** the `@IsSupportedUnit()` validator, which reads `SUPPORTED_UNIT_CODES`, **when** a value is not a registered code, **then** validation fails with a message that lists the supported units, e.g. `Unsupported unit 'stn'. Supported: kg, lb`. The failing detail carries code `UNSUPPORTED_UNIT`, so the existing `validationExceptionFactory` maps it.
4. **Given** the extensibility requirement (FR31, NFR19), **when** a unit test registers an extra unit (`stone: 6.35029318`) on a test copy of the registry, **then** conversion and validation accept it with no change to services, validators or DTOs.
5. Unit tests cover round-trips, precision, unknown units and the validator.

*Exercise metadata*

6. **Given** `normalizeExerciseName()` in `src/exercise/helpers/exercise-name.helper.ts`, **when** it normalizes ~~`"  Bench   PRESS "`, **then** it returns `"bench press"` (lowercase, trimmed, internal whitespace collapsed)~~ *(changed in 2-2 review)* `"  Bench PRESS "`, **then** it returns `"bench press"` (lowercase, trimmed; inner whitespace kept, so `"bench  press"` stays distinct). The helper is unit-tested (FR8).
7. **Given** `ExerciseEntity` (`id`, `name`, `normalizedName` with `UQ_exercise_normalizedName`), `MuscleGroupEntity` (`id`, `code` with `UQ_muscle_group_code`) and `ExerciseMuscleGroupEntity` (`exerciseId`, `muscleGroupId`, with FKs to both tables), **when** the migration is generated into `src/exercise/migrations/` with a kebab-case file name (`<ts>-create-exercise-and-muscle-group-tables.ts`), **then** it has the CLAUDE.md post-generation edits (no `name` property, a `schema` constant from `WORKOUT_DB_SCHEMA`, one clause per line) and explicit constraint names.
8. The e2e harness asserts that the migration ran on boot.
9. **Given** `src/scripts/data/muscle-groups.json` (lowercase snake_case codes) and `src/scripts/data/exercises.json`, where each exercise has a `name` and one or more muscle-group codes (FR32, FR33), **when** `npm run seed:exercises` runs against an empty catalog (`seedExercises` in `src/scripts/seed-exercises.ts`, one transaction), **then** every muscle group, exercise and mapping is stored. When `muscle_group` or `exercise` already has rows, the seed changes nothing and logs that it was skipped, so the database stays the source of truth for a future admin API or UI. All seeding code and data live in `src/scripts/`, so seeding can be removed without touching the exercise module.
10. ~~Editing a mapping in the JSON and re-seeding changes what `ExerciseService.resolveMetadata(keys)` returns, with no code change (NFR20).~~ *(changed in review)* `ExerciseService.resolveMetadata(keys)` reads the mapping from the database on every call, so changing the mapping rows changes what it returns with no code change (NFR20). The JSON files only fill an empty catalog.
11. The seed script imports both JSON files directly, and the build emits them to `dist/scripts/data/`.
12. **Given** `docker-compose.yml`, **when** the `api` service starts, **then** its command (`sh -c 'node dist/scripts/seed-exercises.js && exec node dist/main.js'`) runs the exercise seed and then the API, so metadata exists after `docker compose up` (FR49, exercise seed). Node stays PID 1's direct child, so `docker compose stop api` still exits with `143`.
13. `npm run build`, `npm run lint`, `npm run typecheck` and `npm test` pass (NFR22, FR52).

## Tasks / Subtasks

- [x] **T1. Unit module** (AC: 1, 2, 3, 4, 5)
  - [x] `src/unit/constants/unit-registry.constant.ts`: `UNIT_REGISTRY`, `SUPPORTED_UNIT_CODES`.
  - [x] `src/unit/services/unit-conversion.service.ts`: `UnitConversionService`.
  - [x] `src/unit/validators/is-supported-unit.validator.ts`: `@IsSupportedUnit()`.
  - [x] `src/unit/unit.module.ts`: provides and exports `UnitConversionService`.
  - [x] Tests: `unit-conversion.service.spec.ts`, `is-supported-unit.validator.spec.ts`, `unit-registry-extension.spec.ts`.
- [x] **T2. Exercise entities and helper** (AC: 6, 7)
  - [x] `src/exercise/helpers/exercise-name.helper.ts` + `exercise-name.helper.spec.ts`.
  - [x] `src/exercise/entities/exercise.entity.ts`, `muscle-group.entity.ts`, `exercise-muscle-group.entity.ts`.
- [x] **T3. Generate the migration** (AC: 7). See *Migration*. Generate it as `create-exercise-and-muscle-group-tables`, don't hand-write it, then apply the CLAUDE.md edits.
- [x] **T4. Repositories, service, module** (AC: 9, 10)
  - [x] `ExerciseRepository`, registered with `provideRepository(ExerciseRepository, ExerciseEntity)` (`src/shared/helpers/repository.helper.ts`). ~~`ExerciseMuscleGroupRepository`~~ *(removed in review)*
  - [x] `ExerciseService` (`resolveMetadata`; ~~`seed`~~ *(moved to the seed script in review)*), type `ExerciseMetadataType`.
  - [x] `ExerciseModule` (exports `ExerciseService`), imported by `AppModule`.
- [x] **T5. Data files and seed script** (AC: 9, 11)
  - [x] `src/scripts/data/muscle-groups.json`, `src/scripts/data/exercises.json`.
  - [x] `src/scripts/seed-exercises.ts` (`seedExercises`), `src/scripts/types/exercise-definition.type.ts` + `seed:exercises` npm script.
- [x] **T6. Docker command** (AC: 12): `docker-compose.yml` `api.command`.
- [x] **T7. e2e** (AC: 8, 10): `src/exercise/tests/exercise.e2e-spec.ts`. ~~`src/scripts/tests/seed-exercises.e2e-spec.ts`~~ *(removed in review; the seed is verified manually in T8)*
- [x] **T8. Verify** (AC: 2, 11, 12, 13)
  - [x] `npm run build && npm run lint && npm run typecheck && npm test` green.
  - [x] `ls dist/scripts/data/exercises.json dist/scripts/data/muscle-groups.json dist/scripts/seed-exercises.js` all exist.
  - [x] `grep -rnE "'(kg|lb)'" src --include=*.ts | grep -v /tests/` prints nothing. The registry keys are unquoted, so even `unit-registry.constant.ts` doesn't match.
  - [x] `npm run migration:generate -- src/exercise/migrations/check` against the migrated local DB reports **no changes**, which proves the entities and the migration agree. No file is created.
  - [x] `npm run seed:exercises` twice against the local DB: the first run seeds the catalog, the second logs `seed skipped`, and the row counts stay the same.
  - [x] `docker compose up --build -d` (~~`docker compose down -v`~~ not run: wiping the local volume was blocked; the fresh-DB path was checked by seeding a temporary database). Logs show the seed line and then the API start. `docker compose exec db psql -U postgres -d workout_tracking -c 'SELECT count(*) FROM workout.exercise'` is greater than 0. `GET /health` returns 200. `docker compose stop api` and then `docker inspect -f '{{.State.ExitCode}}'` gives `143`.

## Dev Notes

### Scope boundaries (read first)

- **No endpoints, no DTOs, no Swagger changes.** `@IsSupportedUnit()` is built and tested here, and Story 2.2 applies it to `CreateWorkoutSetDto`. `supportedCodes()` feeds Swagger enums in 2.2.
- **No `NumericColumnTransformer`.** No numeric column exists yet. It arrives with `workout_set` in 2.2.
- **No `workout_*` tables, no `WorkoutModule`.**
- **No new env vars, no new dependencies.**
- **Test scope stays tight** (see `AI_WORKFLOW.md`: the author removed most tests in 1-1). Write only the specs listed in *Testing*. No `exercise.service.spec.ts` with mocked repositories: the e2e covers `seed` and `resolveMetadata` against real Postgres.
- **Do not commit or push.** The author reviews and commits.

### Files

| File | Action |
|---|---|
| `src/unit/unit.module.ts` | NEW |
| `src/unit/constants/unit-registry.constant.ts` | NEW |
| `src/unit/services/unit-conversion.service.ts` | NEW |
| `src/unit/validators/is-supported-unit.validator.ts` | NEW |
| `src/unit/tests/unit-conversion.service.spec.ts` | NEW |
| `src/unit/tests/is-supported-unit.validator.spec.ts` | NEW |
| `src/unit/tests/unit-registry-extension.spec.ts` | NEW |
| `src/exercise/exercise.module.ts` | NEW |
| `src/exercise/entities/exercise.entity.ts` | NEW |
| `src/exercise/entities/muscle-group.entity.ts` | NEW |
| `src/exercise/entities/exercise-muscle-group.entity.ts` | NEW |
| `src/exercise/migrations/<ts>-create-exercise-and-muscle-group-tables.ts` | NEW (generated) |
| `src/exercise/repositories/exercise.repository.ts` | NEW |
| ~~`src/exercise/repositories/exercise-muscle-group.repository.ts`~~ | *(removed in review)* |
| `src/exercise/services/exercise.service.ts` | NEW |
| `src/exercise/helpers/exercise-name.helper.ts` | NEW |
| `src/scripts/types/exercise-definition.type.ts` | NEW (moved from `src/exercise/types/` in review) |
| `src/exercise/types/exercise-metadata.type.ts` | NEW |
| `src/scripts/data/exercises.json` | NEW (moved from `src/exercise/data/` in review) |
| `src/scripts/data/muscle-groups.json` | NEW |
| `src/exercise/tests/exercise-name.helper.spec.ts` | NEW |
| `src/exercise/tests/exercise.e2e-spec.ts` | NEW |
| `src/scripts/seed-exercises.ts` | NEW |
| `src/shared/helpers/repository.helper.ts` | NEW (`provideRepository`) |
| `src/app.module.ts` | UPDATE: add `ExerciseModule` to `imports` |
| `package.json` | UPDATE: add `seed:exercises` script |
| `docker-compose.yml` | UPDATE: add `api.command` |

`nest-cli.json` already has the `**/*.json` asset rule (`"include": "**/*.json"`), so leave it unchanged. Just verify that ~~`dist/exercise/data/exercises.json`~~ `dist/scripts/data/exercises.json` appears after `npm run build`.

### Current state of files being updated

- **`src/app.module.ts`**: `imports: [ConfigModule.forRoot({ isGlobal: true, validate }), throttlerConfig, typeOrmConfig, HealthModule]`, plus the `APP_GUARD` `ThrottlerGuard` and the `APP_FILTER` `AllExceptionsFilter`. Append `ExerciseModule` to `imports` and change nothing else. `UnitModule` is **not** added here. `WorkoutModule` imports it in 2.2, and nothing consumes it before then.
- **`package.json` scripts**: `typeorm` is `node --env-file-if-exists=.env -r ts-node/register -r tsconfig-paths/register ./node_modules/typeorm/cli.js -d src/shared/database/data-source.ts`. Add the seed script in the same style, placed after `migration:run`:
  `"seed:exercises": "node --env-file-if-exists=.env -r ts-node/register -r tsconfig-paths/register src/scripts/seed-exercises.ts"`
- **`docker-compose.yml`** `api` has `init: true`, `stop_grace_period: 30s` and no `command` (the Dockerfile `CMD ["node", "dist/main.js"]` runs). Add:
  ```yaml
      command: ['sh', '-c', 'node dist/scripts/seed-exercises.js && exec node dist/main.js']
  ```
  **`exec` is mandatory** (Story 1.3 forward note): with `init: true`, docker-init forwards SIGTERM only to its direct child. Without `exec`, `sh` keeps that slot, swallows the signal, and the container is SIGKILLed after 30 s (exit `137`), which breaks Story 1.3 AC 4. If the seed fails, `&&` stops the API from starting, which is intended. Leave the Dockerfile unchanged: `dist/scripts/` and `dist/exercise/data/` are already inside the copied `dist`.
- **Must keep working**: `health.e2e-spec.ts` (including its "migrations table exists" test), `DatabaseTestHelper.truncateAll()` (which now also truncates `exercise` and `exercise_muscle_group`, since it reads entity metadata), and `start:dev` against a local DB.

### Codebase facts that drive the design

- Path alias: `~*` → `src/*`, so imports look like `~unit/...`, `~exercise/...`, `~shared/...`. Nest build rewrites the aliases to relative paths in `dist/`.
- Validation code lives in `src/shared/validations/` (plural). The folder was renamed in the 1-1 review.
- `validationExceptionFactory` (`src/shared/validations/validation-exception.factory.ts`) reads a detail's code from `error.contexts[constraintName].errorCode`, falls back to `PAYLOAD_TOO_LARGE` for `arrayMaxSize`, and uses `VALIDATION_ERROR` otherwise. It sets the top-level code to `UNSUPPORTED_UNIT` only when **every** detail has that code. **So `@IsSupportedUnit()` must set `context: { errorCode: ErrorCodeEnum.UNSUPPORTED_UNIT }`.** No change to the factory is needed.
- `getDataSourceOptions()` loads entities by `**/*.entity${ext}` and migrations by `**/migrations/*${ext}` with `migrationsRun: true`, so registration is automatic. This is the **first real migration**, so it is also the first proof that glob loading of `.ts` migrations works under ts-jest. AC 8's assertion covers that. If it fails, the architecture fallback is explicit entity and migration lists in `data-source-options.ts`. Report to the author before switching.
- `typeOrmConfig` runs `CREATE SCHEMA IF NOT EXISTS` before migrations. The TypeORM CLI (`data-source.ts`) does **not**, so boot the app (or run e2e) once on a brand-new DB before using the CLI.
- e2e: `--runInBand`. All suites share one Testcontainers Postgres. `e2e-env.setup.ts` sets `WORKOUT_DB_SCHEMA=workout` and `LOG_LEVEL=silent`.

### Unit registry

```typescript
// src/unit/constants/unit-registry.constant.ts
// Factor to kilograms. Adding a unit = one entry here + its tests (NFR19).
export const UNIT_REGISTRY: Readonly<Record<string, number>> = {
    kg: 1,
    lb: 0.45359237
};

export const SUPPORTED_UNIT_CODES: readonly string[] = Object.keys(UNIT_REGISTRY);
```

- `LB_TO_KG` (named in the architecture's constants example) is **not** needed. The factor lives only in the registry.
- Unit codes are typed as `string`. Don't derive a `'kg' | 'lb'` union type, because that would put the literals into signatures and DTOs.

```typescript
// src/unit/services/unit-conversion.service.ts
@Injectable()
export class UnitConversionService {
    toKg(weight: number, unit: string): number {
        return weight * this.getFactor(unit);
    }

    fromKg(weightKg: number, unit: string): number {
        return weightKg / this.getFactor(unit);
    }

    isSupported(unit: string): boolean {
        return SUPPORTED_UNIT_CODES.includes(unit);
    }

    supportedCodes(): string[] {
        return [...SUPPORTED_UNIT_CODES];
    }

    private getFactor(unit: string): number {
        if (!this.isSupported(unit)) {
            throw new Error(`Unsupported unit '${unit}'`);
        }
        return UNIT_REGISTRY[unit];
    }
}
```

- **Membership check:** use `SUPPORTED_UNIT_CODES.includes(unit)`, never `unit in UNIT_REGISTRY` or `UNIT_REGISTRY[unit] !== undefined`. Both of those accept `'constructor'` and `'toString'` (inherited from `Object.prototype`), and the second also returns a function for them.
- `getFactor` throws a plain `Error` because an unsupported unit reaching the service is a programming error (DTOs validate first). It becomes `500` through the filter. Without the guard, `NaN` would be stored silently, and Postgres `numeric` accepts `'NaN'`.
- **No rounding** in the service. Rounding to 2 dp happens only in response mappers (architecture). `100 * 0.45359237` is `45.359237000000004` in IEEE-754, so tests use `toBeCloseTo(45.359237, 6)` and not `toBe`.

```typescript
// src/unit/validators/is-supported-unit.validator.ts
export function IsSupportedUnit(validationOptions?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isSupportedUnit',
            validator: {
                validate: (value: unknown) => typeof value === 'string' && SUPPORTED_UNIT_CODES.includes(value),
                defaultMessage: ({ value }: ValidationArguments) =>
                    `Unsupported unit '${value}'. Supported: ${SUPPORTED_UNIT_CODES.join(', ')}`
            }
        },
        { ...validationOptions, context: { errorCode: ErrorCodeEnum.UNSUPPORTED_UNIT, ...validationOptions?.context } }
    );
}
```

- `ValidateBy`, `ValidationOptions` and `ValidationArguments` are exported by `class-validator` 0.14.1. A standalone decorator function needs no `Injectable` or `ValidatorConstraint` class.
- It reads `SUPPORTED_UNIT_CODES` directly (AC 3), not through `UnitConversionService`: class-validator decorators run outside Nest DI.
- Missing or non-string `unit` handling (whether it reports `VALIDATION_ERROR` or `UNSUPPORTED_UNIT`) is a DTO concern for 2.2. Don't add `@IsString()` logic here.

```typescript
// src/unit/unit.module.ts
@Module({ providers: [UnitConversionService], exports: [UnitConversionService] })
export class UnitModule {}
```

### Exercise name helper

```typescript
// src/exercise/helpers/exercise-name.helper.ts
// The single rule for exercise identity: logging, PR lookup, history filter and seed all use it.
export function normalizeExerciseName(name: string): string {
    return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
```

It lives in a helper file (not private) because it is reused across modules (workout, personal-record, exercise), as CLAUDE.md allows.

### Entities

> **Changed in review:** a `muscle_group` table was added (`MuscleGroupEntity`: uuidv7 `id` PK + `code` with `UQ_muscle_group_code`). `ExerciseMuscleGroupEntity` uses `muscleGroupId` (uuid, FK `FK_exercise_muscle_group_muscleGroupId`, no cascade) instead of `muscleGroup varchar`, with PK `PK_exercise_muscle_group_exerciseId_muscleGroupId`. See `src/exercise/entities/`.

```typescript
// src/exercise/entities/exercise.entity.ts
@Entity('exercise')
@Unique('UQ_exercise_normalizedName', ['normalizedName'])
export class ExerciseEntity {
    @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()', primaryKeyConstraintName: 'PK_exercise_id' })
    id!: string;

    @Column({ type: 'varchar' })
    name!: string;

    @Column({ type: 'varchar' })
    normalizedName!: string;

    @OneToMany(() => ExerciseMuscleGroupEntity, (muscleGroup) => muscleGroup.exercise)
    muscleGroups!: ExerciseMuscleGroupEntity[];
}
```

```typescript
// src/exercise/entities/exercise-muscle-group.entity.ts
@Entity('exercise_muscle_group')
export class ExerciseMuscleGroupEntity {
    @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'PK_exercise_muscle_group_exerciseId_muscleGroup' })
    exerciseId!: string;

    @PrimaryColumn({ type: 'varchar', primaryKeyConstraintName: 'PK_exercise_muscle_group_exerciseId_muscleGroup' })
    muscleGroup!: string;

    @ManyToOne(() => ExerciseEntity, (exercise) => exercise.muscleGroups, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'exerciseId', foreignKeyConstraintName: 'FK_exercise_muscle_group_exerciseId' })
    exercise!: ExerciseEntity;
}
```

- **UUID v7 PK:** use `@PrimaryColumn` with `default: () => 'uuidv7()'` (native in PG 18), **not** `@PrimaryGeneratedColumn('uuid')`. The latter emits `uuid_generate_v4()` and may try to create the `uuid-ossp` extension. TypeORM still returns the generated `id` after insert, because `getInsertionReturningColumns()` includes every column with a `default`.
- **Composite PK `(exerciseId, muscleGroup)`** blocks duplicate pairs at the DB level and needs no surrogate id. Both `@PrimaryColumn`s must share the same `primaryKeyConstraintName`.
- An FK is generated only from a relation, which is why `@ManyToOne` + `@JoinColumn` exist. `ON DELETE CASCADE` keeps the data consistent if an exercise row is ever removed manually.
- ~~There is **no FK between `workout_entry` and `exercise`** (architecture: joined on `exerciseKey = normalizedName`, so mapping changes apply retroactively and unknown exercises still log). Don't add a relation to any workout entity.~~ *(changed in 2-2 review)* `workout_entry.exerciseName` (the normalized name) is an FK to `exercise.normalizedName`, so unknown exercises are rejected (FR7) and a catalog exercise with workouts cannot be deleted.
- `strict: true` with no `strictPropertyInitialization` opt-out means entity fields need `!`.
- No `createdAt`/`updatedAt` columns: they are not in the spec.
- There is no muscle-group index yet. The table is tiny. Story 3.1 decides whether the history filter needs one.

### Migration

> **Changed in review:** the migration is `src/exercise/migrations/<ts>-create-exercise-and-muscle-group-tables.ts`, generated with a kebab-case name (`npm run migration:generate -- src/exercise/migrations/create-exercise-and-muscle-group-tables`). The class name stays PascalCase. TypeORM 0.3.20 ignores the `@Unique` name when it adds a single-column unique to an *existing* table (it emits `UQ_<hash>`), so `UQ_muscle_group_code` was added by regenerating the `CREATE TABLE` migration.

1. Make sure a local DB is up with the `workout` schema: `docker compose up -d db` (use `DB_PORT` from `.env`, the author's may be `55432`), then boot once with `npm run start:dev` and stop it. Or reuse the volume from Story 1.3, where the schema already exists.
2. `npm run migration:generate -- src/exercise/migrations/CreateExerciseTables` creates `src/exercise/migrations/<timestamp>-CreateExerciseTables.ts` with class `CreateExerciseTables<timestamp>`.
3. Apply the CLAUDE.md post-generation edits:
   - Remove the `name = 'CreateExerciseTables<ts>'` property.
   - Add `const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';` at the top of the file, and replace every `"workout"."…"` with `${schema}."…"` in `up` **and** `down`. This includes the FK's `REFERENCES` target.
   - Reformat each SQL statement to one clause or column per line (CLAUDE.md example).
4. Check the result. It should contain `PK_exercise_id`, `UQ_exercise_normalizedName`, `PK_exercise_muscle_group_exerciseId_muscleGroup`, `FK_exercise_muscle_group_exerciseId`, and `DEFAULT uuidv7()`. Nothing should be auto-named (`PK_3f4…`). If it is, fix the entity decorator and regenerate. Don't rename by hand.
5. `npm run migration:run`, then generate again (T8): it must report no changes.

Expected shape (illustrative only, so don't paste it as the migration):

```typescript
const schema = process.env.WORKOUT_DB_SCHEMA || 'workout';

export class CreateExerciseTables1764000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE ${schema}."exercise" (
                "id" uuid NOT NULL DEFAULT uuidv7(),
                "name" character varying NOT NULL,
                "normalizedName" character varying NOT NULL,
                CONSTRAINT "UQ_exercise_normalizedName" UNIQUE ("normalizedName"),
                CONSTRAINT "PK_exercise_id" PRIMARY KEY ("id")
            )
        `);
        // exercise_muscle_group table, then the FK
    }
    // down: drop FK, then tables, in reverse order
}
```

Migrations read `process.env` directly. The architecture allows exactly this case.

### Repository provider shape (deviation from the architecture, required)

> **Changed in review:** the factory providers are written as one line each with the shared helper `provideRepository(RepositoryClass, EntityClass)` from `src/shared/helpers/repository.helper.ts`. ~~`ExerciseMuscleGroupRepository`~~ and ~~`ExerciseRepository.upsertByNormalizedName`~~ were *(removed in review)* because only the seed used them.

The architecture's repository shape, `constructor(dataSource: DataSource) { super(Entity, dataSource.createEntityManager()); }`, **breaks inside transactions**. TypeORM 0.3.20 `EntityManager.withRepository()` (`node_modules/typeorm/entity-manager/EntityManager.js:783`) rebuilds the repository as `new repository.constructor(repository.target, manager)`. That passes the **entity class** where the overridden constructor expects a `DataSource`, so it crashes with `createEntityManager is not a function`. `ExerciseService.seed` is the first code to call `withRepository`, so this story hits the problem first.

Fix: **don't override the constructor.** Keep `Repository`'s native `(target, manager, queryRunner?)` signature and build the instance with a factory provider:

```typescript
// src/exercise/repositories/exercise.repository.ts
export class ExerciseRepository extends Repository<ExerciseEntity> {
    async upsertByNormalizedName(exercises: Pick<ExerciseEntity, 'name' | 'normalizedName'>[]): Promise<ExerciseEntity[]> {
        await this.upsert(exercises, ['normalizedName']);
        return this.findBy({ normalizedName: In(exercises.map((exercise) => exercise.normalizedName)) });
    }

    findByNormalizedNames(normalizedNames: string[]): Promise<ExerciseEntity[]> {
        return this.find({ where: { normalizedName: In(normalizedNames) }, relations: { muscleGroups: true } });
    }
}

// src/exercise/exercise.module.ts
@Module({
    providers: [
        {
            provide: ExerciseRepository,
            useFactory: (dataSource: DataSource) => new ExerciseRepository(ExerciseEntity, dataSource.manager),
            inject: [DataSource]
        },
        {
            provide: ExerciseMuscleGroupRepository,
            useFactory: (dataSource: DataSource) =>
                new ExerciseMuscleGroupRepository(ExerciseMuscleGroupEntity, dataSource.manager),
            inject: [DataSource]
        },
        ExerciseService
    ],
    exports: [ExerciseService]
})
export class ExerciseModule {}
```

- Services inject by class (`private readonly exerciseRepository: ExerciseRepository`), so service code is unaffected.
- Story 2.2's workout repositories must use the same shape. Record that in Completion Notes, and mention it to the author as an architecture doc update ("Repository Shape" section).
- `upsert` → `INSERT … ON CONFLICT ("normalizedName") DO UPDATE SET "name" = EXCLUDED."name"`. Updating `name` lets a casing or spacing fix in the JSON reach the DB. Two exercises in one upsert with the same `normalizedName` would make Postgres fail with *ON CONFLICT DO UPDATE command cannot affect row a second time*. The e2e seeds the real `exercises.json`, which catches that kind of data error.
- Using `findBy` after `upsert` (one extra query) avoids relying on `InsertResult.identifiers` for conflict-updated rows.

```typescript
// src/exercise/repositories/exercise-muscle-group.repository.ts
export class ExerciseMuscleGroupRepository extends Repository<ExerciseMuscleGroupEntity> {
    async replaceForExercise(exerciseId: string, muscleGroups: string[]): Promise<void> {
        await this.delete({ exerciseId });
        await this.insert(muscleGroups.map((muscleGroup) => ({ exerciseId, muscleGroup })));
    }
}
```

The repositories have no `QueryBuilder`. The built-in methods cover everything here (CLAUDE.md: prefer repository methods).

### Service

> **Changed in review:** ~~`ExerciseService.seed`~~ *(removed in review)*. Seeding lives only in `src/scripts/seed-exercises.ts` (`seedExercises(dataSource, muscleGroupCodes, exercises)`), which inserts into an empty catalog through the transaction's `EntityManager` and does nothing when the catalog has rows. `ExerciseService` has only `resolveMetadata`, which reads `exercise.muscleGroups.muscleGroup.code`.

```typescript
// src/exercise/services/exercise.service.ts
@Injectable()
export class ExerciseService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly exerciseRepository: ExerciseRepository,
        private readonly exerciseMuscleGroupRepository: ExerciseMuscleGroupRepository
    ) {}

    async seed(definitions: ExerciseDefinitionType[]): Promise<void> {
        await this.dataSource.transaction(async (manager) => {
            const exerciseRepository = manager.withRepository(this.exerciseRepository);
            const exerciseMuscleGroupRepository = manager.withRepository(this.exerciseMuscleGroupRepository);

            const exercises = await exerciseRepository.upsertByNormalizedName(
                definitions.map((definition) => ({ name: definition.name, normalizedName: normalizeExerciseName(definition.name) }))
            );
            const muscleGroupsByKey = new Map(definitions.map((definition) => [normalizeExerciseName(definition.name), definition.muscleGroups]));
            for (const exercise of exercises) {
                await exerciseMuscleGroupRepository.replaceForExercise(exercise.id, muscleGroupsByKey.get(exercise.normalizedName) ?? []);
            }
        });
    }

    async resolveMetadata(exerciseKeys: string[]): Promise<Map<string, ExerciseMetadataType>> {
        if (isEmpty(exerciseKeys)) {
            return new Map();
        }
        const exercises = await this.exerciseRepository.findByNormalizedNames(uniq(exerciseKeys));
        return new Map(
            exercises.map((exercise) => [
                exercise.normalizedName,
                { name: exercise.name, muscleGroups: sortBy(exercise.muscleGroups.map((group) => group.muscleGroup)) }
            ])
        );
    }
}
```

This sketch shows behavior and layering. Format it with Prettier (120 cols) and keep the names.

- **Transaction rule:** inside the callback, use only the `withRepository`-bound instances. Calling `this.exerciseRepository` there would write outside the transaction.
- The `for..of` loop does sequential `await`s, which CLAUDE.md allows for side-effecting iteration.
- `resolveMetadata` takes **already-normalized names** ~~, because callers (2.2, 3.1) hold `exerciseKey`~~ *(changed in 2-2 review: the parameter is `normalizedNames`; callers hold the normalized `exerciseName`)*. It returns a `Map` keyed by `normalizedName`. Unknown names are simply absent ~~, and the caller maps them to `exercise: null` (FR7)~~ *(changed in 2-2 review: `WorkoutService.logWorkout` rejects them with `400`)*. Sorting muscle groups makes the response order deterministic.
- `isEmpty` guards `In([])`, which saves a query for an empty input. lodash `uniq`, `sortBy` and `isEmpty` follow CLAUDE.md's prefer-lodash rule.
- Exercises removed from `exercises.json` are **not** deleted from the DB. Nothing requires it, and deleting would cascade their mappings away from already-logged history. Mention this in Completion Notes as a known behavior.
- `ExerciseService` has no `process.env`, no SQL and no HTTP types (NFR21).

### Types

> **Changed in review:** `ExerciseDefinitionType` is only used by the seed, so it moved to `src/scripts/types/exercise-definition.type.ts`.

```typescript
// src/exercise/types/exercise-definition.type.ts
export type ExerciseDefinitionType = {
    name: string;
    muscleGroups: string[];
};

// src/exercise/types/exercise-metadata.type.ts
export type ExerciseMetadataType = {
    name: string;
    muscleGroups: string[];
};
```

Both shapes are the same today, but each has a different role (seed input vs. resolved output, which 2.2 maps to the response `exercise` field). The architecture lists both. Keep one type per file, as CLAUDE.md requires.

### Data file

> **Changed in review:** the data lives in `src/scripts/data/`: `muscle-groups.json` (array of codes) and `exercises.json` (same shape as below). The files only seed an empty catalog. After that the database is the source of truth.

`src/exercise/data/exercises.json` is an array of `{ "name": "...", "muscleGroups": ["..."] }`. Write about 20–30 common lifts, and make sure it includes the PRD journey names: **Bench Press, Overhead Press, Dumbbell Shoulder Press, Push Press** (each mapped to `shoulders` among others, for the Story 3.1 `muscleGroup=shoulders` + `exercise=press` scenario). Also include Squat, Deadlift, Barbell Row, Pull Up and similar lifts. Don't include **Landmine Press**: the PRD's Journey 3 uses it as the operator's add-a-mapping example, which the README demonstrates later.

- Use muscle-group vocabulary in lowercase snake_case: `chest`, `shoulders`, `triceps`, `biceps`, `forearms`, `upper_back`, `lats`, `traps`, `lower_back`, `core`, `quadriceps`, `hamstrings`, `glutes`, `calves`.
- Each exercise has ≥ 1 muscle group, names are unique after normalization, and no group repeats within an exercise.
- Format: 4-space indent, matching `.prettierrc` (Prettier ignores JSON with the current `format` script, so format it by hand).

### Seed script

> **Changed in review:** the JSON files are imported directly (`import exercises from './data/exercises.json'`, a relative path so the build output resolves) instead of read with `readFileSync`. The script exports `seedExercises` and runs `bootstrap()` only under `require.main === module`.

```typescript
// src/scripts/seed-exercises.ts
async function bootstrap(): Promise<void> {
    const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
    app.useLogger(createWinstonLogger(app.get<ConfigService<EnvironmentVariablesValidation, true>>(ConfigService)));

    const definitions: ExerciseDefinitionType[] = JSON.parse(
        readFileSync(join(__dirname, '..', 'exercise', 'data', 'exercises.json'), 'utf8')
    );
    await app.get(ExerciseService).seed(definitions);
    new Logger('SeedExercises').log({ message: 'Exercises seeded', exerciseCount: definitions.length });

    await app.close();
}

bootstrap();
```

- `createApplicationContext(AppModule)` initializes TypeORM through `typeOrmConfig`, which creates the schema and **runs pending migrations**. So in Docker, the seed (which runs first) is what migrates a fresh DB, and `main.js` then finds nothing to run.
- **Read the file with `readFileSync` + `__dirname`. Don't `import` the JSON with `~`.** Nest's path-alias rewrite only resolves `.ts`/`.js` targets, so a `~exercise/data/exercises.json` import would stay unresolved in `dist/`. `__dirname` is `src/scripts` under ts-node and `dist/scripts` when built, and both resolve to the right `exercise/data/exercises.json`. This is why the `nest-cli.json` asset rule matters (AC 11).
- No `try/catch`. An unhandled rejection exits Node with code 1, which makes the compose `&&` keep the API down, as intended.
- Logging: use structured fields (architecture *Logging Patterns*). Don't use `console.*`.

### Testing

> **Changed in review:** `exercise.e2e-spec.ts` covers the migration on boot and `resolveMetadata` with directly inserted rows. The seed e2e (`src/scripts/tests/seed-exercises.e2e-spec.ts`) was *(removed in review)*, so the seed has no automated test.

**Unit (`npm run test:unit`, no DB)**

- `src/unit/tests/unit-conversion.service.spec.ts` (`new UnitConversionService()`, no Nest module needed):
  - `toKg(100, 'lb')` ≈ `45.359237` (`toBeCloseTo(…, 6)`). `toKg(100, 'kg')` = `100`.
  - Round-trip: `fromKg(toKg(w, 'lb'), 'lb')` is within 0.001 of `w` for a few values (`0`, `1`, `100`, `225`, `999.999`).
  - `isSupported('kg')`/`('lb')` true. `('stn')`, `('KG')` and `('constructor')` false.
  - `supportedCodes()` equals `['kg', 'lb']`.
  - `toKg(1, 'stn')` throws.
- `src/unit/tests/is-supported-unit.validator.spec.ts`: a tiny class inside the spec with `@IsSupportedUnit() unit!: string`, checked with `validateSync(plainToInstance(...))`:
  - `kg` and `lb` give no errors.
  - `stn` gives an error whose message equals `Unsupported unit 'stn'. Supported: kg, lb`, and `error.contexts.isSupportedUnit.errorCode === ErrorCodeEnum.UNSUPPORTED_UNIT`.
  - `validationExceptionFactory(errors)` returns a `DomainException` with `code === UNSUPPORTED_UNIT` and the detail field `unit`. This test proves the wiring 2.2 depends on.
- `src/unit/tests/unit-registry-extension.spec.ts` (AC 4): a separate file, because `jest.mock` is hoisted per file.
  ```typescript
  jest.mock('~unit/constants/unit-registry.constant', () => {
      const registry = { ...jest.requireActual('~unit/constants/unit-registry.constant').UNIT_REGISTRY, stone: 6.35029318 };
      return { UNIT_REGISTRY: registry, SUPPORTED_UNIT_CODES: Object.keys(registry) };
  });
  ```
  Then assert `toKg(1, 'stone')` ≈ `6.35029318`, a stone round-trip, `isSupported('stone')`, and that `@IsSupportedUnit()` accepts `stone` and lists `kg, lb, stone` in the message for a bad value. The service and validator are imported unchanged, which proves that the registry is the only edit point. `moduleNameMapper` applies to `jest.mock` paths.
- `src/exercise/tests/exercise-name.helper.spec.ts`: ~~`"  Bench   PRESS "` → `"bench press"`. Tabs and newlines collapse to a single space.~~ *(changed in 2-2 review)* `"  Bench PRESS "` → `"bench press"`; `"Bench  Press"` → `"bench  press"` (inner whitespace kept). An already-normalized value is unchanged.

**e2e (`npm run test:e2e`, real Postgres): `src/exercise/tests/exercise.e2e-spec.ts`**

Use the existing pattern (`TestHelper.initialize()` in `beforeAll`, `testHelper.getTestHelperModule(DatabaseTestHelper).truncateAll()` in `beforeEach`, `close()` in `afterAll`), and get `ExerciseService` through `testHelper.getService(ExerciseService)`.

- Migration ran on boot (AC 8): `SELECT name FROM workout.migrations` contains a row matching `/^CreateExerciseTables\d+$/`.
- Seed stores everything (AC 9): seed a small inline fixture, e.g. `[{ name: 'Bench Press', muscleGroups: ['chest', 'triceps', 'shoulders'] }, { name: 'Squat', muscleGroups: ['quadriceps', 'glutes'] }]`. Then `resolveMetadata(['bench press', 'squat', 'unknown'])` returns 2 keys with sorted groups, and `unknown` is absent.
- Idempotent (AC 9): seed the same fixture twice. Row counts in `exercise` and `exercise_muscle_group` are unchanged, and the `exercise.id` values are unchanged too (upsert, not delete-and-reinsert).
- Mapping change (AC 10): re-seed with Bench Press mapped to `['chest']` only. `resolveMetadata(['bench press'])` returns `['chest']`.
- Real data file: seed the parsed `src/exercise/data/exercises.json` (read with `readFileSync`, as the script does). It succeeds, and the `exercise` count equals the file's length. This catches duplicate names after normalization.
- Raw `dataSource.query` for counts is fine **in tests** (the health e2e already does it). The no-SQL rule applies to services.

Not tested: the seed script process itself (covered by the T8 manual checks and Docker), and the `toKg` precision at storage time (2.2).

### Coding rules that bite here (CLAUDE.md, binding)

- One type per file, `…Type` suffix. Class suffixes: `…Entity`, `…Repository`, `…Service`, `…Module`.
- lodash arrow iteratees: `sortBy(groups)` on strings needs no iteratee. Anywhere an iteratee is needed, use an arrow, never `'prop'`.
- Prefer `.map`/`.reduce` for building values. Keep `for..of` only for the sequential awaits in `seed`.
- Caller-first method order: public methods first, private `getFactor` last.
- Booleans: `isSupported`.
- No `process.env` outside `src/shared/config`, `src/shared/validations` (env), `src/shared/database` and migration `schema` constants.
- Prettier: 4 spaces, 120 cols, single quotes, no trailing commas. Run `npm run lint`.

### Forward notes for Story 2.2 (don't implement now)

> **Changed in review:** workout repositories register with `provideRepository(...)`. Suites that need exercise metadata insert their own fixture rows (`muscle_group`, `exercise`, `exercise_muscle_group`) after truncating, because `ExerciseService.seed` no longer exists.

- The architecture says the e2e harness has "exercises seeded", but `truncateAll()` wipes the exercise tables in every suite's `beforeAll`/`beforeEach`. Suites that need metadata (2.2 `create-workout.e2e-spec.ts`, 3.1) must seed their own fixture through `ExerciseService.seed` after truncating. Don't change `DatabaseTestHelper` in this story.
- Workout repositories use the factory-provider shape above.
- `CreateWorkoutSetDto.unit` uses `@IsSupportedUnit()`. Swagger `enum: SUPPORTED_UNIT_CODES`.

### Previous story intelligence (1.3, 1.2)

- 1.3 added `init: true` + exec-form CMD to get exit `143`, and its forward note says to keep `exec` when adding the seed. That is covered above.
- 1.3: the runtime image uses `npm ci --omit=dev --omit=optional`. `ts-node` and `typescript` are absent, so the container must run `dist/scripts/seed-exercises.js`, never the `npm run seed:exercises` (ts-node) script.
- 1.2: the author's local port 5432 was taken at one point (`DB_PORT=55432` in `.env`). The `seed:exercises` and `typeorm` scripts read `.env` through `--env-file-if-exists`.
- 1.2: `truncateAll()` reads `dataSource.entityMetadatas`, so it picks up the new entities automatically (`TRUNCATE … CASCADE` handles the FK).
- 1-1 review (`AI_WORKFLOW.md`): the author pruned tests heavily and renamed things for convention. Expect the same scrutiny: role suffixes, plural folders, file names matching their contents, no extra files.

### Git intelligence

- `660e575 feat(1-3)`: Docker and CI only (`Dockerfile`, `docker-compose.yml`, `.dockerignore`, `ci.yml`).
- `6d25b49 feat(1-2)`: `src/shared/database/*`, `typeorm.config.ts`, `health/*`, the test harness, and the `typeorm`/`migration:*` npm scripts. No entities or migrations exist yet, so this story creates the first `src/<feature>/` module with persistence.
- Commit style: `feat(2-1): …` after review, made by the author.

### Latest technical notes (pinned stack, no upgrades)

- TypeORM 0.3.20: `primaryKeyConstraintName` (column options) and `foreignKeyConstraintName` (`JoinColumnOptions`) exist (verified in `node_modules/typeorm/decorator/options/JoinColumnOptions.d.ts`). `Repository.upsert(entities, conflictPaths)` emits `ON CONFLICT … DO UPDATE`. `withRepository` is at `EntityManager.js:783`.
- PostgreSQL 18: `uuidv7()` is built in, so no extension is needed.
- class-validator 0.14.1: `ValidateBy` and the `context` validation option (surfaced as `ValidationError.contexts`).
- No web research changes anything here. All versions are pinned by the architecture, and none are upgraded.

### Project Structure Notes

- Paths match the architecture tree (`src/unit/**`, `src/exercise/**`, `src/scripts/seed-exercises.ts`).
- **Variance (required):** repositories use factory providers and the native `Repository` constructor, not the architecture's `constructor(dataSource)` shape, which crashes under `withRepository`. See above.
- **Variance:** there is no `exercise.service.spec.ts` (architecture tree). The e2e covers the service against real Postgres, in line with the author's tight test scope.
- **Variance:** an extra `unit-registry-extension.spec.ts` proves AC 4 with `jest.mock`, since class-validator decorators can't take an injected registry.
- **Variance:** `UnitModule` is created but not imported by `AppModule` until `WorkoutModule` needs it (2.2).

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Story 2.1]: acceptance criteria
- [Source: _bmad-output/planning-artifacts/epics.md#Additional Requirements]: data model, unit registry, seed rules
- [Source: _bmad-output/planning-artifacts/architecture.md#Data Architecture]: UUID v7, metadata linkage (no FK), seeding
- [Source: _bmad-output/planning-artifacts/architecture.md#Implementation Patterns & Consistency Rules]: naming, constraint names, repository shape, transactions, anti-patterns
- [Source: _bmad-output/planning-artifacts/architecture.md#Complete Project Directory Structure]: `unit/`, `exercise/`, `scripts/` trees
- [Source: _bmad-output/planning-artifacts/prd.md]: FR30–FR33, FR49, NFR11, NFR12, NFR19, NFR20; Journey 3 (stone, landmine press)
- [Source: _bmad-output/implementation-artifacts/1-3-one-command-docker-startup-and-ci-pipeline.md]: `exec` forward note, `init: true`, runtime image contents
- [Source: _bmad-output/implementation-artifacts/1-2-database-connection-health-check-and-real-postgres-test-harness.md]: harness, `truncateAll`, port note
- [Source: src/shared/validations/validation-exception.factory.ts]: `contexts[…].errorCode` mapping
- [Source: node_modules/typeorm/entity-manager/EntityManager.js#withRepository]: constructor-call evidence
- [Source: AI_WORKFLOW.md]: test-scope and convention review expectations
- [Source: CLAUDE.md]: coding style, types, repositories, migrations

## Dev Agent Record

### Agent Model Used

Claude Opus 5.5 (claude-opus-5-5)

### Debug Log References

- Migration first generated as `1796063873168-CreateExerciseTables.ts`. It was then reverted on the local DB (`typeorm migration:revert`), deleted, and regenerated as `1796142109999-CreateExerciseTables.ts` when the `muscle_group` table was added. At the author's request it was then renamed (file and class) to `src/exercise/migrations/1796142109999-create-exercise-and-muscle-group-tables.ts`. It was reverted under the old name on the local DB before the rename and re-run afterwards, and the AC 8 e2e regex was updated to `/^CreateExerciseAndMuscleGroupTables\d+$/`. The file was then renamed to kebab-case. When the author supplied a new `MuscleGroupEntity` (uuid `id` PK + `code`), it was reverted again and regenerated as `1796142979233-create-exercise-and-muscle-group-tables.ts`. Finally, to add `UQ_muscle_group_code` (author request), it was reverted, deleted and regenerated as `src/exercise/migrations/1796144632375-create-exercise-and-muscle-group-tables.ts` (author decision). A separate add-unique migration was rejected because TypeORM 0.3.20's Postgres `changeColumn` path ignores the `@Unique` name for a single-column unique on an existing table and emits an auto-name (`UQ_e0bffaa…`). The `CREATE TABLE` path keeps the given name. Drift check: no changes. Verified: `pg_constraint` lists `UQ_muscle_group_code`, and inserting a duplicate `chest` fails with a unique violation. That migration had only reached the local dev DB, and one migration avoids a hand-written data backfill. All constraint names were explicit on generation. After `migration:run`, `migration:generate -- src/exercise/migrations/Check` reported "No changes in database schema were found", and no file was created.
- `npm run seed:exercises` run twice against the local DB. The first run logged `Exercise catalog seeded {muscleGroupCount: 14, exerciseCount: 32}`, and the second logged `Exercise catalog already populated, seed skipped`. Counts were 14 / 32 / 70 (muscle_group / exercise / exercise_muscle_group).
- Docker: `docker compose down -v` was **not run**, because the agent's permission guard blocked wiping the local volume. Ran `docker compose up --build -d` on the existing volume instead. After the catalog redesign, logs show `Exercise catalog already populated, seed skipped` and then `Nest application successfully started`, `GET /health` = 200, and `docker compose stop api` → exit code `143`. The fresh-DB migrate-on-boot path is covered by the e2e suite on a new Testcontainers Postgres.

### Completion Notes List

- Ultimate context engine analysis completed - comprehensive developer guide created.
- T1: Unit registry (`UNIT_REGISTRY`, `SUPPORTED_UNIT_CODES`), `UnitConversionService` (membership through `includes`, so `'constructor'` is rejected; no rounding; throws on unknown units), the `@IsSupportedUnit()` validator via `ValidateBy` with `context.errorCode = UNSUPPORTED_UNIT`, and `UnitModule` (not imported by `AppModule` yet). There are 3 specs. One proves the end-to-end `validationExceptionFactory` mapping, and `unit-registry-extension.spec.ts` proves that `stone` works with only a registry change (AC 4).
- T2/T3: `normalizeExerciseName` helper and spec. `ExerciseEntity` (uuidv7 PK), `MuscleGroupEntity` (entity supplied by the author: uuidv7 `id` PK + `code` varchar with `UQ_muscle_group_code`; no display name) and `ExerciseMuscleGroupEntity` (composite PK `(exerciseId, muscleGroupId)`, CASCADE FK to `exercise`, NO ACTION FK to `muscle_group.id`, so a muscle group that is still mapped cannot be deleted). `ExerciseRepository.findByNormalizedNames` loads `muscleGroups.muscleGroup`, and `resolveMetadata` still returns muscle-group **codes**. **Deviation:** the mapping column is `muscleGroupId` (uuid), not `muscleGroup` (varchar). The generated migration has the CLAUDE.md edits (no `name`, `schema` constant from `WORKOUT_DB_SCHEMA` including the FK `REFERENCES`, one clause per line).
- T4 (revised at the author's request: seeding must live only in the script, so it can be removed at any time): `ExerciseRepository` uses the factory-provider shape with the native `Repository` constructor, registered in one line via the shared `provideRepository(RepositoryClass, EntityClass)` helper (`src/shared/helpers/repository.helper.ts`). **Story 2.2's workout repositories must use the same helper, and the architecture doc's "Repository Shape" section should be updated to match.** `ExerciseService` only has `resolveMetadata`: it takes normalized keys and returns a `Map` with sorted muscle groups, and unknown keys are absent. **Deviation from AC 9 / T4 wording:** there is no `ExerciseService.seed` and no `ExerciseMuscleGroupRepository`. All seed logic is `seedExercises(dataSource, muscleGroups, exercises)` in `src/scripts/seed-exercises.ts`. `ExerciseDefinitionType` moved to `src/scripts/types/`. `bootstrap()` runs only under `require.main === module`, so tests can import `seedExercises`.
- Catalog ownership (author decision, so the mapping can later be configured through an admin UI or API): **the DB is the source of truth, and the JSON files are only initial data.** The seed runs in one transaction and does nothing (it logs `seed skipped`) if `muscle_group` or `exercise` already has any row. Otherwise it inserts the muscle groups (mapping code → generated id), then the exercises, then their mappings. A code in `exercises.json` that is missing from `muscle-groups.json` fails the seed with a NOT NULL violation on `muscleGroupId`. **Deviation from AC 9/10:** re-seeding after editing the JSON no longer changes an existing catalog. Changes to a populated catalog will go through the future admin API. No admin endpoints were built. Future admin API notes: renaming an exercise must keep its `normalizedName` (workouts join on it), or an alias table is needed.
- T5: `exercises.json` has 32 lifts, including Bench Press, Overhead Press, Dumbbell Shoulder Press and Push Press (all mapped to `shoulders`). Landmine Press is not included. `muscle-groups.json` is a plain array of 14 codes, and every code used in `exercises.json` exists in it (the real-data e2e enforces this). Both JSON files live in `src/scripts/data/` and are imported directly (`import exercises from './data/exercises.json'`, relying on `resolveJsonModule`). The build emits them to `dist/scripts/data/`. The seed script previously read them with `readFileSync`, and `seed:exercises` was added to the npm scripts. Removing seeding means deleting `src/scripts/`, the npm script and the compose `command`.
- T6: `api.command` = `sh -c 'node dist/scripts/seed-exercises.js && exec node dist/main.js'`.
- T7: `exercise.e2e-spec.ts` covers the migration on boot and `resolveMetadata`, with rows inserted directly so it does not depend on the script. The seed e2e spec was removed by the author, so the seed has no automated test.
- T8: build, lint, typecheck and `npm test` are green (unit 25/25, e2e 5/5). Both dist artifacts are present, and the `'kg'|'lb'` literal grep is empty outside tests.

### File List

- src/unit/unit.module.ts (new)
- src/unit/constants/unit-registry.constant.ts (new)
- src/unit/services/unit-conversion.service.ts (new)
- src/unit/validators/is-supported-unit.validator.ts (new)
- src/unit/tests/unit-conversion.service.spec.ts (new)
- src/unit/tests/is-supported-unit.validator.spec.ts (new)
- src/unit/tests/unit-registry-extension.spec.ts (new)
- src/exercise/exercise.module.ts (new)
- src/shared/helpers/repository.helper.ts (new)
- src/exercise/entities/exercise.entity.ts (new)
- src/exercise/entities/exercise-muscle-group.entity.ts (new)
- src/exercise/entities/muscle-group.entity.ts (new)
- src/exercise/migrations/1796144632375-create-exercise-and-muscle-group-tables.ts (new, generated)
- src/exercise/repositories/exercise.repository.ts (new)
- src/exercise/services/exercise.service.ts (new)
- src/exercise/helpers/exercise-name.helper.ts (new)
- src/exercise/types/exercise-metadata.type.ts (new)
- src/exercise/tests/exercise-name.helper.spec.ts (new)
- src/exercise/tests/exercise.e2e-spec.ts (new)
- src/scripts/seed-exercises.ts (new)
- src/scripts/types/exercise-definition.type.ts (new)
- src/scripts/data/exercises.json (new)
- src/scripts/data/muscle-groups.json (new)
- src/app.module.ts (modified)
- package.json (modified)
- docker-compose.yml (modified)
- _bmad-output/implementation-artifacts/sprint-status.yaml (modified)

## Change Log

- 2026-12-01: Implemented Story 2.1: unit registry, conversion service and validator; exercise entities, generated migration, repositories, service and seed script; Docker seed-then-start command; unit and e2e tests. Status → review.
- 2026-12-01: Replaced the inline repository factory providers with the shared `provideRepository` helper (author request).
- 2026-12-01: Moved all seeding logic out of `ExerciseService`/repositories into `src/scripts/seed-exercises.ts` (author request: seeding must be removable). Removed `ExerciseMuscleGroupRepository` and `ExerciseRepository.upsertByNormalizedName`, and split the seed e2e into `src/scripts/tests/`.
- 2026-12-01: Catalog made DB-owned for a future admin UI/API (author decision): added the `muscle_group` table with an FK from `exercise_muscle_group.muscleGroupCode`, regenerated the single `CreateExerciseTables` migration, and the seed now inserts only into an empty catalog (no more overwrite on boot).
- 2026-12-01: Renamed the migration `CreateExerciseTables` → `CreateExerciseAndMuscleGroupTables` (author request).
- 2026-12-01: Renamed the migration file to kebab-case (`1796142109999-create-exercise-and-muscle-group-tables.ts`); class name unchanged (author request).
- 2026-12-01: Switched to the author's `MuscleGroupEntity` (uuid `id` PK + `code`). The mapping now references `muscle_group.id` via `muscleGroupId`, the migration was regenerated, `muscle-groups.json` became a list of codes, and `MuscleGroupDefinitionType` was removed.
- 2026-12-01: Moved the seed data to `src/scripts/data/` and replaced `readFileSync` with direct JSON imports (author request). The author removed `src/scripts/tests/seed-exercises.e2e-spec.ts`, so the seed is now verified manually: seeding an empty temporary DB from the built script gave 14 / 32 / 70 rows, and re-runs skip.
- 2026-12-02: Added the `UQ_muscle_group_code` unique constraint on `muscle_group.code` and regenerated the single migration (`1796144632375-create-exercise-and-muscle-group-tables.ts`) so the constraint keeps its explicit name.
- 2026-12-02: Updated the related docs to the reviewed design (author request): this story's ACs, Tasks, Files table and Dev Notes (*changed/removed in review* markers), `architecture.md`, `epics.md`, `prd.md`, `AI_WORKFLOW.md` (story 2-1 review example) and `CLAUDE.md` (kebab-case migration file names).
- 2026-12-02: Exercise identity changed during the 2-2 review (author decision): `normalizeExerciseName` is trim + lower-case only (no whitespace collapse), `ExerciseService.resolveMetadata` takes `normalizedNames`, and `workout_entry.exerciseName` is now an FK to `exercise.normalizedName` (unknown exercises rejected). AC 6 and Dev Notes marked *(changed in 2-2 review)*.
