import { Repository } from 'typeorm';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';

export class WorkoutEntryRepository extends Repository<WorkoutEntryEntity> {
    // One multi-row INSERT; TypeORM merges the generated id and createdAt back into the passed objects.
    async insertMany(entries: WorkoutEntryEntity[]): Promise<WorkoutEntryEntity[]> {
        await this.insert(entries);
        return entries;
    }
}
