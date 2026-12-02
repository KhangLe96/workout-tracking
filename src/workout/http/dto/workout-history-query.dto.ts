import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { IsOnOrBefore } from '~shared/validations/is-on-or-before.validator';
import { SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';
import { IsSupportedUnit } from '~unit/validators/is-supported-unit.validator';
import {
    CALENDAR_DATE_PATTERN,
    DEFAULT_HISTORY_LIMIT,
    MAX_HISTORY_LIMIT,
    MAX_HISTORY_PAGE
} from '~workout/constants/workout.constant';

// Every date constraint carries this code, so any bad from/to reports INVALID_DATE_RANGE.
const dateRangeContext = { context: { errorCode: ErrorCodeEnum.INVALID_DATE_RANGE } };

export class WorkoutHistoryQueryDto {
    @ApiPropertyOptional({ description: 'Partial exercise name, case-insensitive', example: 'press' })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    exercise?: string;

    @ApiPropertyOptional({ format: 'date', description: 'Inclusive lower bound (YYYY-MM-DD)', example: '2026-11-01' })
    @IsOptional()
    @IsOnOrBefore('to', dateRangeContext)
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'from must be YYYY-MM-DD', ...dateRangeContext })
    from?: string;

    @ApiPropertyOptional({ format: 'date', description: 'Inclusive upper bound (YYYY-MM-DD)', example: '2026-11-30' })
    @IsOptional()
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'to must be YYYY-MM-DD', ...dateRangeContext })
    to?: string;

    @ApiPropertyOptional({ description: 'Muscle-group code, case-insensitive', example: 'shoulders' })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    muscleGroup?: string;

    @ApiPropertyOptional({
        enum: [...SUPPORTED_UNIT_CODES],
        description: 'Adds displayWeight/displayUnit to every set'
    })
    @IsOptional()
    @IsSupportedUnit() // above @IsString(): a repeated unit param must report VALIDATION_ERROR, not UNSUPPORTED_UNIT
    @IsString()
    unit?: string;

    @ApiPropertyOptional({ minimum: 1, maximum: MAX_HISTORY_PAGE, default: 1, description: '1-based page number' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(MAX_HISTORY_PAGE)
    page: number = 1;

    @ApiPropertyOptional({ minimum: 1, maximum: MAX_HISTORY_LIMIT, default: DEFAULT_HISTORY_LIMIT })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(MAX_HISTORY_LIMIT)
    limit: number = DEFAULT_HISTORY_LIMIT;
}
