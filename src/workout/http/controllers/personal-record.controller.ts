import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { PersonalRecordQueryDto } from '~workout/http/dto/personal-record-query.dto';
import { PersonalRecordResponseDto } from '~workout/http/dto/personal-record-response.dto';
import { PersonalRecordResponseMapper } from '~workout/http/mappers/personal-record-response.mapper';
import { PersonalRecordService } from '~workout/services/personal-record.service';
import { ErrorResponseDto } from '~shared/http/dto/error-response.dto';
import { UserParamDto } from '~shared/http/dto/user-param.dto';

@ApiTags('personal-records')
@Controller('users/:userId/personal-records')
export class PersonalRecordController {
    constructor(
        private readonly personalRecordService: PersonalRecordService,
        private readonly personalRecordResponseMapper: PersonalRecordResponseMapper
    ) {}

    @Get()
    @ApiOkResponse({ type: PersonalRecordResponseDto })
    @ApiBadRequestResponse({
        type: ErrorResponseDto,
        description: 'VALIDATION_ERROR, UNSUPPORTED_UNIT or INVALID_DATE_RANGE'
    })
    async get(
        @Param() { userId }: UserParamDto,
        @Query() { unit, ...query }: PersonalRecordQueryDto
    ): Promise<PersonalRecordResponseDto> {
        const result = await this.personalRecordService.getPersonalRecords({ userId, ...query });
        return this.personalRecordResponseMapper.toResponse(result, unit);
    }
}
