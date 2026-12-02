import { ApiProperty } from '@nestjs/swagger';

export class WorkoutHistoryPaginationResponseDto {
    @ApiProperty({ example: 1 })
    page!: number;

    @ApiProperty({ example: 20 })
    limit!: number;

    @ApiProperty({ description: 'Entries matching the filters across all pages', example: 57 })
    total!: number;

    @ApiProperty({ example: 3 })
    totalPages!: number;

    @ApiProperty({ description: 'true when page < totalPages' })
    hasMore!: boolean;
}
