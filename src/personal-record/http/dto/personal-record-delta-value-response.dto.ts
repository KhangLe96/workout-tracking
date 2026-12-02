import { ApiProperty } from '@nestjs/swagger';

export class PersonalRecordDeltaValueResponseDto {
    @ApiProperty({
        type: Number,
        nullable: true,
        description: 'current − compare in the response unit, rounded to 2 decimals; null when either range is empty',
        example: 10
    })
    absolute!: number | null;

    @ApiProperty({
        type: Number,
        nullable: true,
        description: 'Rounded to 2 decimals; null when either range is empty or the compare value is 0',
        example: 11.11
    })
    percentage!: number | null;
}
