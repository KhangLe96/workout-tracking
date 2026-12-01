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

    @ApiProperty({ description: 'As submitted', example: 'Bench Press' })
    exerciseName!: string;

    @ApiProperty({ type: WorkoutExerciseResponseDto, nullable: true, description: 'null when not in the catalog' })
    exercise!: WorkoutExerciseResponseDto | null;

    @ApiProperty({ type: [WorkoutSetResponseDto] })
    sets!: WorkoutSetResponseDto[];

    @ApiProperty({ format: 'date-time' })
    createdAt!: string;
}
