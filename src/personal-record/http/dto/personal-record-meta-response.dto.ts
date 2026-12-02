import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';

export class PersonalRecordMetaResponseDto {
    @ApiProperty({ enum: [...SUPPORTED_UNIT_CODES] })
    unit!: string;

    @ApiPropertyOptional({
        description: 'Only when a requested range has no sets',
        example: 'No entries for this exercise in the current range.'
    })
    message?: string;
}
