import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { chunk, range } from 'lodash';
import { parseArgs } from 'node:util';
import { DataSource } from 'typeorm';
import { AppModule } from '~app.module';
import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';
import { ExerciseRepository } from '~exercise/repositories/exercise.repository';
import { PERF_USER_ID } from '~scripts/constants/perf.constant';
import { parseWholeNumberOption } from '~scripts/helpers/whole-number-option.helper';
import { seedExercises } from '~scripts/seed-exercises';
import { PerfUserType } from '~scripts/types/perf-user.type';
import { SeedPerfOptionsType } from '~scripts/types/seed-perf-options.type';
import { createWinstonLogger } from '~shared/config/logger.config';
import { EnvironmentVariablesValidation } from '~shared/validations/environment-variables.validation';
import { UnitConversionService } from '~unit/services/unit-conversion.service';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';
import { WorkoutEntryRepository } from '~workout/repositories/workout-entry.repository';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import exercises from './data/exercises.json';
import muscleGroupCodes from './data/muscle-groups.json';

// Postgres allows 65,535 parameters per statement: 1,000 entries have at most 6,000 sets of 5 columns.
const BATCH_SIZE = 1000;
const RANDOM_SEED = 42;
const DAY_COUNT = 1826;
const MS_PER_DAY = 86_400_000;
const LAST_DAY_MS = Date.UTC(2026, 10, 30);
// Every exercise in exercises.json has muscle groups; these have none.
const UNMAPPED_EXERCISE_NAMES = ['Farmer Walk', 'Sled Push', 'Turkish Get Up'];
const EXERCISE_NAMES = [...exercises.map((exercise) => exercise.name), ...UNMAPPED_EXERCISE_NAMES].map((name) =>
    normalizeExerciseName(name)
);

const logger = new Logger('SeedPerf');

async function bootstrap(): Promise<void> {
    const options = parseOptions();
    const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
    try {
        app.useLogger(createWinstonLogger(app.get<ConfigService<EnvironmentVariablesValidation, true>>(ConfigService)));

        const dataSource = app.get(DataSource);
        const workoutEntryRepository = app.get(WorkoutEntryRepository);
        await seedExercises(dataSource, muscleGroupCodes, exercises);
        await app.get(ExerciseRepository).upsert(
            UNMAPPED_EXERCISE_NAMES.map((name) => ({ name, normalizedName: normalizeExerciseName(name) })),
            ['normalizedName']
        );

        if (await workoutEntryRepository.existsBy({ userId: PERF_USER_ID })) {
            logger.log({ message: 'Target user already has entries, seed skipped', userId: PERF_USER_ID });
            return;
        }

        const users = buildUsers(options);
        const random = createRandom(RANDOM_SEED);
        const unitConversionService = app.get(UnitConversionService);
        const { entryCount, setCount } = await dataSource.transaction(async (manager) => {
            const entryRepository = manager.withRepository(workoutEntryRepository);
            const setRepository = manager.withRepository(app.get(WorkoutSetRepository));
            let entryCount = 0;
            let setCount = 0;

            for (const user of users) {
                for (const indexes of chunk(range(user.entryCount), BATCH_SIZE)) {
                    const entries = await entryRepository.insertMany(
                        indexes.map((index) =>
                            entryRepository.create({
                                userId: user.userId,
                                exerciseName: EXERCISE_NAMES[randomInteger(random, 0, EXERCISE_NAMES.length - 1)],
                                workoutDate: getWorkoutDate(index, user.entryCount),
                                performedAt: null,
                                timezone: null
                            })
                        )
                    );
                    const sets = await setRepository.insertMany(
                        entries.flatMap((entry) =>
                            buildSets(entry.id, random, unitConversionService).map((set) => setRepository.create(set))
                        )
                    );
                    entryCount += entries.length;
                    setCount += sets.length;
                }
            }
            return { entryCount, setCount };
        });

        // Fresh statistics for good query plans. VACUUM cannot run inside a transaction.
        const tables = [WorkoutEntryEntity, WorkoutSetEntity].map((entity) => dataSource.getMetadata(entity).tablePath);
        await dataSource.query(`VACUUM ANALYZE ${tables.join(', ')}`);

        logger.log({
            message: 'Performance data seeded',
            userId: PERF_USER_ID,
            targetUserEntryCount: options.entries,
            backgroundUserCount: options.backgroundUsers,
            entryCount,
            setCount
        });
    } finally {
        await app.close();
    }
}

function parseOptions(): SeedPerfOptionsType {
    const { values } = parseArgs({
        options: {
            entries: { type: 'string', default: '50000' },
            'background-users': { type: 'string', default: '20' },
            'background-entries': { type: 'string', default: '2500' }
        }
    });
    return {
        entries: parseWholeNumberOption('entries', values.entries as string),
        backgroundUsers: parseWholeNumberOption('background-users', values['background-users'] as string, 0),
        backgroundEntries: parseWholeNumberOption('background-entries', values['background-entries'] as string)
    };
}

// The target user comes first, so their data is the same whatever the background count is.
function buildUsers(options: SeedPerfOptionsType): PerfUserType[] {
    return [
        { userId: PERF_USER_ID, entryCount: options.entries },
        ...range(1, options.backgroundUsers + 1).map((number) => ({
            userId: `0193b5c0-0000-7000-9000-${number.toString(16).padStart(12, '0')}`,
            entryCount: options.backgroundEntries
        }))
    ];
}

// mulberry32: the same seed always gives the same numbers, unlike Math.random.
function createRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

// Spreads the entries evenly over DAY_COUNT days, oldest first.
function getWorkoutDate(index: number, entryCount: number): string {
    const day = Math.floor((index * DAY_COUNT) / entryCount);
    return new Date(LAST_DAY_MS - (DAY_COUNT - 1 - day) * MS_PER_DAY).toISOString().slice(0, 10);
}

function buildSets(
    entryId: string,
    random: () => number,
    unitConversionService: UnitConversionService
): Pick<WorkoutSetEntity, 'entryId' | 'reps' | 'weight' | 'unit' | 'weightKg'>[] {
    return range(randomInteger(random, 1, 6)).map(() => {
        const reps = randomInteger(random, 1, 15);
        const unit = random() < 0.5 ? 'kg' : 'lb';
        const weight = randomInteger(random, 4, 80) * (unit === 'kg' ? 2.5 : 5);
        return { entryId, reps, weight, unit, weightKg: unitConversionService.toKg(weight, unit) };
    });
}

// Both bounds included.
function randomInteger(random: () => number, minimum: number, maximum: number): number {
    return minimum + Math.floor(random() * (maximum - minimum + 1));
}

if (require.main === module) {
    bootstrap().catch((error) => {
        logger.error(error);
        process.exitCode = 1;
    });
}
