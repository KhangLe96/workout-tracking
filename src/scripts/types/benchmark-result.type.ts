import { BenchmarkScenarioType } from '~scripts/types/benchmark-scenario.type';

export type BenchmarkResultType = {
    scenario: BenchmarkScenarioType;
    p50: number;
    p95: number;
    requestsPerSecond: number;
};
