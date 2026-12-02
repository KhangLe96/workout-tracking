import { HttpStatus } from '@nestjs/common';
import { range, sortBy } from 'lodash';
import { DataSource } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { DatabaseTestHelper } from '~shared/tests/database-test.helper';
import { TestHelper } from '~shared/tests/test.helper';

describe('POST /api/v1/users/:userId/workouts concurrently', () => {
    const testHelper = new TestHelper();
    const userId = '0193b5c0-0000-7000-8000-000000000001';
    const requestCount = 10;

    beforeAll(async () => {
        await testHelper.initialize();
        await testHelper.getTestHelperModule(DatabaseTestHelper).truncateAll();
        const dataSource = await testHelper.getService(DataSource);
        await dataSource.getRepository(ExerciseEntity).save({ name: 'Bench Press', normalizedName: 'bench press' });
    });

    afterAll(async () => {
        await testHelper.close();
    });

    it('stores every set of parallel requests for the same user and exercise exactly once', async () => {
        const sentSets = range(requestCount).map((requestIndex) =>
            range(3).map((setIndex) => ({ reps: requestIndex + 1, weight: setIndex * 10, unit: 'kg' }))
        );

        const responses = await Promise.all(
            sentSets.map((sets) =>
                testHelper
                    .post(`/api/v1/users/${userId}/workouts`)
                    .send({ date: '2026-11-24', entries: [{ exerciseName: 'Bench Press', sets }] })
            )
        );

        expect(responses.map((response) => response.status)).toEqual(Array(requestCount).fill(HttpStatus.CREATED));
        const dataSource = await testHelper.getService(DataSource);
        const [{ entries }] = await dataSource.query('SELECT count(*)::int AS entries FROM workout.workout_entry');
        const storedSets: { id: string; reps: number; weight: string }[] = await dataSource.query(
            'SELECT id, reps, weight FROM workout.workout_set'
        );
        expect(entries).toBe(requestCount);
        expect(new Set(storedSets.map((set) => set.id)).size).toBe(requestCount * 3);
        const toPair = (set: { reps: number; weight: number | string }) => `${set.reps}x${Number(set.weight)}`;
        expect(sortBy(storedSets.map(toPair))).toEqual(sortBy(sentSets.flat().map(toPair)));
    });
});
