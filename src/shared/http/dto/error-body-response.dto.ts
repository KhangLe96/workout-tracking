import { ApiProperty } from '@nestjs/swagger';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { ErrorDetailResponseDto } from '~shared/http/dto/error-detail-response.dto';

export class ErrorBodyResponseDto {
    @ApiProperty({ enum: ErrorCodeEnum, enumName: 'ErrorCodeEnum', example: ErrorCodeEnum.VALIDATION_ERROR })
    code!: ErrorCodeEnum;

    @ApiProperty({ example: 'Request validation failed.' })
    message!: string;

    @ApiProperty({ type: [ErrorDetailResponseDto] })
    details!: ErrorDetailResponseDto[];

    @ApiProperty({ example: '3f1c2a9e-6b7d-4e8f-9a0b-1c2d3e4f5a6b' })
    requestId!: string;
}
