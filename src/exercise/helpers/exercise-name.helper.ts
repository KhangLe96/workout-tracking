// The single rule for exercise identity: logging, PR lookup, history filter and seed all use it.
// Trim and lower-case only: inner whitespace is kept, so 'bench  press' and 'bench press' are different exercises.
export function normalizeExerciseName(name: string): string {
    return name.trim().toLowerCase();
}
