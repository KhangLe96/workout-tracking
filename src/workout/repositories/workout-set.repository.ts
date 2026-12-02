import { isNil } from 'lodash';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { NumericColumnTransformer } from '~shared/transformers/numeric-column.transformer';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';
import { PersonalRecordMetricEnum } from '~workout/enums/personal-record-metric.enum';
import { PersonalRecordFilterType } from '~workout/types/personal-record-filter.type';
import { PersonalRecordRowType } from '~workout/types/personal-record-row.type';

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

export class WorkoutSetRepository extends Repository<WorkoutSetEntity> {
    // One multi-row INSERT; TypeORM merges the generated id back into the passed objects.
    async insertMany(sets: WorkoutSetEntity[]): Promise<WorkoutSetEntity[]> {
        await this.insert(sets);
        return sets;
    }

    findByEntryIds(entryIds: string[]): Promise<WorkoutSetEntity[]> {
        return this.find({ where: { entryId: In(entryIds) }, order: { id: 'ASC' } });
    }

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
}
