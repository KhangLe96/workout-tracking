import { ApiProperty } from '@nestjs/swagger';
import { WorkoutExerciseResponseDto } from '~workout/http/dto/workout-exercise-response.dto';
import { WorkoutSetResponseDto } from '~workout/http/dto/workout-set-response.dto';

export class WorkoutEntryResponseDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty({ format: 'uuid' })
    userId!: string;

    @ApiProperty({ format: 'date', example: '2026-11-25' })
    date!: string;

    @ApiProperty({ description: 'Normalized: trimmed and lower-cased', example: 'bench press' })
    exerciseName!: string;

    @ApiProperty({ type: WorkoutExerciseResponseDto })
    exercise!: WorkoutExerciseResponseDto;

    @ApiProperty({ type: [WorkoutSetResponseDto] })
    sets!: WorkoutSetResponseDto[];

    @ApiProperty({ format: 'date-time' })
    createdAt!: string;
}
