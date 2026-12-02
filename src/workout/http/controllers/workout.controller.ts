import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiPayloadTooLargeResponse,
    ApiTags
} from '@nestjs/swagger';
import { ErrorResponseDto } from '~shared/http/dto/error-response.dto';
import { UserParamDto } from '~shared/http/dto/user-param.dto';
import { CreateWorkoutResponseDto } from '~workout/http/dto/create-workout-response.dto';
import { CreateWorkoutDto } from '~workout/http/dto/create-workout.dto';
import { WorkoutHistoryQueryDto } from '~workout/http/dto/workout-history-query.dto';
import { WorkoutHistoryResponseDto } from '~workout/http/dto/workout-history-response.dto';
import { WorkoutEntryResponseMapper } from '~workout/http/mappers/workout-entry-response.mapper';
import { WorkoutService } from '~workout/services/workout.service';

@ApiTags('workouts')
@Controller('users/:userId/workouts')
export class WorkoutController {
    constructor(
        private readonly workoutService: WorkoutService,
        private readonly workoutEntryResponseMapper: WorkoutEntryResponseMapper
    ) {}

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiCreatedResponse({ type: CreateWorkoutResponseDto })
    @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'VALIDATION_ERROR or UNSUPPORTED_UNIT' })
    @ApiPayloadTooLargeResponse({ type: ErrorResponseDto, description: 'PAYLOAD_TOO_LARGE' })
    async create(@Param() { userId }: UserParamDto, @Body() dto: CreateWorkoutDto): Promise<CreateWorkoutResponseDto> {
        const entries = await this.workoutService.logWorkout({ userId, ...dto });
        return { data: entries.map((entry) => this.workoutEntryResponseMapper.toResponse(entry)) };
    }

    @Get()
    @ApiOkResponse({ type: WorkoutHistoryResponseDto })
    @ApiBadRequestResponse({
        type: ErrorResponseDto,
        description: 'VALIDATION_ERROR, UNSUPPORTED_UNIT or INVALID_DATE_RANGE'
    })
    async list(
        @Param() { userId }: UserParamDto,
        @Query() { unit, ...query }: WorkoutHistoryQueryDto
    ): Promise<WorkoutHistoryResponseDto> {
        const { entries, total } = await this.workoutService.getHistory({ userId, ...query });
        const totalPages = Math.ceil(total / query.limit);
        return {
            data: entries.map((entry) => this.workoutEntryResponseMapper.toResponse(entry, unit)),
            pagination: { page: query.page, limit: query.limit, total, totalPages, hasMore: query.page < totalPages }
        };
    }
}
