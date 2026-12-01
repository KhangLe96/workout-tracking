import { Injectable } from '@nestjs/common';
import { round } from 'lodash';
import { WorkoutEntryResponseDto } from '~workout/http/dto/workout-entry-response.dto';
import { WorkoutEntryWithExerciseType } from '~workout/types/workout-entry-with-exercise.type';

@Injectable()
export class WorkoutEntryResponseMapper {
    // Rounding happens only here; volumeKg uses the unrounded weightKg.
    toResponse({ entry, exercise }: WorkoutEntryWithExerciseType): WorkoutEntryResponseDto {
        return {
            id: entry.id,
            userId: entry.userId,
            date: entry.workoutDate,
            exerciseName: entry.exerciseName,
            exercise,
            sets: entry.sets.map((set) => ({
                id: set.id,
                reps: set.reps,
                weight: set.weight,
                unit: set.unit,
                weightKg: round(set.weightKg, 2),
                volumeKg: round(set.reps * set.weightKg, 2)
            })),
            createdAt: entry.createdAt.toISOString()
        };
    }
}
