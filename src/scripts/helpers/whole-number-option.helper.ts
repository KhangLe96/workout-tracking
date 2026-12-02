export function parseWholeNumberOption(name: string, value: string, minimum = 1): number {
    const parsed = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < minimum) {
        throw new Error(`--${name} must be a whole number of at least ${minimum}, got '${value}'`);
    }
    return parsed;
}
