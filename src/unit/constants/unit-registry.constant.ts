// Factor to kilograms. Adding a unit = one entry here + its tests (NFR19).
export const UNIT_REGISTRY: Readonly<Record<string, number>> = {
    kg: 1,
    lb: 0.45359237
};

export const SUPPORTED_UNIT_CODES: readonly string[] = Object.keys(UNIT_REGISTRY);
