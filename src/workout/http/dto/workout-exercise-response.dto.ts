import { ApiProperty } from '@nestjs/swagger';

export class WorkoutExerciseResponseDto {
    @ApiProperty({ example: 'Bench Press' })
    name!: string;

    @ApiProperty({ type: [String], example: ['chest', 'triceps'] })
    muscleGroups!: string[];
}
