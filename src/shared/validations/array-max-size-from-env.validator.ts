import { ARRAY_MAX_SIZE, ValidateBy, ValidationArguments, ValidationOptions } from 'class-validator';
import { once } from 'lodash';
import { validate } from '~shared/validations/environment-variables.validation';

// DTO decorators are defined before ConfigModule loads .env, so read the validated env on first use instead.
const getEnvironment = once(() => validate(process.env));

export function ArrayMaxSizeFromEnv(
    key: 'MAX_ENTRIES_PER_REQUEST' | 'MAX_SETS_PER_ENTRY',
    validationOptions?: ValidationOptions
): PropertyDecorator {
    return ValidateBy(
        {
            name: ARRAY_MAX_SIZE,
            validator: {
                validate: (value: unknown) => Array.isArray(value) && value.length <= getEnvironment()[key],
                defaultMessage: ({ property }: ValidationArguments) =>
                    `${property} must contain no more than ${getEnvironment()[key]} elements`
            }
        },
        validationOptions
    );
}
