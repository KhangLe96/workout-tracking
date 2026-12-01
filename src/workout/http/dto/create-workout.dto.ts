import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayNotEmpty,
    IsArray,
    IsDefined,
    IsISO8601,
    IsOptional,
    IsTimeZone,
    Matches,
    ValidateIf,
    ValidateNested
} from 'class-validator';
import { ArrayMaxSizeFromEnv } from '~shared/validations/array-max-size-from-env.validator';
import { WORKOUT_DATE_PATTERN } from '~workout/constants/workout.constant';
import { CreateWorkoutEntryDto } from '~workout/http/dto/create-workout-entry.dto';

export class CreateWorkoutDto {
    @ApiPropertyOptional({
        description:
            'YYYY-MM-DD or an ISO-8601 timestamp with an offset. Required unless every entry has its own date; null is rejected',
        example: '2026-11-25T01:00:00+07:00'
    })
    // Omitted only when every entry has its own date; an explicit null is always rejected.
    @ValidateIf(
        (dto: CreateWorkoutDto) =>
            dto.date !== undefined ||
            !(Array.isArray(dto.entries) && dto.entries.every((entry) => entry.date !== undefined))
    )
    @IsDefined({ message: 'date is required unless every entry has its own date' })
    @Matches(WORKOUT_DATE_PATTERN, { message: 'date must be YYYY-MM-DD or an ISO-8601 timestamp with an offset' })
    @IsISO8601({ strict: true })
    date?: string;

    @ApiPropertyOptional({
        description: 'IANA timezone giving the local workout day of a timestamp date',
        example: 'Asia/Ho_Chi_Minh'
    })
    @IsOptional()
    @IsTimeZone()
    timezone?: string;

    @ApiProperty({
        type: [CreateWorkoutEntryDto],
        description: 'At least 1, at most MAX_ENTRIES_PER_REQUEST (default 50)'
    })
    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSizeFromEnv('MAX_ENTRIES_PER_REQUEST')
    @ValidateNested({ each: true })
    @Type(() => CreateWorkoutEntryDto)
    entries!: CreateWorkoutEntryDto[];
}
