import { isNil } from 'lodash';
import { Repository } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';
import { HistoryFilterType } from '~workout/types/history-filter.type';

export class WorkoutEntryRepository extends Repository<WorkoutEntryEntity> {
    // One multi-row INSERT; TypeORM merges the generated id and createdAt back into the passed objects.
    async insertMany(entries: WorkoutEntryEntity[]): Promise<WorkoutEntryEntity[]> {
        await this.insert(entries);
        return entries;
    }

    findHistoryPage(filter: HistoryFilterType): Promise<[WorkoutEntryEntity[], number]> {
        const query = this.createQueryBuilder('entry')
            .where('entry.userId = :userId', { userId: filter.userId })
            .orderBy('entry.workoutDate', 'DESC')
            .addOrderBy('entry.id', 'DESC')
            .offset(filter.offset)
            .limit(filter.limit);

        if (!isNil(filter.exerciseName)) {
            // Matches names in the small catalog, not in every workout of the user; then index can be used.
            query
                .andWhere((qb) => {
                    const matchingExercises = qb
                        .subQuery()
                        .select('exercise.normalizedName')
                        .from(ExerciseEntity, 'exercise')
                        .where(`exercise.normalizedName ILIKE :exercisePattern ESCAPE '\\'`)
                        .getQuery();
                    return `entry.exerciseName IN ${matchingExercises}`;
                })
                .setParameter('exercisePattern', `%${this.escapeLike(filter.exerciseName)}%`);
        }
        if (!isNil(filter.from)) {
            query.andWhere('entry.workoutDate >= :from', { from: filter.from });
        }
        if (!isNil(filter.to)) {
            query.andWhere('entry.workoutDate <= :to', { to: filter.to });
        }
        if (!isNil(filter.muscleGroup)) {
            query.andWhere((qb) => {
                const mappedExercise = qb
                    .subQuery()
                    .select('1')
                    .from(ExerciseEntity, 'exercise')
                    .innerJoin('exercise.muscleGroups', 'exerciseMuscleGroup')
                    .innerJoin('exerciseMuscleGroup.muscleGroup', 'muscleGroup')
                    .where('exercise.normalizedName = entry.exerciseName')
                    .andWhere('muscleGroup.code = :muscleGroup', { muscleGroup: filter.muscleGroup })
                    .getQuery();
                return `EXISTS ${mappedExercise}`;
            });
        }
        return query.getManyAndCount();
    }

    // Makes %, _ and \ match literally inside ILIKE; the value itself is still a bound parameter.
    private escapeLike(value: string): string {
        return value.replace(/[\\%_]/g, (character) => `\\${character}`);
    }
}
