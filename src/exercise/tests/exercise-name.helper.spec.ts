import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';

describe('normalizeExerciseName', () => {
    it('lowercases, trims and collapses internal whitespace', () => {
        expect(normalizeExerciseName('  Bench   PRESS ')).toBe('bench press');
    });

    it('collapses tabs and newlines into a single space', () => {
        expect(normalizeExerciseName('Overhead\t\nPress')).toBe('overhead press');
    });

    it('leaves an already-normalized name unchanged', () => {
        expect(normalizeExerciseName('squat')).toBe('squat');
    });
});
