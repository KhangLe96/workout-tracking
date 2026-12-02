import { PersonalRecordResponseMapper } from '~personal-record/http/mappers/personal-record-response.mapper';
import { PersonalRecordService } from '~personal-record/services/personal-record.service';
import { PersonalRecordDeltaType } from '~personal-record/types/personal-record-delta.type';
import { PersonalRecordRangeType } from '~personal-record/types/personal-record-range.type';
import { UnitConversionService } from '~unit/services/unit-conversion.service';
import { PersonalRecordMetricEnum } from '~workout/enums/personal-record-metric.enum';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import { PersonalRecordRowType } from '~workout/types/personal-record-row.type';

const entryId = '0193b5c0-0000-7000-8000-0000000000aa';

function buildRow(metric: PersonalRecordMetricEnum, valueKg: number): PersonalRecordRowType {
    return { metric, valueKg, reps: 5, weightKg: 102.058283, date: '2026-11-24', entryId };
}

describe('PersonalRecordService', () => {
    const userId = '0193b5c0-0000-7000-8000-000000000001';
    const params = { userId, exercise: ' Bench PRESS ', from: '2026-11-01', to: '2026-11-30' };
    const compareParams = { ...params, compareFrom: '2026-10-01', compareTo: '2026-10-31' };
    const emptyDelta = { absoluteKg: null, percentage: null };
    let repository: { findPersonalRecordRows: jest.Mock };
    let service: PersonalRecordService;

    beforeEach(() => {
        repository = { findPersonalRecordRows: jest.fn() };
        service = new PersonalRecordService(repository as unknown as WorkoutSetRepository);
    });

    // Values in enum order: max weight, max volume, best e1RM.
    function mockRange(values: number[]): void {
        repository.findPersonalRecordRows.mockResolvedValueOnce(
            values.map((value, index) => buildRow(Object.values(PersonalRecordMetricEnum)[index], value))
        );
    }

    async function getDelta(current: number[], compared: number[]) {
        mockRange(current);
        mockRange(compared);
        const { comparison } = await service.getPersonalRecords(compareParams);
        return comparison?.delta;
    }

    it('returns only the current range without a comparison', async () => {
        mockRange([100, 500, 120]);

        const result = await service.getPersonalRecords(params);

        expect(result).toEqual({
            current: {
                from: '2026-11-01',
                to: '2026-11-30',
                records: {
                    maxWeight: buildRow(PersonalRecordMetricEnum.MAX_WEIGHT, 100),
                    maxVolume: buildRow(PersonalRecordMetricEnum.MAX_VOLUME, 500),
                    bestEstimated1RM: buildRow(PersonalRecordMetricEnum.BEST_ESTIMATED_1RM, 120)
                }
            }
        });
        expect(repository.findPersonalRecordRows).toHaveBeenCalledTimes(1);
    });

    it('normalizes the name and queries once per range', async () => {
        mockRange([]);
        mockRange([]);

        await service.getPersonalRecords(compareParams);

        expect(repository.findPersonalRecordRows.mock.calls).toEqual([
            [{ userId, exerciseName: 'bench press', from: '2026-11-01', to: '2026-11-30' }],
            [{ userId, exerciseName: 'bench press', from: '2026-10-01', to: '2026-10-31' }]
        ]);
    });

    it('computes increases and decreases', async () => {
        expect(await getDelta([110, 400, 120], [100, 500, 120])).toEqual({
            maxWeight: { absoluteKg: 10, percentage: 10 },
            maxVolume: { absoluteKg: -100, percentage: -20 },
            bestEstimated1RM: { absoluteKg: 0, percentage: 0 }
        });
    });

    it.each([
        ['compare', [100, 500, 120], []],
        ['current', [], [100, 500, 120]]
    ])('returns null deltas when %s is empty', async (_case, current, compared) => {
        expect(await getDelta(current, compared)).toEqual({
            maxWeight: emptyDelta,
            maxVolume: emptyDelta,
            bestEstimated1RM: emptyDelta
        });
    });

    it('returns a null percentage against a zero baseline', async () => {
        expect(await getDelta([100, 500, 120], [0, 0, 0])).toEqual({
            maxWeight: { absoluteKg: 100, percentage: null },
            maxVolume: { absoluteKg: 500, percentage: null },
            bestEstimated1RM: { absoluteKg: 120, percentage: null }
        });
    });
});

describe('PersonalRecordResponseMapper', () => {
    const mapper = new PersonalRecordResponseMapper(new UnitConversionService());
    const emptyRange: PersonalRecordRangeType = {
        records: { maxWeight: null, maxVolume: null, bestEstimated1RM: null }
    };
    const filledRange: PersonalRecordRangeType = {
        from: '2026-11-01',
        records: {
            maxWeight: buildRow(PersonalRecordMetricEnum.MAX_WEIGHT, 102.058283),
            maxVolume: buildRow(PersonalRecordMetricEnum.MAX_VOLUME, 510.291415),
            bestEstimated1RM: buildRow(PersonalRecordMetricEnum.BEST_ESTIMATED_1RM, 119.067997)
        }
    };

    function withDelta(range: PersonalRecordRangeType, delta: PersonalRecordDeltaType) {
        return { ...range, delta: { maxWeight: delta, maxVolume: delta, bestEstimated1RM: delta } };
    }
    const emptyDelta = { absoluteKg: null, percentage: null };

    it('rounds kg values, and omits comparison and message', () => {
        const response = mapper.toResponse({ current: filledRange }, 'kg');

        const set = { unit: 'kg', reps: 5, weight: 102.06, date: '2026-11-24', entryId };
        expect(response).toStrictEqual({
            data: {
                current: {
                    range: { from: '2026-11-01', to: null },
                    records: {
                        maxWeight: { value: 102.06, ...set },
                        maxVolume: { value: 510.29, ...set },
                        bestEstimated1RM: { value: 119.07, ...set }
                    }
                }
            },
            meta: { unit: 'kg' }
        });
    });

    it('converts records and deltas to lb, but not percentages', () => {
        const comparison = withDelta(filledRange, { absoluteKg: -10, percentage: -33.33333 });

        const { data, meta } = mapper.toResponse({ current: filledRange, comparison }, 'lb');

        expect(data.current.records.maxVolume).toMatchObject({ value: 1125, weight: 225, unit: 'lb' });
        expect(data.comparison?.delta.maxWeight).toEqual({ absolute: -22.05, percentage: -33.33 });
        expect(meta).toStrictEqual({ unit: 'lb' });
    });

    it('keeps null records and deltas', () => {
        const { data } = mapper.toResponse(
            { current: emptyRange, comparison: withDelta(emptyRange, emptyDelta) },
            'kg'
        );

        expect(data.current.records).toEqual(emptyRange.records);
        expect(data.comparison?.delta.maxWeight).toEqual({ absolute: null, percentage: null });
    });

    it.each([
        ['current range', { current: emptyRange }],
        ['current range', { current: emptyRange, comparison: withDelta(filledRange, emptyDelta) }],
        ['comparison range', { current: filledRange, comparison: withDelta(emptyRange, emptyDelta) }],
        ['current and comparison ranges', { current: emptyRange, comparison: withDelta(emptyRange, emptyDelta) }]
    ])('says the %s is empty', (ranges, result) => {
        expect(mapper.toResponse(result, 'kg').meta.message).toBe(`No entries for this exercise in the ${ranges}.`);
    });
});
