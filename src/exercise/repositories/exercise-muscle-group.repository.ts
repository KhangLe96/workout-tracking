import { Repository } from 'typeorm';
import { ExerciseMuscleGroupEntity } from '~exercise/entities/exercise-muscle-group.entity';

export class ExerciseMuscleGroupRepository extends Repository<ExerciseMuscleGroupEntity> {
    async replaceForExercise(exerciseId: string, muscleGroups: string[]): Promise<void> {
        await this.delete({ exerciseId });
        await this.insert(muscleGroups.map((muscleGroup) => ({ exerciseId, muscleGroup })));
    }
}
