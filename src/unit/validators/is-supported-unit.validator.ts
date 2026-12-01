import { ValidateBy, ValidationArguments, ValidationOptions } from 'class-validator';
import { ErrorCodeEnum } from '~shared/enums/error-code.enum';
import { SUPPORTED_UNIT_CODES } from '~unit/constants/unit-registry.constant';

export function IsSupportedUnit(validationOptions?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isSupportedUnit',
            validator: {
                validate: (value: unknown) => typeof value === 'string' && SUPPORTED_UNIT_CODES.includes(value),
                defaultMessage: ({ value }: ValidationArguments) =>
                    `Unsupported unit '${value}'. Supported: ${SUPPORTED_UNIT_CODES.join(', ')}`
            }
        },
        { ...validationOptions, context: { errorCode: ErrorCodeEnum.UNSUPPORTED_UNIT, ...validationOptions?.context } }
    );
}
