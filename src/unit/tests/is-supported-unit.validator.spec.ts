import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { validationExceptionFactory } from '~shared/validations/validation-exception.factory';
import { IsSupportedUnit } from '~unit/validators/is-supported-unit.validator';

class WeightInput {
    @IsSupportedUnit()
    unit!: string;
}

function validateUnit(unit: unknown) {
    return validateSync(plainToInstance(WeightInput, { unit }));
}

describe('IsSupportedUnit', () => {
    it.each(['kg', 'lb'])('accepts %p', (unit) => {
        expect(validateUnit(unit)).toHaveLength(0);
    });

    it('rejects an unknown unit with the supported list and the UNSUPPORTED_UNIT code', () => {
        const [error] = validateUnit('stn');

        expect(error.constraints?.isSupportedUnit).toBe("Unsupported unit 'stn'. Supported: kg, lb");
        expect(error.contexts?.isSupportedUnit.errorCode).toBe(ErrorCodeEnum.UNSUPPORTED_UNIT);
    });

    it('maps to an UNSUPPORTED_UNIT domain exception', () => {
        const exception = validationExceptionFactory(validateUnit('stn'));

        expect(exception.code).toBe(ErrorCodeEnum.UNSUPPORTED_UNIT);
        expect(exception.details).toEqual([
            { field: 'unit', issue: "Unsupported unit 'stn'. Supported: kg, lb", code: ErrorCodeEnum.UNSUPPORTED_UNIT }
        ]);
    });
});
