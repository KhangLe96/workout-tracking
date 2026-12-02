import { ApiProperty } from '@nestjs/swagger';
import { SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';

export class PersonalRecordValueResponseDto {
    @ApiProperty({ description: 'In the response unit, rounded to 2 decimals', example: 116.67 })
    value!: number;

    @ApiProperty({ enum: [...SUPPORTED_UNIT_CODES] })
    unit!: string;

    @ApiProperty({ example: 5 })
    reps!: number;

    @ApiProperty({ description: 'In the response unit, rounded to 2 decimals', example: 100 })
    weight!: number;

    @ApiProperty({ format: 'date', description: 'Date achieved', example: '2026-11-24' })
    date!: string;

    @ApiProperty({ format: 'uuid' })
    entryId!: string;
}
