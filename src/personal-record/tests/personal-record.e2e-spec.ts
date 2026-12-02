import { HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DatabaseTestHelper } from '~shared/tests/database-test.helper';
import { TestHelper } from '~shared/tests/test.helper';

describe('GET /api/v1/users/:userId/personal-records', () => {
    const testHelper = new TestHelper();
    const userId = '0193b5c0-0000-7000-8000-000000000001';
    const otherUserId = '0193b5c0-0000-7000-8000-000000000002';
    const emptyRecords = { maxWeight: null, maxVolume: null, bestEstimated1RM: null };
    const exercise = 'Bench Press';

    beforeAll(async () => {
        await testHelper.initialize();
    });

    beforeEach(async () => {
        await testHelper.getTestHelperModule(DatabaseTestHelper).truncateAll();
        const dataSource = await testHelper.getService(DataSource);
        await dataSource.getRepository(ExerciseEntity).save([
            { name: 'Bench Press', normalizedName: 'bench press' },
            { name: 'Squat', normalizedName: 'squat' }
        ]);
    });

    afterAll(async () => {
        await testHelper.close();
    });

    function kg(weight: number, reps: number) {
        return { weight, reps, unit: 'kg' };
    }

    function lb(weight: number, reps: number) {
        return { weight, reps, unit: 'lb' };
    }

    async function logSets(date: string, sets: object[], exerciseName = exercise, user = userId): Promise<string> {
        const response = await testHelper
            .post(`/api/v1/users/${user}/workouts`)
            .send({ date, entries: [{ exerciseName, sets }] });
        expect(response.status).toBe(HttpStatus.CREATED);
        return response.body.data[0].id;
    }

    function getRecords(query: Record<string, string> = {}, user = userId) {
        return testHelper.get(`/api/v1/users/${user}/personal-records`).query(query);
    }

    async function getBody(query: Record<string, string> = {}): Promise<any> {
        const response = await getRecords({ exercise, ...query });
        expect(response.status).toBe(HttpStatus.OK);
        return response.body;
    }

    it("returns each metric's winning set for only this user and exercise", async () => {
        const entryId = await logSets('2026-11-10', [kg(120, 1), kg(60, 20), kg(105, 8)]);
        await logSets('2026-11-10', [kg(300, 30)], 'Squat');
        await logSets('2026-11-10', [kg(300, 30)], exercise, otherUserId);

        const set = { unit: 'kg', date: '2026-11-10', entryId };
        expect(await getBody()).toEqual({
            data: {
                current: {
                    range: { from: null, to: null },
                    records: {
                        maxWeight: { value: 120, reps: 1, weight: 120, ...set },
                        maxVolume: { value: 1200, reps: 20, weight: 60, ...set },
                        bestEstimated1RM: { value: 133, reps: 8, weight: 105, ...set }
                    }
                }
            },
            meta: { unit: 'kg' }
        });
    });

    it('matches the exercise after normalizing its name', async () => {
        await logSets('2026-11-10', [kg(100, 5)]);

        expect(await getBody({ exercise: ' Bench PRESS ' })).toEqual(await getBody());
        expect((await getBody({ exercise: 'bench' })).data.current.records).toEqual(emptyRecords);
    });

    it('applies Epley to a single rep', async () => {
        await logSets('2026-11-10', [kg(90, 1)]);

        expect((await getBody()).data.current.records.bestEstimated1RM.value).toBe(93);
    });

    it('returns zero records for bodyweight sets', async () => {
        await logSets('2026-11-10', [kg(0, 10)]);

        const { records } = (await getBody()).data.current;
        expect(Object.values(records).map((record: any) => record.value)).toEqual([0, 0, 0]);
    });

    it.each([
        ['maxWeight', kg(100, 5), kg(100, 5)],
        ['maxVolume', kg(100, 6), kg(60, 10)],
        // Both are 200 kg; ranking by the unrearranged formula picks the later one.
        ['bestEstimated1RM', kg(150, 10), kg(100, 30)]
    ])('gives a %s tie to the earliest date, even when logged last', async (metric, earlier, later) => {
        await logSets('2026-11-20', [later]);
        const earlierId = await logSets('2026-11-10', [earlier]);

        expect((await getBody()).data.current.records[metric]).toMatchObject({
            entryId: earlierId,
            date: '2026-11-10'
        });
    });

    it('gives a same-day tie to the first entry logged', async () => {
        const firstId = await logSets('2026-11-10', [kg(100, 5)]);
        await logSets('2026-11-10', [kg(100, 5)]);

        const { records } = (await getBody()).data.current;
        expect(Object.values(records).map((record: any) => record.entryId)).toEqual([firstId, firstId, firstId]);
    });

    it('ranks mixed units on kg', async () => {
        await logSets('2026-11-10', [kg(100, 5), lb(225, 5)]);

        expect((await getBody()).data.current.records.maxWeight).toMatchObject({
            value: 102.06,
            weight: 102.06,
            unit: 'kg'
        });
        const inPounds = await getBody({ unit: 'lb' });
        expect(inPounds.meta).toEqual({ unit: 'lb' });
        expect(inPounds.data.current.records).toMatchObject({
            maxWeight: { value: 225, weight: 225, unit: 'lb' },
            maxVolume: { value: 1125, weight: 225, unit: 'lb' },
            bestEstimated1RM: { value: 262.5, weight: 225, unit: 'lb' }
        });
    });

    it('counts only sets inside the inclusive range', async () => {
        await logSets('2026-10-31', [kg(130, 5)]);
        await logSets('2026-11-01', [kg(110, 5)]);
        await logSets('2026-11-30', [kg(120, 5)]);
        await logSets('2026-12-01', [kg(140, 5)]);

        async function getMaxWeight(query: Record<string, string>): Promise<number> {
            return (await getBody(query)).data.current.records.maxWeight.value;
        }

        expect(await getMaxWeight({ from: '2026-11-01', to: '2026-11-30' })).toBe(120);
        expect(await getMaxWeight({ from: '2026-11-01', to: '2026-11-29' })).toBe(110);
        expect(await getMaxWeight({ from: '2026-11-01' })).toBe(140);
        expect(await getMaxWeight({ to: '2026-11-30' })).toBe(130);
    });

    describe('with a comparison', () => {
        const comparing = {
            from: '2026-11-01',
            to: '2026-11-30',
            compareFrom: '2026-10-01',
            compareTo: '2026-10-31'
        };

        it('compares both ranges', async () => {
            await logSets('2026-10-31', [kg(100, 5)]);
            await logSets('2026-11-01', [kg(110, 5)]);

            const { data, meta } = await getBody(comparing);

            expect(meta).toEqual({ unit: 'kg' });
            expect(data.current.range).toEqual({ from: '2026-11-01', to: '2026-11-30' });
            expect(data.current.records.maxWeight.value).toBe(110);
            expect(data.comparison.range).toEqual({ from: '2026-10-01', to: '2026-10-31' });
            expect(data.comparison.records.maxWeight.value).toBe(100);
            expect(data.comparison.delta).toEqual({
                maxWeight: { absolute: 10, percentage: 10 },
                maxVolume: { absolute: 50, percentage: 10 },
                bestEstimated1RM: { absolute: 11.67, percentage: 10 }
            });

            const inPounds = await getBody({ ...comparing, unit: 'lb' });
            expect(inPounds.data.comparison.records.maxWeight.value).toBe(220.46);
            expect(inPounds.data.comparison.delta).toEqual({
                maxWeight: { absolute: 22.05, percentage: 10 },
                maxVolume: { absolute: 110.23, percentage: 10 },
                bestEstimated1RM: { absolute: 25.72, percentage: 10 }
            });
        });

        it('returns a null percentage against a zero-weight range', async () => {
            await logSets('2026-10-10', [kg(0, 10)]);
            await logSets('2026-11-10', [kg(20, 10)]);

            expect((await getBody(comparing)).data.comparison.delta.maxWeight).toEqual({
                absolute: 20,
                percentage: null
            });
        });

        it.each([
            ['current range', ['2026-10-10']],
            ['comparison range', ['2026-11-10']],
            ['current and comparison ranges', []]
        ])('reports an empty %s', async (ranges, loggedDates) => {
            for (const date of loggedDates) {
                await logSets(date, [kg(100, 5)]);
            }

            const { data, meta } = await getBody(comparing);

            expect(meta.message).toBe(`No entries for this exercise in the ${ranges}.`);
            expect([data.current.records, data.comparison.records]).toContainEqual(emptyRecords);
            expect(data.comparison.delta.maxWeight).toEqual({ absolute: null, percentage: null });
        });
    });

    it('returns empty records for an exercise never logged', async () => {
        expect(await getBody({ exercise: 'Never Logged' })).toEqual({
            data: { current: { range: { from: null, to: null }, records: emptyRecords } },
            meta: { unit: 'kg', message: 'No entries for this exercise in the current range.' }
        });
    });

    const { INVALID_DATE_RANGE, UNSUPPORTED_UNIT, VALIDATION_ERROR } = ErrorCodeEnum;
    const day = '2026-11-01';

    it('accepts a comparison range of one day', async () => {
        await getBody({ compareFrom: day, compareTo: day });
    });

    it.each<[string, Record<string, string>, ErrorCodeEnum, string]>([
        ['a missing exercise', {}, VALIDATION_ERROR, 'exercise'],
        ['only compareFrom', { exercise, compareFrom: day }, VALIDATION_ERROR, 'compareTo'],
        ['only compareTo', { exercise, compareTo: day }, VALIDATION_ERROR, 'compareFrom'],
        [
            'compareFrom after compareTo',
            { exercise, compareFrom: '2026-11-02', compareTo: day },
            INVALID_DATE_RANGE,
            'compareFrom'
        ],
        ['a bad compareFrom', { exercise, compareFrom: 'bad', compareTo: day }, INVALID_DATE_RANGE, 'compareFrom'],
        ['an empty compareFrom', { exercise, compareFrom: '', compareTo: day }, INVALID_DATE_RANGE, 'compareFrom'],
        ['year 0', { exercise, compareFrom: '0000-01-01', compareTo: day }, INVALID_DATE_RANGE, 'compareFrom'],
        [
            'an impossible compareTo',
            { exercise, compareFrom: '2026-01-01', compareTo: '2026-02-30' },
            INVALID_DATE_RANGE,
            'compareTo'
        ],
        ['from after to', { exercise, from: '2026-11-02', to: day }, INVALID_DATE_RANGE, 'from'],
        ['an impossible from', { exercise, from: '2026-02-30' }, INVALID_DATE_RANGE, 'from'],
        ['an unregistered unit', { exercise, unit: 'stn' }, UNSUPPORTED_UNIT, 'unit'],
        ['an unknown query param', { exercise, foo: '1' }, VALIDATION_ERROR, 'foo']
    ])('rejects %s', async (_case, query, code, field) => {
        const response = await getRecords(query);

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(code);
        expect(response.body.error.details).toEqual([expect.objectContaining({ field, code })]);
    });

    it('rejects a non-UUID userId', async () => {
        const response = await getRecords({ exercise }, 'not-a-uuid');

        expect(response.status).toBe(HttpStatus.BAD_REQUEST);
        expect(response.body.error.code).toBe(VALIDATION_ERROR);
    });
});
