import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsString, Max, Min } from 'class-validator';
import { SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';
import { IsSupportedUnit } from '~unit/validators/is-supported-unit.validator';

export class CreateWorkoutSetDto {
    @ApiProperty({ minimum: 1, maximum: 1000, example: 5 })
    @IsInt()
    @Min(1)
    @Max(1000)
    reps!: number;

    @ApiProperty({ minimum: 0, maximum: 10000, description: 'At most 3 decimals', example: 100 })
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0)
    @Max(10000)
    weight!: number;

    @ApiProperty({ enum: [...SUPPORTED_UNIT_CODES] })
    @IsSupportedUnit() // above @IsString(): a missing unit must report VALIDATION_ERROR, not UNSUPPORTED_UNIT
    @IsString()
    unit!: string;
}
