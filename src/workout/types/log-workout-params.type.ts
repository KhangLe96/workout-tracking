export type LogWorkoutParamsType = {
    userId: string;
    date?: string;
    timezone?: string;
    entries: {
        exerciseName: string;
        date?: string;
        sets: { reps: number; weight: number; unit: string }[];
    }[];
};
