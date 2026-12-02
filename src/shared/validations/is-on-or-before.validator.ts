import { ValidateBy, ValidationArguments, ValidationOptions } from 'class-validator';
import { isNil } from 'lodash';

export function IsOnOrBefore(property: string, validationOptions?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isOnOrBefore',
            constraints: [property],
            validator: {
                // YYYY-MM-DD strings compare correctly as strings; a missing bound always passes.
                validate: (value: unknown, args: ValidationArguments) => {
                    const other = (args.object as Record<string, unknown>)[property];
                    return isNil(other) || typeof value !== 'string' || typeof other !== 'string' || value <= other;
                },
                defaultMessage: ({ property: own }: ValidationArguments) => `${own} must be on or before ${property}`
            }
        },
        validationOptions
    );
}
