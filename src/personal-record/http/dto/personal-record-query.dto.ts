import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDefined, IsISO8601, IsNotEmpty, IsOptional, IsString, Matches, ValidateIf } from 'class-validator';
import { isNil } from 'lodash';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { IsOnOrBefore } from '~shared/validations/is-on-or-before.validator';
import { BASE_UNIT_CODE, SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';
import { IsSupportedUnit } from '~unit/validators/is-supported-unit.validator';
import { CALENDAR_DATE_PATTERN } from '~workout/constants/workout.constant';

// Every date constraint carries this code, so any bad date reports INVALID_DATE_RANGE.
const dateRangeContext = { context: { errorCode: ErrorCodeEnum.INVALID_DATE_RANGE } };
const comparePairMessage = { message: 'compareFrom and compareTo must be supplied together' };
const isComparing = (query: PersonalRecordQueryDto) => !isNil(query.compareFrom) || !isNil(query.compareTo);

export class PersonalRecordQueryDto {
    @ApiProperty({ description: 'Full exercise name, case-insensitive', example: 'Bench Press' })
    @IsString()
    @IsNotEmpty()
    exercise!: string;

    @ApiPropertyOptional({
        enum: [...SUPPORTED_UNIT_CODES],
        default: BASE_UNIT_CODE,
        description: 'Unit of every weight in the response'
    })
    @IsOptional()
    @IsSupportedUnit() // above @IsString(): see WorkoutHistoryQueryDto
    @IsString()
    unit: string = BASE_UNIT_CODE;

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

    @ApiPropertyOptional({
        format: 'date',
        description: 'Inclusive lower bound of the comparison range (YYYY-MM-DD); requires compareTo',
        example: '2026-10-01'
    })
    @ValidateIf(isComparing)
    @IsOnOrBefore('compareTo', dateRangeContext)
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'compareFrom must be YYYY-MM-DD', ...dateRangeContext })
    @IsDefined(comparePairMessage) // closest to the property: a missing half reports VALIDATION_ERROR
    compareFrom?: string;

    @ApiPropertyOptional({
        format: 'date',
        description: 'Inclusive upper bound of the comparison range (YYYY-MM-DD); requires compareFrom',
        example: '2026-10-31'
    })
    @ValidateIf(isComparing)
    @IsISO8601({ strict: true }, dateRangeContext)
    @Matches(CALENDAR_DATE_PATTERN, { message: 'compareTo must be YYYY-MM-DD', ...dateRangeContext })
    @IsDefined(comparePairMessage)
    compareTo?: string;
}
