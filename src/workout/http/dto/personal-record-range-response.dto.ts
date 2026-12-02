import { ApiProperty } from '@nestjs/swagger';
import { PersonalRecordDateRangeResponseDto } from '~workout/http/dto/personal-record-date-range-response.dto';
import { PersonalRecordSetResponseDto } from '~workout/http/dto/personal-record-set-response.dto';

export class PersonalRecordRangeResponseDto {
    @ApiProperty({ type: PersonalRecordDateRangeResponseDto })
    range!: PersonalRecordDateRangeResponseDto;

    @ApiProperty({ type: PersonalRecordSetResponseDto })
    records!: PersonalRecordSetResponseDto;
}
