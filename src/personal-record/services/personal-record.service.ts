import { Injectable } from '@nestjs/common';
import { isNil, keyBy } from 'lodash';
import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';
import { GetPersonalRecordsParamsType } from '~personal-record/types/get-personal-records-params.type';
import { PersonalRecordComparisonType } from '~personal-record/types/personal-record-comparison.type';
import { PersonalRecordDeltaType } from '~personal-record/types/personal-record-delta.type';
import { PersonalRecordRangeType } from '~personal-record/types/personal-record-range.type';
import { PersonalRecordResultType } from '~personal-record/types/personal-record-result.type';
import { PersonalRecordSetType } from '~personal-record/types/personal-record-set.type';
import { PersonalRecordMetricEnum } from '~workout/enums/personal-record-metric.enum';
import { WorkoutSetRepository } from '~workout/repositories/workout-set.repository';
import { PersonalRecordFilterType } from '~workout/types/personal-record-filter.type';

const { MAX_WEIGHT, MAX_VOLUME, BEST_ESTIMATED_1RM } = PersonalRecordMetricEnum;

// Works only in kg and never rounds; PersonalRecordResponseMapper does both.
@Injectable()
export class PersonalRecordService {
    constructor(private readonly workoutSetRepository: WorkoutSetRepository) {}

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

    private async getRange(filter: PersonalRecordFilterType): Promise<PersonalRecordRangeType> {
        const rows = await this.workoutSetRepository.findPersonalRecordRows(filter);
        const rowByMetric = keyBy(rows, (row) => row.metric);
        return {
            from: filter.from,
            to: filter.to,
            records: {
                [MAX_WEIGHT]: rowByMetric[MAX_WEIGHT] ?? null,
                [MAX_VOLUME]: rowByMetric[MAX_VOLUME] ?? null,
                [BEST_ESTIMATED_1RM]: rowByMetric[BEST_ESTIMATED_1RM] ?? null
            }
        };
    }

    private buildDelta(
        current: PersonalRecordSetType,
        compare: PersonalRecordSetType
    ): PersonalRecordComparisonType['delta'] {
        const toDelta = (metric: PersonalRecordMetricEnum) =>
            this.buildMetricDelta(current[metric]?.valueKg ?? null, compare[metric]?.valueKg ?? null);
        return {
            [MAX_WEIGHT]: toDelta(MAX_WEIGHT),
            [MAX_VOLUME]: toDelta(MAX_VOLUME),
            [BEST_ESTIMATED_1RM]: toDelta(BEST_ESTIMATED_1RM)
        };
    }

    private buildMetricDelta(current: number | null, compare: number | null): PersonalRecordDeltaType {
        if (isNil(current) || isNil(compare)) {
            return { absoluteKg: null, percentage: null };
        }
        if (compare === 0) {
            return { absoluteKg: current, percentage: null };
        }
        return { absoluteKg: current - compare, percentage: ((current - compare) / compare) * 100 };
    }
}
