import { ApiProperty } from '@nestjs/swagger';
import { WorkoutEntryResponseDto } from '~workout/http/dto/workout-entry-response.dto';
import { WorkoutHistoryPaginationResponseDto } from '~workout/http/dto/workout-history-pagination-response.dto';

export class WorkoutHistoryResponseDto {
    @ApiProperty({ type: [WorkoutEntryResponseDto] })
    data!: WorkoutEntryResponseDto[];

    @ApiProperty({ type: WorkoutHistoryPaginationResponseDto })
    pagination!: WorkoutHistoryPaginationResponseDto;
}
