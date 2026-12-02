import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PersonalRecordComparisonResponseDto } from '~personal-record/http/dto/personal-record-comparison-response.dto';
import { PersonalRecordRangeResponseDto } from '~personal-record/http/dto/personal-record-range-response.dto';

export class PersonalRecordDataResponseDto {
    @ApiProperty({ type: PersonalRecordRangeResponseDto })
    current!: PersonalRecordRangeResponseDto;

    @ApiPropertyOptional({
        type: PersonalRecordComparisonResponseDto,
        description: 'Only with compareFrom and compareTo'
    })
    comparison?: PersonalRecordComparisonResponseDto;
}
