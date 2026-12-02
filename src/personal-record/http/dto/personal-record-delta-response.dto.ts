import { ApiProperty } from '@nestjs/swagger';
import { PersonalRecordDeltaValueResponseDto } from '~personal-record/http/dto/personal-record-delta-value-response.dto';

export class PersonalRecordDeltaResponseDto {
    @ApiProperty({ type: PersonalRecordDeltaValueResponseDto })
    maxWeight!: PersonalRecordDeltaValueResponseDto;

    @ApiProperty({ type: PersonalRecordDeltaValueResponseDto })
    maxVolume!: PersonalRecordDeltaValueResponseDto;

    @ApiProperty({ type: PersonalRecordDeltaValueResponseDto })
    bestEstimated1RM!: PersonalRecordDeltaValueResponseDto;
}
