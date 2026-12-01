import { In, Repository } from 'typeorm';
import { ExerciseEntity } from '~exercise/entities/exercise.entity';

export class ExerciseRepository extends Repository<ExerciseEntity> {
    async upsertByNormalizedName(
        exercises: Pick<ExerciseEntity, 'name' | 'normalizedName'>[]
    ): Promise<ExerciseEntity[]> {
        await this.upsert(exercises, ['normalizedName']);
        return this.findBy({ normalizedName: In(exercises.map((exercise) => exercise.normalizedName)) });
    }

    findByNormalizedNames(normalizedNames: string[]): Promise<ExerciseEntity[]> {
        return this.find({ where: { normalizedName: In(normalizedNames) }, relations: { muscleGroups: true } });
    }
}
