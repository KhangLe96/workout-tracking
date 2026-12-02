// Factor to kilograms.
export const UNIT_REGISTRY: Readonly<Record<string, number>> = {
    kg: 1,
    lb: 0.45359237
};

// The unit every weight is normalized to, and the default for responses that need one unit.
export const BASE_UNIT_CODE = 'kg';

export const SUPPORTED_UNIT_CODES: readonly string[] = Object.keys(UNIT_REGISTRY);
