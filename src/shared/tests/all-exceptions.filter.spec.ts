import {
    ArgumentsHost,
    BadRequestException,
    ForbiddenException,
    Logger,
    NotFoundException,
    PayloadTooLargeException
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DomainException } from '~shared/exceptions/domain.exception';
import { AllExceptionsFilter } from '~shared/filters/all-exceptions.filter';

const requestId = 'req-123';

function catchException(exception: unknown) {
    const response = {
        locals: { requestId },
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
    };
    const host = { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost;

    new AllExceptionsFilter().catch(exception, host);

    return { status: response.status.mock.calls[0][0], body: response.json.mock.calls[0][0] };
}

function createHttpError(status: number, message: string): Error {
    return Object.assign(new Error(message), { status, statusCode: status, expose: true, type: 'some.type' });
}

describe('AllExceptionsFilter', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it('serializes a DomainException with its own status, code, message and details', () => {
        const details = [{ field: 'cursor', issue: 'is invalid', code: ErrorCodeEnum.INVALID_CURSOR }];

        const result = catchException(new DomainException(ErrorCodeEnum.INVALID_CURSOR, 'Cursor is invalid.', details));

        expect(result).toEqual({
            status: 400,
            body: { error: { code: ErrorCodeEnum.INVALID_CURSOR, message: 'Cursor is invalid.', details, requestId } }
        });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('maps a 404 HttpException to NOT_FOUND without echoing the path', () => {
        const result = catchException(new NotFoundException('Cannot GET /api/v1/secret-path'));

        expect(result).toEqual({
            status: 404,
            body: { error: { code: ErrorCodeEnum.NOT_FOUND, message: 'Route not found.', details: [], requestId } }
        });
    });

    it('maps a 413 HttpException to PAYLOAD_TOO_LARGE', () => {
        const result = catchException(new PayloadTooLargeException());

        expect(result.status).toBe(413);
        expect(result.body.error).toMatchObject({
            code: ErrorCodeEnum.PAYLOAD_TOO_LARGE,
            message: 'Request body is too large.'
        });
    });

    it('maps a ThrottlerException to RATE_LIMITED', () => {
        const result = catchException(new ThrottlerException());

        expect(result.status).toBe(429);
        expect(result.body.error).toMatchObject({
            code: ErrorCodeEnum.RATE_LIMITED,
            message: 'Too many requests, please retry later.'
        });
    });

    it('maps a malformed-JSON BadRequestException to VALIDATION_ERROR', () => {
        const result = catchException(new BadRequestException(`Expected property name or '}' in JSON at position 1`));

        expect(result.status).toBe(400);
        expect(result.body.error).toMatchObject({
            code: ErrorCodeEnum.VALIDATION_ERROR,
            message: 'Request body is not valid JSON.'
        });
    });

    it('maps any other 400 HttpException to a generic VALIDATION_ERROR', () => {
        const result = catchException(new BadRequestException('Validation failed (uuid is expected)'));

        expect(result.status).toBe(400);
        expect(result.body.error).toMatchObject({
            code: ErrorCodeEnum.VALIDATION_ERROR,
            message: 'Request validation failed.'
        });
    });

    it('maps an exposed http-errors 413 to PAYLOAD_TOO_LARGE', () => {
        const result = catchException(createHttpError(413, 'request entity too large'));

        expect(result.status).toBe(413);
        expect(result.body.error.code).toBe(ErrorCodeEnum.PAYLOAD_TOO_LARGE);
    });

    it('maps any other exposed http-errors 4xx to 400 VALIDATION_ERROR', () => {
        const result = catchException(createHttpError(415, 'unsupported charset "UTF-7"'));

        expect(result.status).toBe(400);
        expect(result.body.error).toMatchObject({
            code: ErrorCodeEnum.VALIDATION_ERROR,
            message: 'Request validation failed.'
        });
    });

    it('maps a raw Error to 500 INTERNAL_ERROR without leaking and logs it once with its stack', () => {
        const result = catchException(new Error('SELECT secret FROM internal'));

        expect(result).toEqual({
            status: 500,
            body: {
                error: {
                    code: ErrorCodeEnum.INTERNAL_ERROR,
                    message: 'An unexpected error occurred.',
                    details: [],
                    requestId
                }
            }
        });
        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(errorSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                message: 'Unhandled exception',
                requestId,
                stack: expect.stringContaining('SELECT')
            })
        );
    });

    it('maps any other HttpException to 500 INTERNAL_ERROR', () => {
        const result = catchException(new ForbiddenException());

        expect(result.status).toBe(500);
        expect(result.body.error.code).toBe(ErrorCodeEnum.INTERNAL_ERROR);
        expect(errorSpy).toHaveBeenCalledTimes(1);
    });
});
