import { ExerciseMetadataType } from '~exercise/types/exercise-metadata.type';
import { WorkoutEntryEntity } from '~workout/entities/workout-entry.entity';

export type WorkoutEntryWithExerciseType = {
    entry: WorkoutEntryEntity;
    exercise: ExerciseMetadataType | null;
};
