import { ApiProperty } from '@nestjs/swagger';
import { PersonalRecordDateRangeResponseDto } from '~personal-record/http/dto/personal-record-date-range-response.dto';
import { PersonalRecordSetResponseDto } from '~personal-record/http/dto/personal-record-set-response.dto';

export class PersonalRecordRangeResponseDto {
    @ApiProperty({ type: PersonalRecordDateRangeResponseDto })
    range!: PersonalRecordDateRangeResponseDto;

    @ApiProperty({ type: PersonalRecordSetResponseDto })
    records!: PersonalRecordSetResponseDto;
}
