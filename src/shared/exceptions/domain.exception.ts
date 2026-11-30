import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { ErrorDetailType } from '~shared/types/error-detail.type';

const HTTP_STATUS_BY_ERROR_CODE: Record<ErrorCodeEnum, HttpStatus> = {
    [ErrorCodeEnum.VALIDATION_ERROR]: HttpStatus.BAD_REQUEST,
    [ErrorCodeEnum.UNSUPPORTED_UNIT]: HttpStatus.BAD_REQUEST,
    [ErrorCodeEnum.INVALID_DATE_RANGE]: HttpStatus.BAD_REQUEST,
    [ErrorCodeEnum.INVALID_CURSOR]: HttpStatus.BAD_REQUEST,
    [ErrorCodeEnum.CORS_ORIGIN_NOT_ALLOWED]: HttpStatus.FORBIDDEN,
    [ErrorCodeEnum.NOT_FOUND]: HttpStatus.NOT_FOUND,
    [ErrorCodeEnum.PAYLOAD_TOO_LARGE]: HttpStatus.PAYLOAD_TOO_LARGE,
    [ErrorCodeEnum.RATE_LIMITED]: HttpStatus.TOO_MANY_REQUESTS,
    [ErrorCodeEnum.INTERNAL_ERROR]: HttpStatus.INTERNAL_SERVER_ERROR
};

export class DomainException extends HttpException {
    constructor(
        readonly code: ErrorCodeEnum,
        message: string,
        readonly details: ErrorDetailType[] = []
    ) {
        super(message, HTTP_STATUS_BY_ERROR_CODE[code]);
    }
}
