# AI Workflow

## Tools

I used **Claude Code** (Claude Opus 5.5) with the **BMad workflow** (https://github.com/bmad-code-org/BMAD-METHOD), a set of ready-made agent instructions that goes
from product plan to code.

| Purpose       | How AI was used                                  |
| ------------- | ------------------------------------------------ |
| Architecture  | drafted the PRD, architecture, epics and stories |
| Coding        | built one story at a time                        |
| Testing       | wrote the unit and e2e tests                     |
| Debugging     | found the causes of failing tests                |
| Documentation | drafted the README and kept the plans up to date |

## Wrong or suboptimal output, and how I corrected it

### 1. A workout could name an exercise that doesn't exist

-   **AI output:** `workout_entry` had no foreign key to `exercise`. They were matched by name only, so unknown
    exercises were accepted.
-   **Correction:** I made `workout_entry.exerciseName` a foreign key to `exercise.normalizedName`. Every workout log
    now belongs to a real exercise, and an unknown name gets a `400`.
-   **Commit:** `3e7128f`

### 2. The exercise search couldn't use an index

-   **AI output:** `findHistoryPage` ran `ILIKE '%name%'` on `workout_entry.exerciseName`. An index on that column can't
    serve this search, so Postgres checked the name on the user's workouts one by one.
-   **Correction:** I changed the query to search the small `exercise` table first, then pick workouts by exact name, so
    the index can be used. With 100,000 entries, the last page's p95 dropped from 216.7 ms to 26.2 ms.
-   **Commit:** `86b816c`

## Rejected suggestions

### 1. NestJS 12

-   **AI suggestion:** start with NestJS 12.
-   **Why I rejected it:** it brings new tools such as Vitest and oxlint. Keeping ESLint and Jest needed custom code. I
    chose NestJS 10.

### 2. A separate module for personal records

-   **AI suggestion:** put personal records in their own module.
-   **Why I rejected it:** their logic depends on the workout tables. I moved them into `WorkoutModule`.
-   **Commit:** `cf279b4`

## Prompting strategy

I mainly used BMAD framework and its skills to craft prompts for Claude Code

### BMad flow

Each step writes a file that gives the next step its context.

| Step                   | BMad skill                      | Output                                    |
| ---------------------- | ------------------------------- | ----------------------------------------- |
| 1. Requirements        | `bmad-create-prd`               | `prd.md`                                  |
| 2. Design              | `bmad-create-architecture`      | `architecture.md`                         |
| 3. Break down the work | `bmad-create-epics-and-stories` | `epics.md`                                |
| 4. Plan the sprint     | `bmad-sprint-planning`          | `sprint-status.yaml`                      |
| 5. Write one story     | `bmad-create-story`             | a story file with rules, tasks and traps  |
| 6. Build it            | `bmad-dev-story`                | code and tests                            |
| 7. AI review           | `bmad-code-review`              | a list of findings                        |
| 8. My review           | –                               | a `fix(…)` commit when changes are needed |

Steps 5–8 repeat for each story.

For small changes outside the stories, I used `bmad-quick-dev`. It asks questions, writes a short plan for me to
approve, builds the change and runs an AI review. I used it to add the
[code coverage commands](_bmad-output/implementation-artifacts/spec-code-coverage.md).

### How I prompt

-   **Full context:** The AI works from the PRD, the architecture and a detailed story file
    ([`_bmad-output/`](_bmad-output)).
-   **Small tasks:** One story at a time, and one review request at a time. A small task helps avoid context rot and
    facilitate the code review.
-   **Rules file:** [`CLAUDE.md`](CLAUDE.md) holds the code rules. I add to it when a review finds something new.
-   **Persistent memory:** Claude Code keeps notes between sessions, so I don't repeat the same corrections.
-   **Review:** I check AI code before I commit it. `fix(…)` commits that follow a `feat(…)` commit show the changes.
