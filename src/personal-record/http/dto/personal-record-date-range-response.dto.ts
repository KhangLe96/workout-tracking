import { ApiProperty } from '@nestjs/swagger';

export class PersonalRecordDateRangeResponseDto {
    @ApiProperty({ type: String, format: 'date', nullable: true, example: '2026-11-01' })
    from!: string | null;

    @ApiProperty({ type: String, format: 'date', nullable: true, example: '2026-11-30' })
    to!: string | null;
}
