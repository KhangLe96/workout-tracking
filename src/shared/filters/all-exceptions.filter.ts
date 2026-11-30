import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
    ServiceUnavailableException
} from '@nestjs/common';
import { Response } from 'express';
import { isObject } from 'lodash';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DomainException } from '~shared/exceptions/domain.exception';
import { ErrorResponseType } from '~shared/types/error-response.type';

const GENERIC_VALIDATION_MESSAGE = 'Request validation failed.';
const PAYLOAD_TOO_LARGE_MESSAGE = 'Request body is too large.';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger(AllExceptionsFilter.name);

    catch(exception: unknown, host: ArgumentsHost): void {
        const response = host.switchToHttp().getResponse<Response>();
        // Only the health check throws 503; pass its terminus body through unchanged (it logs the failure itself).
        if (exception instanceof ServiceUnavailableException) {
            response.status(HttpStatus.SERVICE_UNAVAILABLE).json(exception.getResponse());
            return;
        }

        const requestId: string = response.locals.requestId;
        const domainException = this.toDomainException(exception);

        if (domainException.code === ErrorCodeEnum.INTERNAL_ERROR) {
            this.logger.error({
                message: 'Unhandled exception',
                requestId,
                stack: exception instanceof Error ? exception.stack : String(exception)
            });
        }

        const body: ErrorResponseType = {
            error: {
                code: domainException.code,
                message: domainException.message,
                details: domainException.details,
                requestId
            }
        };
        response.status(domainException.getStatus()).json(body);
    }

    private toDomainException(exception: unknown): DomainException {
        if (exception instanceof DomainException) {
            return exception;
        }
        if (exception instanceof HttpException) {
            return this.fromHttpException(exception);
        }
        if (this.isExposedHttpError(exception)) {
            return exception.status === HttpStatus.PAYLOAD_TOO_LARGE
                ? new DomainException(ErrorCodeEnum.PAYLOAD_TOO_LARGE, PAYLOAD_TOO_LARGE_MESSAGE)
                : new DomainException(ErrorCodeEnum.VALIDATION_ERROR, GENERIC_VALIDATION_MESSAGE);
        }
        return this.createInternalError();
    }

    private fromHttpException(exception: HttpException): DomainException {
        switch (exception.getStatus()) {
            case HttpStatus.NOT_FOUND:
                return new DomainException(ErrorCodeEnum.NOT_FOUND, 'Route not found.');
            case HttpStatus.PAYLOAD_TOO_LARGE:
                return new DomainException(ErrorCodeEnum.PAYLOAD_TOO_LARGE, PAYLOAD_TOO_LARGE_MESSAGE);
            case HttpStatus.TOO_MANY_REQUESTS:
                return new DomainException(ErrorCodeEnum.RATE_LIMITED, 'Too many requests, please retry later.');
            case HttpStatus.BAD_REQUEST:
                return new DomainException(
                    ErrorCodeEnum.VALIDATION_ERROR,
                    this.isJsonSyntaxError(exception) ? 'Request body is not valid JSON.' : GENERIC_VALIDATION_MESSAGE
                );
            default:
                return this.createInternalError();
        }
    }

    // Nest wraps body-parser's SyntaxError as `new BadRequestException(err.message)`, dropping the original error;
    // V8 JSON.parse messages always mention "JSON".
    private isJsonSyntaxError(exception: HttpException): boolean {
        return /\bJSON\b/.test(exception.message);
    }

    // body-parser errors other than SyntaxError reach the filter unwrapped, as `http-errors` objects.
    private isExposedHttpError(exception: unknown): exception is { status: number; expose: true } {
        return (
            isObject(exception) &&
            typeof (exception as { status?: unknown }).status === 'number' &&
            (exception as { expose?: unknown }).expose === true
        );
    }

    private createInternalError(): DomainException {
        return new DomainException(ErrorCodeEnum.INTERNAL_ERROR, 'An unexpected error occurred.');
    }
}
