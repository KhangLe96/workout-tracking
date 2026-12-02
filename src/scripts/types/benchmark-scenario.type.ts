export type BenchmarkScenarioType = {
    name: string;
    path: string;
    // Present for a POST, absent for a GET.
    body?: string;
    targetMs: number;
    // Set on a last-page scenario: the first page it is compared with.
    firstPageName?: string;
    // Also measured when --concurrency is above 1.
    isParallel: boolean;
};
