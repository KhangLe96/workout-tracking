import { range, sortBy } from 'lodash';
import { parseArgs } from 'node:util';
import { PERF_USER_ID } from '~scripts/constants/perf.constant';
import { parseWholeNumberOption } from '~scripts/helpers/whole-number-option.helper';
import { BenchmarkOptionsType } from '~scripts/types/benchmark-options.type';
import { BenchmarkResultType } from '~scripts/types/benchmark-result.type';
import { BenchmarkScenarioType } from '~scripts/types/benchmark-scenario.type';
import { MAX_ENTRIES_PER_REQUEST, MAX_HISTORY_LIMIT, MAX_SETS_PER_ENTRY } from '~workout/constants/workout.constant';
import exercises from './data/exercises.json';

// Bulk writes go to another user, so they never change the history being measured.
const BULK_USER_ID = '0193b5c0-0000-7000-8000-00000000cafe';
const MIN_ENTRY_COUNT = 50_000;
const READ_TARGET_MS = 300;
const BULK_TARGET_MS = 500;
const LAST_PAGE_MAX_INCREASE_PERCENT = 20;
const API_PREFIX = '/api/v1';
const HISTORY_PATH = `${API_PREFIX}/users/${PERF_USER_ID}/workouts`;
const PERSONAL_RECORD_PATH = `${API_PREFIX}/users/${PERF_USER_ID}/personal-records?exercise=Bench%20Press`;

const DATE_FILTER = 'from=2024-01-01&to=2024-12-31';
const HISTORY_SCENARIOS = [
    { name: 'History, no filter', query: '', isFirstParallel: true, isLastParallel: true },
    { name: 'History, exercise', query: 'exercise=press', isFirstParallel: true, isLastParallel: true },
    { name: 'History, dates', query: DATE_FILTER },
    { name: 'History, muscle group', query: 'muscleGroup=chest', isLastParallel: true },
    { name: 'History, unit', query: 'unit=lb', isFirstPageOnly: true },
    { name: 'History, all filters', query: `exercise=press&${DATE_FILTER}&muscleGroup=chest&unit=lb` },
    { name: `History, limit=${MAX_HISTORY_LIMIT}`, query: `limit=${MAX_HISTORY_LIMIT}` },
    {
        name: `History, limit=${MAX_HISTORY_LIMIT} + exercise`,
        query: `limit=${MAX_HISTORY_LIMIT}&exercise=press`,
        isLastParallel: true
    }
];
const PERSONAL_RECORD_SCENARIOS = [
    { name: 'PR, all time', query: '', isParallel: true },
    { name: 'PR, one range', query: `&${DATE_FILTER}` },
    {
        name: 'PR, comparison',
        query: '&from=2025-01-01&to=2025-12-31&compareFrom=2024-01-01&compareTo=2024-12-31',
        isParallel: true
    },
    {
        name: 'PR, all-time comparison',
        query: '&from=2020-01-01&to=2026-12-31&compareFrom=2020-01-01&compareTo=2026-12-31'
    }
];

async function main(): Promise<void> {
    const options = parseOptions();
    await assertSeeded(options.baseUrl);

    const scenarios = await buildScenarios(options.baseUrl);
    const isParallelRun = options.concurrency > 1;
    const results: BenchmarkResultType[] = [];
    for (const scenario of scenarios.filter((scenario) => !isParallelRun || scenario.isParallel)) {
        results.push(await runScenario(scenario, options));
    }
    console.log(isParallelRun ? formatParallelTable(results) : formatTable(results));
}

function parseOptions(): BenchmarkOptionsType {
    const { values } = parseArgs({
        options: {
            requests: { type: 'string', default: '200' },
            warmup: { type: 'string', default: '20' },
            concurrency: { type: 'string', default: '1' },
            'base-url': { type: 'string', default: 'http://localhost:3000' }
        }
    });
    return {
        requests: parseWholeNumberOption('requests', values.requests as string),
        warmup: parseWholeNumberOption('warmup', values.warmup as string),
        concurrency: parseWholeNumberOption('concurrency', values.concurrency as string),
        baseUrl: values['base-url'] as string
    };
}

async function assertSeeded(baseUrl: string): Promise<void> {
    const { total } = await getPagination(baseUrl, `${HISTORY_PATH}?limit=1`);
    if (total < MIN_ENTRY_COUNT) {
        throw new Error(
            `User ${PERF_USER_ID} has ${total} entries, at least ${MIN_ENTRY_COUNT} are needed. Run seed:perf.`
        );
    }
}

async function buildScenarios(baseUrl: string): Promise<BenchmarkScenarioType[]> {
    const historyScenarios: BenchmarkScenarioType[] = [];
    for (const { name, query, isFirstPageOnly, isFirstParallel, isLastParallel } of HISTORY_SCENARIOS) {
        const firstPageName = `${name}, first page`;
        const path = `${HISTORY_PATH}?${query}`;
        historyScenarios.push({
            name: firstPageName,
            path,
            targetMs: READ_TARGET_MS,
            isParallel: Boolean(isFirstParallel)
        });
        if (isFirstPageOnly) {
            continue;
        }
        const { totalPages } = await getPagination(baseUrl, path);
        historyScenarios.push({
            name: `${name}, last page`,
            path: `${path}&page=${totalPages}`,
            targetMs: READ_TARGET_MS,
            firstPageName,
            isParallel: Boolean(isLastParallel)
        });
    }

    return [
        ...historyScenarios,
        ...PERSONAL_RECORD_SCENARIOS.map(({ name, query, isParallel }) => ({
            name,
            path: `${PERSONAL_RECORD_PATH}${query}`,
            targetMs: READ_TARGET_MS,
            isParallel: Boolean(isParallel)
        })),
        {
            name: `Bulk POST, ${MAX_ENTRIES_PER_REQUEST} × ${MAX_SETS_PER_ENTRY} sets`,
            path: `${API_PREFIX}/users/${BULK_USER_ID}/workouts`,
            body: buildBulkBody(),
            targetMs: BULK_TARGET_MS,
            isParallel: true
        }
    ];
}

