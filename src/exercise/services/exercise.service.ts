import { Injectable } from '@nestjs/common';
import { isEmpty, sortBy, uniq } from 'lodash';
import { ExerciseRepository } from '~exercise/repositories/exercise.repository';
import { ExerciseMetadataType } from '~exercise/types/exercise-metadata.type';

@Injectable()
export class ExerciseService {
    constructor(private readonly exerciseRepository: ExerciseRepository) {}

    async resolveMetadata(normalizedNames: string[]): Promise<Map<string, ExerciseMetadataType>> {
        if (isEmpty(normalizedNames)) {
            return new Map();
        }
        const exercises = await this.exerciseRepository.findByNormalizedNames(uniq(normalizedNames));
        return new Map(
            exercises.map((exercise) => [
                exercise.normalizedName,
                {
                    name: exercise.name,
                    muscleGroups: sortBy(exercise.muscleGroups.map((group) => group.muscleGroup.code))
                }
            ])
        );
    }
}
