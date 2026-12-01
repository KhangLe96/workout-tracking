import { In, Repository } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';

export class ExerciseRepository extends Repository<ExerciseEntity> {
    findByNormalizedNames(normalizedNames: string[]): Promise<ExerciseEntity[]> {
        return this.find({
            where: { normalizedName: In(normalizedNames) },
            relations: { muscleGroups: { muscleGroup: true } }
        });
    }
}
