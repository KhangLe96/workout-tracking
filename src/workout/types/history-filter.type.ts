export type HistoryFilterType = {
    userId: string;
    // Normalized but not yet LIKE-escaped; escaping is the repository's job.
    exerciseName?: string;
    from?: string;
    to?: string;
    // Trimmed and lowercased.
    muscleGroup?: string;
    offset: number;
    limit: number;
};