async function getPagination(baseUrl: string, path: string): Promise<{ total: number; totalPages: number }> {
    return JSON.parse(await send(baseUrl, { path })).pagination;
}

function buildBulkBody(): string {
    return JSON.stringify({
        date: '2026-11-30',
        entries: range(MAX_ENTRIES_PER_REQUEST).map((entryIndex) => ({
            exerciseName: exercises[entryIndex % exercises.length].name,
            sets: range(MAX_SETS_PER_ENTRY).map((setIndex) => ({
                reps: 1 + (setIndex % 15),
                weight: 20 + setIndex * 2.5,
                unit: setIndex % 2 === 0 ? 'kg' : 'lb'
            }))
        }))
    });
}

async function runScenario(
    scenario: BenchmarkScenarioType,
    options: BenchmarkOptionsType
): Promise<BenchmarkResultType> {
    await sendAll(scenario, options, options.warmup);
    const start = performance.now();
    const times = sortBy(await sendAll(scenario, options, options.requests));
    const seconds = (performance.now() - start) / 1000;
    return {
        scenario,
        p50: getPercentile(times, 0.5),
        p95: getPercentile(times, 0.95),
        requestsPerSecond: times.length / seconds
    };
}

// Each worker sends its next request as soon as its last one finishes.
async function sendAll(
    scenario: BenchmarkScenarioType,
    { baseUrl, concurrency }: BenchmarkOptionsType,
    requestCount: number
): Promise<number[]> {
    const times: number[] = [];
    let startedCount = 0;
    await Promise.all(
        range(concurrency).map(async () => {
            while (startedCount < requestCount) {
                startedCount += 1;
                const start = performance.now();
                await send(baseUrl, scenario);
                times.push(performance.now() - start);
            }
        })
    );
    return times;
}

async function send(baseUrl: string, { path, body }: Pick<BenchmarkScenarioType, 'path' | 'body'>): Promise<string> {
    const isPost = body !== undefined;
    const response = await fetch(new URL(path, baseUrl), {
        method: isPost ? 'POST' : 'GET',
        headers: isPost ? { 'content-type': 'application/json' } : undefined,
        body
    });
    const text = await response.text();
    if (response.status !== (isPost ? 201 : 200)) {
        const hint = response.status === 429 ? ' Raise THROTTLE_LIMIT on the API and try again.' : '';
        throw new Error(`${path} answered ${response.status}.${hint} ${text}`);
    }
    return text;
}

function getPercentile(sortedTimes: number[], fraction: number): number {
    return sortedTimes[Math.ceil(fraction * sortedTimes.length) - 1];
}

function formatTable(results: BenchmarkResultType[]): string {
    const p95ByName = new Map(results.map(({ scenario, p95 }) => [scenario.name, p95]));
    return [
        '| Scenario | p50 (ms) | p95 (ms) | Target | Result |',
        '|---|---|---|---|---|',
        ...results.map(({ scenario, p50, p95 }) => {
            const { name, targetMs, firstPageName } = scenario;
            const timeResult = formatResult(p95 < targetMs);
            if (firstPageName === undefined) {
                return `| ${name} | ${p50.toFixed(1)} | ${p95.toFixed(1)} | p95 < ${targetMs} ms | ${timeResult} |`;
            }
            const increase = (p95 / (p95ByName.get(firstPageName) as number) - 1) * 100;
            const increaseResult = formatResult(increase <= LAST_PAGE_MAX_INCREASE_PERCENT);
            const target = `p95 < ${targetMs} ms; at most ${LAST_PAGE_MAX_INCREASE_PERCENT}% above first page`;
            return (
                `| ${name} | ${p50.toFixed(1)} | ${p95.toFixed(1)} | ${target} ` +
                `| ${timeResult}; ${increase > 0 ? '+' : ''}${increase.toFixed(1)}% ${increaseResult} |`
            );
        })
    ].join('\n');
}

function formatResult(isMet: boolean): string {
    return isMet ? 'pass' : '**miss**';
}

function formatParallelTable(results: BenchmarkResultType[]): string {
    return [
        '| Scenario | p50 (ms) | p95 (ms) | Requests/s |',
        '|---|---|---|---|',
        ...results.map(
            ({ scenario, p50, p95, requestsPerSecond }) =>
                `| ${scenario.name} | ${p50.toFixed(1)} | ${p95.toFixed(1)} | ${requestsPerSecond.toFixed(1)} |`
        )
    ].join('\n');
}

// Exits at once: in a parallel run the other workers may still be sending.
main().catch((error) => {
    console.error(error);
    process.exit(1);
});
