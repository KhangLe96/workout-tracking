import { isNil } from 'lodash';
import { ValueTransformer } from 'typeorm';

export class NumericColumnTransformer implements ValueTransformer {
    to(value: number | null): number | null {
        return value;
    }

    // pg returns numeric as a string to avoid precision loss
    from(value: string | null): number | null {
        return isNil(value) ? null : Number(value);
    }
}
