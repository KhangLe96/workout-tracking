import { HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { MuscleGroupEntity } from '~exercise/entities/muscle-group.entity';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DatabaseTestHelper } from '~shared/tests/database-test.helper';
import { TestHelper } from '~shared/tests/test.helper';
import { MAX_ENTRIES_PER_REQUEST, MAX_SETS_PER_ENTRY } from '~workout/constants/workout.constant';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';

describe('POST /api/v1/users/:userId/workouts', () => {
    const testHelper = new TestHelper();
    const userId = '0193b5c0-0000-7000-8000-000000000001';
    const url = `/api/v1/users/${userId}/workouts`;
    const validSet = { reps: 5, weight: 100, unit: 'kg' };
    const validEntry = { exerciseName: 'Bench Press', sets: [validSet] };
    let dataSource: DataSource;

    beforeAll(async () => {
        await testHelper.initialize();
        dataSource = await testHelper.getService(DataSource);
    });

    beforeEach(async () => {
        await testHelper.getTestHelperModule(DatabaseTestHelper).truncateAll();
        await insertCatalog();
    });

    afterAll(async () => {
        await testHelper.close();
    });

    // Every logged exercise must exist in the catalog (FK on the normalized name).
    async function insertCatalog(): Promise<void> {
        const [chest, triceps, quads] = await dataSource
            .getRepository(MuscleGroupEntity)
            .save([{ code: 'chest' }, { code: 'triceps' }, { code: 'quads' }]);
        const [benchPress, squat] = await dataSource.getRepository(ExerciseEntity).save([
            { name: 'Bench Press', normalizedName: 'bench press' },
            { name: 'Squat', normalizedName: 'squat' }
        ]);
        await dataSource.getRepository(ExerciseMuscleGroupEntity).insert([
            { exerciseId: benchPress.id, muscleGroupId: triceps.id },
            { exerciseId: benchPress.id, muscleGroupId: chest.id },
            { exerciseId: squat.id, muscleGroupId: quads.id }
        ]);
    }

    async function countRows(): Promise<{ entries: number; sets: number }> {
        const [{ entries, sets }] = await dataSource.query(
            'SELECT (SELECT count(*) FROM workout.workout_entry)::int AS entries, (SELECT count(*) FROM workout.workout_set)::int AS sets'
        );
        return { entries, sets };
    }

    it('stores every entry and set and returns them in request order', async () => {
        const response = await testHelper.post(url).send({
            date: '2026-11-24',
            entries: [
                {
                    exerciseName: ' Bench PRESS ',
                    sets: [validSet, { reps: 3, weight: 102.5, unit: 'kg' }]
                },
                { exerciseName: 'Squat', date: '2026-11-20', sets: [{ reps: 5, weight: 100, unit: 'lb' }] }
            ]
        });

        expect(response.status).toBe(HttpStatus.CREATED);
        const [bench, squat] = response.body.data;
        expect(bench).toMatchObject({
            userId,
            date: '2026-11-24',
            exerciseName: 'bench press',
            exercise: { name: 'Bench Press', muscleGroups: ['chest', 'triceps'] },
            sets: [
                { reps: 5, weight: 100, unit: 'kg', weightKg: 100, volumeKg: 500 },
                { reps: 3, weight: 102.5, unit: 'kg', weightKg: 102.5, volumeKg: 307.5 }
            ]
        });
        expect(bench.createdAt).toMatch(/Z$/);
        expect(squat).toMatchObject({
            date: '2026-11-20',
            exerciseName: 'squat',
            exercise: { name: 'Squat', muscleGroups: ['quads'] },
            sets: [{ reps: 5, weight: 100, unit: 'lb', weightKg: 45.36, volumeKg: 226.8 }]
        });

        const [storedSet] = await dataSource.query(
            `SELECT weight, unit, "weightKg" FROM workout.workout_set WHERE "entryId" = $1`,
            [squat.id]
        );
        expect(Number(storedSet.weight)).toBe(100);
        expect(storedSet.unit).toBe('lb');
        expect(Number(storedSet.weightKg)).toBe(45.359237);
    });

    it('rejects exercises missing from the catalog, comparing trimmed and case-insensitive names only', async () => {
        const response = await testHelper.post(url).send({
            date: '2026-11-24',
            entries: [
                validEntry,
                { exerciseName: 'Mystery Lift', sets: [validSet] },
                { exerciseName: 'bench  press', sets: [validSet] }
            ]
        });

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
        expect(response.body.error.details).toEqual([
            expect.objectContaining({ field: 'entries[1].exerciseName', code: ErrorCodeEnum.VALIDATION_ERROR }),
            expect.objectContaining({ field: 'entries[2].exerciseName', code: ErrorCodeEnum.VALIDATION_ERROR })
        ]);
        expect(await countRows()).toEqual({ entries: 0, sets: 0 });
    });

    it('stores the local date in the given timezone and the UTC instant', async () => {
        const response = await testHelper.post(url).send({
            date: '2026-11-25T01:00:00+07:00',
            timezone: 'America/Los_Angeles',
            entries: [validEntry]
        });

        expect(response.status).toBe(HttpStatus.CREATED);
        expect(response.body.data[0].date).toBe('2026-11-24');
        const [stored] = await dataSource.query(`SELECT "performedAt" FROM workout.workout_entry`);
        expect(stored.performedAt.toISOString()).toBe('2026-11-24T18:00:00.000Z');
    });

    it('reports every invalid field of one request', async () => {
        const response = await testHelper.post(url).send({
            date: '2026-11-24',
            entries: [
                {
                    exerciseName: 'Bench Press',
                    sets: [
                        { ...validSet, reps: 0 },
                        { ...validSet, weight: -1 }
                    ]
                },
                { exerciseName: '  ', sets: [] }
            ]
        });

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
        expect(response.body.error.details.map((detail: { field: string }) => detail.field)).toEqual([
            'entries[0].sets[0].reps',
            'entries[0].sets[1].weight',
            'entries[1].exerciseName',
            'entries[1].sets'
        ]);
        expect(await countRows()).toEqual({ entries: 0, sets: 0 });
    });

    it.each([
        ['an empty entries array', url, { date: '2026-11-24', entries: [] }, 'entries'],
        ['a missing resolved date', url, { entries: [validEntry] }, 'date'],
        ['an explicit null date', url, { date: null, entries: [{ ...validEntry, date: '2026-11-24' }] }, 'date'],
        ['an impossible calendar date', url, { date: '2026-02-30', entries: [validEntry] }, 'date'],
        ['a timestamp without an offset', url, { date: '2026-11-25T01:00:00', entries: [validEntry] }, 'date'],
        ['an invalid timezone', url, { date: '2026-11-24', timezone: 'Mars/Base', entries: [validEntry] }, 'timezone'],
        [
            'a non-UUID userId',
            '/api/v1/users/not-a-uuid/workouts',
            { date: '2026-11-24', entries: [validEntry] },
            'userId'
        ],
        [
            'a missing unit',
            url,
            { date: '2026-11-24', entries: [{ exerciseName: 'Bench Press', sets: [{ reps: 5, weight: 100 }] }] },
            'entries[0].sets[0].unit'
        ],
        ['an unknown property', url, { date: '2026-11-24', entries: [validEntry], foo: 1 }, 'foo']
    ])('rejects %s with VALIDATION_ERROR', async (_case, requestUrl, body, field) => {
        const response = await testHelper.post(requestUrl).send(body);

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
        expect(response.body.error.details).toEqual([
            expect.objectContaining({ field, code: ErrorCodeEnum.VALIDATION_ERROR })
        ]);
        expect(await countRows()).toEqual({ entries: 0, sets: 0 });
    });

    it('rejects an unregistered unit with UNSUPPORTED_UNIT and its field path', async () => {
        const response = await testHelper.post(url).send({
            date: '2026-11-24',
            entries: [validEntry, { exerciseName: 'Squat', sets: [{ ...validSet, unit: 'stn' }] }]
        });

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(ErrorCodeEnum.UNSUPPORTED_UNIT);
        expect(response.body.error.details).toEqual([
            expect.objectContaining({ field: 'entries[1].sets[0].unit', code: ErrorCodeEnum.UNSUPPORTED_UNIT })
        ]);
        expect(response.body.error.details[0].issue).toContain('Supported: kg, lb');
        expect(await countRows()).toEqual({ entries: 0, sets: 0 });
    });

    it('reports VALIDATION_ERROR when an unregistered unit comes with other errors', async () => {
        const response = await testHelper.post(url).send({
            date: '2026-11-24',
            entries: [{ exerciseName: 'Squat', sets: [{ reps: 0, weight: 100, unit: 'stn' }] }]
        });

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
    });

    it.each([
        [
            'more entries than MAX_ENTRIES_PER_REQUEST',
            { date: '2026-11-24', entries: Array(MAX_ENTRIES_PER_REQUEST + 1).fill(validEntry) }
        ],
        [
            'more sets than MAX_SETS_PER_ENTRY',
            {
                date: '2026-11-24',
                entries: [{ exerciseName: 'Bench Press', sets: Array(MAX_SETS_PER_ENTRY + 1).fill(validSet) }]
            }
        ]
    ])('rejects %s with 413 PAYLOAD_TOO_LARGE', async (_case, body) => {
        const response = await testHelper.post(url).send(body);

        expect(response.status).toBe(HttpStatus.PAYLOAD_TOO_LARGE);
        expect(response.body.error.code).toBe(ErrorCodeEnum.PAYLOAD_TOO_LARGE);
        expect(await countRows()).toEqual({ entries: 0, sets: 0 });
    });

    it('rolls back the entries when a set insert fails', async () => {
        const insertSpy = jest
            .spyOn(WorkoutSetRepository.prototype, 'insertMany')
            .mockRejectedValueOnce(new Error('forced'));

        try {
            const response = await testHelper.post(url).send({ date: '2026-11-24', entries: [validEntry] });

            expect(response.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
            expect(response.body.error.code).toBe(ErrorCodeEnum.INTERNAL_ERROR);
            expect(insertSpy).toHaveBeenCalled();
            expect(await countRows()).toEqual({ entries: 0, sets: 0 });
        } finally {
            insertSpy.mockRestore();
        }
    });
});
