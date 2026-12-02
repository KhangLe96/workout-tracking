// No unit: services work in kg only; display conversion happens in the mapper.
export type GetHistoryParamsType = {
    userId: string;
    exercise?: string;
    from?: string;
    to?: string;
    muscleGroup?: string;
    // 1-based
    page: number;
    limit: number;
};
