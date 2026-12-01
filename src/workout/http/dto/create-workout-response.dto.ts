import { ApiProperty } from '@nestjs/swagger';
import { WorkoutEntryResponseDto } from '~workout/http/dto/workout-entry-response.dto';

export class CreateWorkoutResponseDto {
    @ApiProperty({ type: [WorkoutEntryResponseDto] })
    data!: WorkoutEntryResponseDto[];
}
