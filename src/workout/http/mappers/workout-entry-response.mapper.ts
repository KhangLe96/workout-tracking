import { Injectable } from '@nestjs/common';
import { isNil, round } from 'lodash';
import { UnitConversionService } from '~unit/services/unit-conversion.service';
import { WorkoutEntryResponseDto } from '~workout/http/dto/workout-entry-response.dto';
import { WorkoutEntryWithExerciseType } from '~workout/types/workout-entry-with-exercise.type';

@Injectable()
export class WorkoutEntryResponseMapper {
    constructor(private readonly unitConversionService: UnitConversionService) {}

    // Rounding happens only here; volumeKg and displayWeight use the unrounded weightKg.
    toResponse({ entry, exercise }: WorkoutEntryWithExerciseType, displayUnit?: string): WorkoutEntryResponseDto {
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
                volumeKg: round(set.reps * set.weightKg, 2),
                ...(!isNil(displayUnit) && {
                    displayWeight: round(this.unitConversionService.fromKg(set.weightKg, displayUnit), 2),
                    displayUnit
                })
            })),
            createdAt: entry.createdAt.toISOString()
        };
    }
}
