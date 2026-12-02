import { HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { MuscleGroupEntity } from '~exercise/entities/muscle-group.entity';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DatabaseTestHelper } from '~shared/tests/database-test.helper';
import { TestHelper } from '~shared/tests/test.helper';
import { MAX_HISTORY_PAGE } from '~workout/constants/workout.constant';

describe('GET /api/v1/users/:userId/workouts', () => {
    const testHelper = new TestHelper();
    const userId = '0193b5c0-0000-7000-8000-000000000001';
    const otherUserId = '0193b5c0-0000-7000-8000-000000000002';
    const set = { reps: 5, weight: 100, unit: 'kg' };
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

    function workoutsUrl(user: string): string {
        return `/api/v1/users/${user}/workouts`;
    }

    async function logWorkout(date: string, exerciseNames: string[], user = userId): Promise<any[]> {
        const response = await testHelper
            .post(workoutsUrl(user))
            .send({ date, entries: exerciseNames.map((exerciseName) => ({ exerciseName, sets: [set] })) });
        expect(response.status).toBe(HttpStatus.CREATED);
        return response.body.data;
    }

    function getHistory(query: Record<string, string | number> = {}, user = userId) {
        return testHelper.get(workoutsUrl(user)).query(query);
    }

    async function getExerciseNames(query: Record<string, string | number>): Promise<string[]> {
        const response = await getHistory(query);
        expect(response.status).toBe(HttpStatus.OK);
        return response.body.data.map((entry: { exerciseName: string }) => entry.exerciseName);
    }

    async function getDatabaseOrder(user: string): Promise<string[]> {
        const rows = await dataSource.query(
            `SELECT id FROM workout.workout_entry WHERE "userId" = $1 ORDER BY "workoutDate" DESC, id DESC`,
            [user]
        );
        return rows.map((row: { id: string }) => row.id);
    }

    // Every logged exercise must exist in the catalog (FK on the normalized name).
    // Squat and the rest have no muscle group mapping.
    const unmappedExerciseNames = ['Squat', '100% Effort', '1000 Effort', 'a_b', 'axb', 'Day 1', 'Day 15', 'Day 30'];
    async function insertCatalog(): Promise<void> {
        const [shoulders, triceps, chest] = await dataSource
            .getRepository(MuscleGroupEntity)
            .save([{ code: 'shoulders' }, { code: 'triceps' }, { code: 'chest' }]);
        const [overheadPress, pushPress, benchPress] = await dataSource.getRepository(ExerciseEntity).save([
            { name: 'Overhead Press', normalizedName: 'overhead press' },
            { name: 'Push Press', normalizedName: 'push press' },
            { name: 'Bench Press', normalizedName: 'bench press' },
            ...[...unmappedExerciseNames, 'A', 'B', 'C', 'D', 'E'].map((name) => ({
                name,
                normalizedName: name.toLowerCase()
            }))
        ]);
        await dataSource.getRepository(ExerciseMuscleGroupEntity).insert([
            { exerciseId: overheadPress.id, muscleGroupId: shoulders.id },
            { exerciseId: overheadPress.id, muscleGroupId: triceps.id },
            { exerciseId: pushPress.id, muscleGroupId: shoulders.id },
            { exerciseId: benchPress.id, muscleGroupId: chest.id }
        ]);
    }

    it("returns only the user's entries, newest first, in the POST shape", async () => {
        const sameDay = await testHelper.post(workoutsUrl(userId)).send({
            date: '2026-11-24',
            entries: [
                { exerciseName: 'Overhead Press', sets: [set, { reps: 3, weight: 102.5, unit: 'lb' }] },
                { exerciseName: 'Squat', sets: [set] }
            ]
        });
        const logged = [
            ...sameDay.body.data,
            ...(await logWorkout('2026-11-20', ['Bench Press'])),
            ...(await logWorkout('2026-11-28', ['Push Press']))
        ];
        await logWorkout('2026-11-24', ['Bench Press'], otherUserId);

        const response = await getHistory();

        expect(response.status).toBe(HttpStatus.OK);
        const expectedOrder = await getDatabaseOrder(userId);
        expect(response.body.data.map((entry: { id: string }) => entry.id)).toEqual(expectedOrder);
        const loggedById = new Map(logged.map((entry) => [entry.id, entry]));
        expect(response.body.data).toEqual(expectedOrder.map((id) => loggedById.get(id)));
        expect(response.body.data.find((entry: any) => entry.exerciseName === 'overhead press')).toMatchObject({
            exercise: { name: 'Overhead Press', muscleGroups: ['shoulders', 'triceps'] },
            sets: [
                { weight: 100, unit: 'kg' },
                { weight: 102.5, unit: 'lb' }
            ]
        });
        expect(response.body.data.find((entry: any) => entry.exerciseName === 'squat').exercise).toEqual({
            name: 'Squat',
            muscleGroups: []
        });
        expect(response.body.data.flatMap((entry: any) => entry.sets)).not.toContainEqual(
            expect.objectContaining({ displayWeight: expect.anything() })
        );
        expect(response.body.pagination).toEqual({ page: 1, limit: 20, total: 4, totalPages: 1, hasMore: false });
    });

    it('filters by partial exercise name, case-insensitively', async () => {
        await logWorkout('2026-11-24', ['Overhead Press', 'Push Press', 'Bench Press', 'Squat']);

        const names = await getExerciseNames({ exercise: 'PRESS' });

        expect(names.sort()).toEqual(['bench press', 'overhead press', 'push press']);
    });

    it('matches %, _ and \\ literally in the exercise filter', async () => {
        await logWorkout('2026-11-24', ['100% Effort', '1000 Effort', 'a_b', 'axb']);

        expect(await getExerciseNames({ exercise: '%' })).toEqual(['100% effort']);
        expect(await getExerciseNames({ exercise: '_' })).toEqual(['a_b']);
        // Unescaped, the pattern %0%% would also match '1000 effort'.
        expect(await getExerciseNames({ exercise: '0%' })).toEqual(['100% effort']);
    });

    it('filters by an inclusive date range with optional bounds', async () => {
        await logWorkout('2026-11-01', ['Day 1']);
        await logWorkout('2026-11-15', ['Day 15']);
        await logWorkout('2026-11-30', ['Day 30']);

        expect(await getExerciseNames({ from: '2026-11-15', to: '2026-11-30' })).toEqual(['day 30', 'day 15']);
        expect(await getExerciseNames({ from: '2026-11-15' })).toEqual(['day 30', 'day 15']);
        expect(await getExerciseNames({ to: '2026-11-15' })).toEqual(['day 15', 'day 1']);
    });

    it('filters by muscle group, excluding unmapped exercises', async () => {
        await logWorkout('2026-11-24', ['Overhead Press', 'Push Press', 'Bench Press', 'Squat']);

        const names = await getExerciseNames({ muscleGroup: ' Shoulders ' });

        expect(names.sort()).toEqual(['overhead press', 'push press']);
    });

    it('returns an empty page for an unknown muscle group', async () => {
        await logWorkout('2026-11-24', ['Overhead Press']);

        const response = await getHistory({ muscleGroup: 'unknown_group' });

        expect(response.status).toBe(HttpStatus.OK);
        expect(response.body.data).toEqual([]);
        expect(response.body.pagination.total).toBe(0);
    });

    it('combines every filter', async () => {
        await logWorkout('2026-11-10', ['Overhead Press']);
        await logWorkout('2026-11-20', ['Overhead Press', 'Push Press', 'Bench Press', 'Squat']);

        const names = await getExerciseNames({
            exercise: 'press',
            muscleGroup: 'shoulders',
            from: '2026-11-15',
            to: '2026-11-30'
        });

        expect(names.sort()).toEqual(['overhead press', 'push press']);
    });

    it('adds the requested display unit to every set', async () => {
        await testHelper.post(workoutsUrl(userId)).send({
            date: '2026-11-24',
            entries: [{ exerciseName: 'Squat', sets: [set, { reps: 5, weight: 100, unit: 'lb' }] }]
        });

        const response = await getHistory({ unit: 'lb' });

        expect(response.status).toBe(HttpStatus.OK);
        expect(response.body.data[0].sets).toEqual([
            expect.objectContaining({
                weight: 100,
                unit: 'kg',
                weightKg: 100,
                displayWeight: 220.46,
                displayUnit: 'lb'
            }),
            expect.objectContaining({ weight: 100, unit: 'lb', weightKg: 45.36, displayWeight: 100, displayUnit: 'lb' })
        ]);
    });

    it('walks every page exactly once, across entries on the same date', async () => {
        await logWorkout('2026-11-24', ['A', 'B', 'C']);
        await logWorkout('2026-11-20', ['D']);
        await logWorkout('2026-11-28', ['E']);

        const pages = await Promise.all([1, 2, 3].map((page) => getHistory({ page, limit: 2 })));

        expect(pages.map((response) => response.body.pagination)).toEqual([
            { page: 1, limit: 2, total: 5, totalPages: 3, hasMore: true },
            { page: 2, limit: 2, total: 5, totalPages: 3, hasMore: true },
            { page: 3, limit: 2, total: 5, totalPages: 3, hasMore: false }
        ]);
        const ids = pages.flatMap((response) => response.body.data.map((entry: { id: string }) => entry.id));
        expect(ids).toEqual(await getDatabaseOrder(userId));
    });

    it('returns an empty page with the real total past the last page', async () => {
        await logWorkout('2026-11-24', ['A', 'B']);

        const response = await getHistory({ page: 2, limit: 2 });

        expect(response.status).toBe(HttpStatus.OK);
        expect(response.body).toEqual({
            data: [],
            pagination: { page: 2, limit: 2, total: 2, totalPages: 1, hasMore: false }
        });
    });

    it('returns an empty page for a user with no entries', async () => {
        const response = await getHistory();

        expect(response.status).toBe(HttpStatus.OK);
        expect(response.body).toEqual({
            data: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0, hasMore: false }
        });
    });

    it.each([
        ['from after to', { from: '2026-12-01', to: '2026-11-01' }, ErrorCodeEnum.INVALID_DATE_RANGE, 'from'],
        ['an impossible date', { from: '2026-02-30' }, ErrorCodeEnum.INVALID_DATE_RANGE, 'from'],
        ['an unregistered unit', { unit: 'stn' }, ErrorCodeEnum.UNSUPPORTED_UNIT, 'unit'],
        ['limit 0', { limit: 0 }, ErrorCodeEnum.VALIDATION_ERROR, 'limit'],
        ['limit 101', { limit: 101 }, ErrorCodeEnum.VALIDATION_ERROR, 'limit'],
        ['a non-numeric limit', { limit: 'abc' }, ErrorCodeEnum.VALIDATION_ERROR, 'limit'],
        ['page 0', { page: 0 }, ErrorCodeEnum.VALIDATION_ERROR, 'page'],
        ['a page above MAX_HISTORY_PAGE', { page: MAX_HISTORY_PAGE + 1 }, ErrorCodeEnum.VALIDATION_ERROR, 'page'],
        ['a non-numeric page', { page: 'abc' }, ErrorCodeEnum.VALIDATION_ERROR, 'page'],
        ['an unknown query param', { foo: 1 }, ErrorCodeEnum.VALIDATION_ERROR, 'foo']
    ])('rejects %s', async (_case, query, code, field) => {
        const response = await getHistory(query);

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(code);
        expect(response.body.error.details).toEqual([expect.objectContaining({ field, code })]);
    });

    it('rejects a non-UUID userId', async () => {
        const response = await testHelper.get(workoutsUrl('not-a-uuid'));

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
    });
});
