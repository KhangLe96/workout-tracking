import { ApiProperty } from '@nestjs/swagger';
import { PersonalRecordDataResponseDto } from '~workout/http/dto/personal-record-data-response.dto';
import { PersonalRecordMetaResponseDto } from '~workout/http/dto/personal-record-meta-response.dto';

export class PersonalRecordResponseDto {
    @ApiProperty({ type: PersonalRecordDataResponseDto })
    data!: PersonalRecordDataResponseDto;

    @ApiProperty({ type: PersonalRecordMetaResponseDto })
    meta!: PersonalRecordMetaResponseDto;
}
