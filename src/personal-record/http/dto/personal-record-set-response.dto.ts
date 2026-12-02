import { ApiProperty } from '@nestjs/swagger';
import { PersonalRecordValueResponseDto } from '~personal-record/http/dto/personal-record-value-response.dto';

export class PersonalRecordSetResponseDto {
    @ApiProperty({ type: PersonalRecordValueResponseDto, nullable: true, description: 'Heaviest set' })
    maxWeight!: PersonalRecordValueResponseDto | null;

    @ApiProperty({
        type: PersonalRecordValueResponseDto,
        nullable: true,
        description: 'Highest reps × weight in one set'
    })
    maxVolume!: PersonalRecordValueResponseDto | null;

    @ApiProperty({
        type: PersonalRecordValueResponseDto,
        nullable: true,
        description: 'Best Epley estimate: weight × (1 + reps / 30)'
    })
    bestEstimated1RM!: PersonalRecordValueResponseDto | null;
}
