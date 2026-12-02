import { normalizeExerciseName } from '~exercise/helpers/exercise-name.helper';

describe('normalizeExerciseName', () => {
    it('lowercases and trims', () => {
        expect(normalizeExerciseName('  Bench PRESS ')).toBe('bench press');
    });

    it('keeps inner whitespace', () => {
        expect(normalizeExerciseName('Bench  Press')).toBe('bench  press');
    });

    it('leaves an already-normalized name unchanged', () => {
        expect(normalizeExerciseName('squat')).toBe('squat');
    });
});
