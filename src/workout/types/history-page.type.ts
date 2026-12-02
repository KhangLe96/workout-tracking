import { WorkoutEntryWithExerciseType } from '~workout/types/workout-entry-with-exercise.type';

export type HistoryPageType = {
    entries: WorkoutEntryWithExerciseType[];
    // Entries matching the filters across all pages.
    total: number;
};
