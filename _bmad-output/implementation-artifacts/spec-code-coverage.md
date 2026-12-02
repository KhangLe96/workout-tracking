---
title: 'Code coverage reports'
type: 'chore'
created: '2026-12-03'
status: 'done'
baseline_commit: '97b84768000c784d7192e8db5adec69b723195bc'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The project has unit and e2e tests, but no command shows which code they run. Each test type alone gives an incomplete picture.

**Approach:** Add three commands that measure coverage: unit only, e2e only, and both combined. The combined command runs both test groups in one Jest run, so Jest produces the total itself.

## Boundaries & Constraints

**Always:**
- Use the Jest already installed.
- Use the same rules in all three commands for which files count.
- Count files that no test loads, so untested code shows up as 0%.
- Save reports in separate folders under `coverage/`, which Git already ignores.

**Ask First:**
- Installing a package.
- Changing `jest.json` or `jest-e2e.json`.
- Leaving out more files than the list below.

**Never:**
- Add or change tests.
- Change application code.
- Set a minimum percentage.
- Change CI or the existing test commands.
- Touch the user's uncommitted files, or commit anything.

**Files that count:** all `src/**/*.ts`, except:
- test files and test helpers: `src/**/tests/**`
- migrations: `src/**/migrations/**`
- seed and benchmark scripts: `src/scripts/**`
- the startup file: `src/main.ts`

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Unit only | `npm run test:cov:unit`, Docker off | Unit tests pass; report in `coverage/unit` | N/A |
| E2e only | `npm run test:cov:e2e`, Docker on | E2e tests pass; report in `coverage/e2e` | N/A |
| Combined | `npm run test:cov`, Docker on | All tests run once; total in `coverage/all` | N/A |
| Docker off | `npm run test:cov` | No passing result | Exits with an error |
| A test fails | Any coverage command | Failure is shown | Exits with an error |
| Low coverage | Any coverage command | Percentage is shown | Exits successfully |

</frozen-after-approval>

## Code Map

- `package.json` -- existing test commands; new ones go beside them
- `jest.json` -- unit test settings; reuse unchanged
- `jest-e2e.json` -- e2e settings, including the test database; reuse unchanged
- `src/shared/tests/global-setup.ts` -- starts PostgreSQL for e2e tests; reuse unchanged
- `README.md` -- its "Testing" section lists the test commands
- `.gitignore`, `.dockerignore` -- already ignore `coverage`; no change

## Tasks & Acceptance

**Execution:**
- [x] `jest-coverage.json` -- create it; list both existing configs as `projects`, and set the files that count, `testTimeout: 100000`, `forceExit: true`, and the `text` and `html` reports -- keeps the rules in one place
- [x] `package.json` -- add `test:cov`, `test:cov:unit` and `test:cov:e2e`; all use `jest-coverage.json`, the single-type commands select one project, and runs with e2e use `--runInBand` -- gives one command per report
- [x] `README.md` -- list the three commands in "Testing", with report folders and Docker needs -- makes them easy to find

**Acceptance Criteria:**
- Given any coverage command passes, when the user opens `index.html` in its report folder, then they can see coverage line by line.
- Given a counted file that no test loads, such as `src/shared/database/data-source.ts`, when coverage runs, then that file appears in the report.
- Given the change is complete, when the user runs `npm run test:unit` or `npm run test:e2e`, then it works as before and creates no coverage report.
- Given the change is complete, when the user checks Git, then no report files appear and `package-lock.json` is unchanged.

## Spec Change Log

## Design Notes

**Why one Jest run:** adding or averaging two percentages gives a wrong total, because both test types can run the same line. One run counts each line once.

**Already tested:** a trial using command-line options passed all 120 tests with no new package. It reported 96.2% of statements, 80% of branches (the paths an `if` can take), 93.5% of functions and 96.0% of lines. Putting those options in `jest-coverage.json` is not tested yet.

**Known side effect:** the trial printed four "Unknown option" warnings about `testTimeout` and `forceExit`. Jest accepts these only as whole-run settings, so it ignores them in the two reused configs. The new config sets them for the whole run. Removing the warnings would mean editing the existing configs.

## Verification

**Commands:**
- `npm run test:cov:unit` -- expected: passes with Docker off; creates `coverage/unit/index.html`
- `npm run test:cov:e2e` -- expected: passes; creates `coverage/e2e/index.html`
- `npm run test:cov` -- expected: all 120 tests pass; totals close to the trial; creates `coverage/all/index.html`
- `npm run lint && npm run typecheck && npm test` -- expected: all pass
- `git status --short` -- expected: only this spec, `jest-coverage.json`, `package.json` and `README.md` are new changes

## Suggested Review Order

**One combined run**

- Both test groups run together, so Jest calculates one total.
  [`jest-coverage.json:3`](../../jest-coverage.json#L3)

- These rules decide which files count in every report.
  [`jest-coverage.json:7`](../../jest-coverage.json#L7)

- Timeout and forced exit must be set for the whole run.
  [`jest-coverage.json:4`](../../jest-coverage.json#L4)

**Commands**

- Three commands share the settings but save reports in separate folders.
  [`package.json:24`](../../package.json#L24)

**Documentation**

- Lists the commands, Docker needs, report locations and excluded files.
  [`README.md:184`](../../README.md#L184)
