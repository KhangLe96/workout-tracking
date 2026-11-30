import 'reflect-metadata';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { DomainException } from '~shared/exceptions/domain.exception';
import { validationExceptionFactory } from '~shared/validation/validation-exception.factory';
import {
    LimitedEntriesFixtureDto,
    NestedWorkoutFixtureDto,
    UnsupportedUnitFixtureDto
} from '~shared/tests/mocks/nested-validation.dto';

async function buildException<T extends object>(dto: ClassConstructor<T>, plain: object): Promise<DomainException> {
    const errors = await validate(plainToInstance(dto, plain), { whitelist: true, forbidNonWhitelisted: true });
    return validationExceptionFactory(errors);
}

describe('validationExceptionFactory', () => {
    it('flattens nested errors into an indexed field path', async () => {
        const exception = await buildException(NestedWorkoutFixtureDto, {
            entries: [{ sets: [{ unit: 'kg' }] }, { sets: [{ unit: 'stone' }] }]
        });

        expect(exception.getStatus()).toBe(400);
        expect(exception.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
        expect(exception.message).toBe('Request validation failed.');
        expect(exception.details).toEqual([
            {
                field: 'entries[1].sets[0].unit',
                issue: 'unit must be one of the following values: kg, lb',
                code: ErrorCodeEnum.VALIDATION_ERROR
            }
        ]);
    });

    it('joins several constraint messages of one field with "; "', async () => {
        const exception = await buildException(NestedWorkoutFixtureDto, { entries: [{ sets: [{ unit: 5 }] }] });

        expect(exception.details).toHaveLength(1);
        expect(exception.details[0].field).toBe('entries[0].sets[0].unit');
        expect(exception.details[0].issue.split('; ')).toHaveLength(2);
    });

    it('uses the constraint context errorCode and returns UNSUPPORTED_UNIT when it is the only code', async () => {
        const exception = await buildException(UnsupportedUnitFixtureDto, { unit: 'stone', name: 'bench' });

        expect(exception.getStatus()).toBe(400);
        expect(exception.code).toBe(ErrorCodeEnum.UNSUPPORTED_UNIT);
        expect(exception.details).toEqual([
            { field: 'unit', issue: expect.any(String), code: ErrorCodeEnum.UNSUPPORTED_UNIT }
        ]);
    });

    it('returns VALIDATION_ERROR when UNSUPPORTED_UNIT is mixed with other errors', async () => {
        const exception = await buildException(UnsupportedUnitFixtureDto, { unit: 'stone' });

        expect(exception.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
        expect(exception.details.map((detail) => detail.code)).toEqual([
            ErrorCodeEnum.UNSUPPORTED_UNIT,
            ErrorCodeEnum.VALIDATION_ERROR
        ]);
    });

    it('maps ArrayMaxSize to 413 PAYLOAD_TOO_LARGE', async () => {
        const exception = await buildException(LimitedEntriesFixtureDto, { items: [1, 2, 3] });

        expect(exception.getStatus()).toBe(413);
        expect(exception.code).toBe(ErrorCodeEnum.PAYLOAD_TOO_LARGE);
        expect(exception.details).toEqual([
            { field: 'items', issue: expect.any(String), code: ErrorCodeEnum.PAYLOAD_TOO_LARGE }
        ]);
    });

    it('reports a non-whitelisted property as a VALIDATION_ERROR detail', async () => {
        const exception = await buildException(LimitedEntriesFixtureDto, { items: [], extra: true });

        expect(exception.code).toBe(ErrorCodeEnum.VALIDATION_ERROR);
        expect(exception.details).toEqual([
            { field: 'extra', issue: 'property extra should not exist', code: ErrorCodeEnum.VALIDATION_ERROR }
        ]);
    });
});
