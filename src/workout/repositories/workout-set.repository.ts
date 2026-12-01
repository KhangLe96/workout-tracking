import { Repository } from 'typeorm';
import { WorkoutSetEntity } from '~workout/entities/workout-set.entity';

export class WorkoutSetRepository extends Repository<WorkoutSetEntity> {
    // One multi-row INSERT; TypeORM merges the generated id back into the passed objects.
    async insertMany(sets: WorkoutSetEntity[]): Promise<WorkoutSetEntity[]> {
        await this.insert(sets);
        return sets;
    }
}
