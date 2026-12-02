import { ApiProperty } from '@nestjs/swagger';
import { PersonalRecordDeltaResponseDto } from '~personal-record/http/dto/personal-record-delta-response.dto';
import { PersonalRecordRangeResponseDto } from '~personal-record/http/dto/personal-record-range-response.dto';

export class PersonalRecordComparisonResponseDto extends PersonalRecordRangeResponseDto {
    @ApiProperty({ type: PersonalRecordDeltaResponseDto })
    delta!: PersonalRecordDeltaResponseDto;
}
