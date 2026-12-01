import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsISO8601, IsString, Matches, ValidateIf, ValidateNested } from 'class-validator';
import { ArrayMaxSizeFromEnv } from '~shared/validations/array-max-size-from-env.validator';
import { WORKOUT_DATE_PATTERN } from '~workout/constants/workout.constant';
import { CreateWorkoutSetDto } from '~workout/http/dto/create-workout-set.dto';

export class CreateWorkoutEntryDto {
    @ApiProperty({
        description: 'Matched to the exercise catalog case- and whitespace-insensitively',
        example: 'Bench Press'
    })
    @IsString()
    @Matches(/\S/, { message: 'exerciseName must not be blank' })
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
        description: 'At least 1, at most MAX_SETS_PER_ENTRY (default 20)'
    })
    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSizeFromEnv('MAX_SETS_PER_ENTRY')
    @ValidateNested({ each: true })
    @Type(() => CreateWorkoutSetDto)
    sets!: CreateWorkoutSetDto[];
}
