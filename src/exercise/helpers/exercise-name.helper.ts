// The single rule for exercise identity: logging, PR lookup, history filter and seed all use it.
export function normalizeExerciseName(name: string): string {
    return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
