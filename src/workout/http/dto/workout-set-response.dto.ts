import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';

export class WorkoutSetResponseDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty({ example: 5 })
    reps!: number;

    @ApiProperty({ description: 'As submitted', example: 100 })
    weight!: number;

    @ApiProperty({ enum: [...SUPPORTED_UNIT_CODES], description: 'As submitted' })
    unit!: string;

    @ApiProperty({ description: 'Rounded to 2 decimals', example: 45.36 })
    weightKg!: number;

    @ApiProperty({ description: 'reps × weightKg, rounded to 2 decimals', example: 226.8 })
    volumeKg!: number;

    @ApiPropertyOptional({
        description: 'weightKg in the requested unit, rounded to 2 decimals; only with ?unit',
        example: 220.46
    })
    displayWeight?: number;

    @ApiPropertyOptional({ enum: [...SUPPORTED_UNIT_CODES], description: 'Only with ?unit' })
    displayUnit?: string;
}
