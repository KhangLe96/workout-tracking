import { Injectable } from '@nestjs/common';
import { isEmpty, sortBy, uniq } from 'lodash';
import { DataSource } from 'typeorm';
import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';
import { ExerciseMuscleGroupRepository } from '~exercise/repositories/exercise-muscle-group.repository';
import { ExerciseRepository } from '~exercise/repositories/exercise.repository';
import { ExerciseDefinitionType } from '~exercise/types/exercise-definition.type';
import { ExerciseMetadataType } from '~exercise/types/exercise-metadata.type';

@Injectable()
export class ExerciseService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly exerciseRepository: ExerciseRepository,
        private readonly exerciseMuscleGroupRepository: ExerciseMuscleGroupRepository
    ) {}

    async seed(definitions: ExerciseDefinitionType[]): Promise<void> {
        await this.dataSource.transaction(async (manager) => {
            const exerciseRepository = manager.withRepository(this.exerciseRepository);
            const exerciseMuscleGroupRepository = manager.withRepository(this.exerciseMuscleGroupRepository);

            const exercises = await exerciseRepository.upsertByNormalizedName(
                definitions.map((definition) => ({
                    name: definition.name,
                    normalizedName: normalizeExerciseName(definition.name)
                }))
            );
            const muscleGroupsByKey = new Map(
                definitions.map((definition) => [normalizeExerciseName(definition.name), definition.muscleGroups])
            );
            for (const exercise of exercises) {
                await exerciseMuscleGroupRepository.replaceForExercise(
                    exercise.id,
                    muscleGroupsByKey.get(exercise.normalizedName) ?? []
                );
            }
        });
    }

    async resolveMetadata(exerciseKeys: string[]): Promise<Map<string, ExerciseMetadataType>> {
        if (isEmpty(exerciseKeys)) {
            return new Map();
        }
        const exercises = await this.exerciseRepository.findByNormalizedNames(uniq(exerciseKeys));
        return new Map(
            exercises.map((exercise) => [
                exercise.normalizedName,
                {
                    name: exercise.name,
                    muscleGroups: sortBy(exercise.muscleGroups.map((group) => group.muscleGroup))
                }
            ])
        );
    }
}
