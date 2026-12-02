import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    ArrayNotEmpty,
    IsArray,
    IsISO8601,
    IsNotEmpty,
    IsString,
    Matches,
    ValidateIf,
    ValidateNested
} from 'class-validator';
import { MAX_SETS_PER_ENTRY, WORKOUT_DATE_PATTERN } from '~workout/constants/workout.constant';
import { CreateWorkoutSetDto } from '~workout/http/dto/create-workout-set.dto';

export class CreateWorkoutEntryDto {
    @ApiProperty({
        description: 'Must name a catalog exercise; compared trimmed and case-insensitively',
        example: 'Bench Press'
    })
    @IsString()
    @IsNotEmpty({ message: 'exerciseName must not be blank' })
    exerciseName!: string;

    @ApiPropertyOptional({
        description: 'Overrides the request date. YYYY-MM-DD or an ISO-8601 timestamp with an offset',
        example: '2026-11-25'
    })
    @ValidateIf((entry: CreateWorkoutEntryDto) => entry.date !== undefined)
    @Matches(WORKOUT_DATE_PATTERN, { message: 'date must be YYYY-MM-DD or an ISO-8601 timestamp with an offset' })
    @IsISO8601({ strict: true })
    date?: string;

    @ApiProperty({
        type: [CreateWorkoutSetDto],
        minItems: 1,
        maxItems: MAX_SETS_PER_ENTRY
    })
    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSize(MAX_SETS_PER_ENTRY)
    @ValidateNested({ each: true })
    @Type(() => CreateWorkoutSetDto)
    sets!: CreateWorkoutSetDto[];
}
