# Let’s Go tutorial usability and completeness

December 12, 2026 · R08 learner review · Public release remains on hold

Every built-in lesson has reading material, something to try and a route onward or back to the course. The [lesson index](lessons.md) lists the 293 lessons in teaching order and links each one to its source. This review covers 84 modules across 12 built-in courses. A deployment can also contain authored courses or stored versions that replace built-in tracks.

See the [course detail scorecard](depth.md) for the before and after ratings, the scope of each project and the remaining teaching gaps.

## What learners can do

| Course               | Lessons | In-app code lessons |   Quiz | Written | Project activity | Self-check | What changed                                                                                                                                    |
| -------------------- | ------: | ------------------: | -----: | ------: | ---------------: | ---------: | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript           |      38 |                  33 |      0 |       0 |                0 |          5 | Distinguished runnable practice from reference snippets. Added checks on request handling, APIs, database types, library choice and deployment. |
| Go                   |      49 |                  46 |      0 |       0 |                0 |          3 | Placed 12 detail lessons after their four respective overviews. Added function declaration, multiple return and variadic practice.              |
| C++                  |      24 |                  23 |      0 |       0 |                0 |          1 | The final lesson asks when a failed prerequisite should stop a test.                                                                            |
| Rust                 |      25 |                  24 |      0 |       0 |                0 |          1 | Learners distinguish testing a public interface from testing private helpers.                                                                   |
| Tech Literacy        |      27 |                   0 |      1 |       4 |                2 |         20 | Corrected forward references. Projects use private notes and fictional examples without screenshots or credentials.                             |
| Programming Concepts |      30 |                   0 |      3 |       4 |                1 |         22 | Added prediction and tracing tasks. The counter project includes an expected result for two concurrent increments.                              |
| Systems Design       |      30 |                   0 |      3 |       6 |                1 |         20 | Added design decisions and worked examples. The final project tests the design against a lost response.                                         |
| Zig                  |      14 |                   0 |     14 |       0 |                0 |          0 | Admit groups without exceeding capacity.                                                                                                        |
| Nim                  |      14 |                   0 |     14 |       0 |                0 |          0 | Average sensor readings while preserving real zeros.                                                                                            |
| Mojo with Python     |      14 |                   0 |     14 |       0 |                0 |          0 | Compute shipment sizes and call Python statistics from Mojo.                                                                                    |
| Kotlin               |      14 |                   0 |     14 |       0 |                0 |          0 | Calculate a receipt with optional quantities.                                                                                                   |
| Gleam                |      14 |                   0 |     14 |       0 |                0 |          0 | Parse and combine scores while handling bad input.                                                                                              |
| **Total**            | **293** |             **126** | **77** |  **14** |            **4** |     **72** | The 126 coding lessons include 164 exercises.                                                                                                   |

The project activity column counts dedicated activities. Nine programming courses also include an independent project in their lesson text. Self-checks ask a question before revealing a worked answer. They do not send answers to a grader. Independent projects explain how to finish offline. The site does not accept those uploads. Lesson reading progress remains separate from graded results.

## Exercise correctness

The [grading check](../../../../tools/learning/check-grading.cjs) pairs each exercise with a [reference solution](../../../../tools/learning/reference-solutions.json) and its unchanged starter. These fixtures live outside the applications. All 164 solutions passed and all 164 starters failed without timing out. The runner also rejected four compiling changes to the reference solutions. They gave a wrong component default, a wrong product of two negatives, a wrong temperature conversion and an HTTP 200 in place of 201.

| Runner     | Reference accepted | Starter rejected |
| ---------- | -----------------: | ---------------: |
| TypeScript |                 41 |               41 |
| Go         |                 71 |               71 |
| C++        |                 28 |               28 |
| Rust       |                 24 |               24 |

The checks used a local Docker runner with no network, a read-only root, 256 MiB of memory and 32 processes. The cold HTTP check originally timed out at 30 seconds. All 71 Go pairs passed in a local image derived from the cached runner with the new Dockerfile standard library build step and current runner files mounted read-only. Each submission had its own cache directory. The final channel and error checks also passed individually. The runner suite passed 62 tests and skipped two host Catch2 checks. The Docker C++ cases used the installed Catch2 runtime.

The service suite used simulated runner responses to check rejection, first credit and repeat credit for every exercise. It submitted a wrong answer, a correct answer and a repeat for each new quiz with in-memory records and checked the dashboard totals. All 57 quiz keys were checked against correct, empty, wrong and overselected answers. Hidden checks require an explicit passing result. A plain run earns no points.

This establishes a baseline for the examples. Some starters fail to compile. An output check cannot prove a particular algorithm was used, and a learner-written test can omit meaningful assertions. No exhaustive assessment of alternative solutions, concurrent awards or deliberate attempts to bypass the grader was performed.

## Local language practice

Each new course has five modules, fourteen runnable examples, fourteen prompts with worked answers, a guided project, an independent project and fourteen graded quizzes. The program runs on the learner’s machine. Only quiz answers are graded in Let’s Go. The original 50 programs and 20 additional beginner examples produced the stated output locally with Zig 0.15.2, Nim 2.2.4, Mojo 1.2.0 with Python 3.13, Kotlin/JVM 2.1.10 and Gleam 1.19.2 targeting JavaScript. The service build includes all 20 new lessons. The five opening modules introduce the purpose of each language, reading a program, naming values, tracing a calculation and making a decision. Ten later lessons now walk through the transition to functions, collections or Python integration. The dashboard test checks 14 graded answers per course, including repeat submissions. A focused Chrome check confirmed both code blocks, keyboard expansion of the worked answer and three answer controls on each page at both widths.

## Verification

The latest focused check followed all 70 local lessons at both widths for 140 page visits. The read-only preview also opened each new first lesson from the course list. These checks establish navigation and rendering. Beginner comprehension remains open.

Before the expansion, the [Chrome walkthrough](../../../../tools/learning/check-tutorials.cjs) passed in 24 course and viewport combinations. It started at each course’s first lesson and followed Next to the end at 390 × 850 and 1280 × 850. All 546 page visits checked the expected URL, lesson title and position, previous and next destinations, readable prose and horizontal page fit. It checked for code editors, answer controls or independent project instructions as applicable, opened every self-check by keyboard and checked each final course link. The production browser build used the actual learning service lesson reader with an in-memory built-in catalog and anonymous session, dashboard and progress fixtures. The service worker was disabled.

The focused service suite passed 99 tests including the full-catalog practice and navigation checks. Catalog coverage passed 65 tests. The browser check verified the introductory explanations, syntax tables and keyboard-operated predictions for all nine language courses. Client checks passed for drafts, challenges, routing and lesson interaction, and 16 activity component tests passed. Both production client and service builds passed. Loading the author editor on demand brought the initial bundle below the existing limit. Angular template and stylesheet warnings remain.

For a read-only preview after building the browser client, run `node tools/learning/course-preview.cjs` and open `http://127.0.0.1:4317/courses`. This serves the real course reader and built-in content without database access, login, grades, progress saves or a code runner.

Run from the repository root with system Chrome installed.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx run learning-service:test --runInBand --testFile=app.service.spec.ts
pnpm nx run learning-domain:test --runInBand --testFile='catalog-coverage.spec.ts|tutorial-content.spec.ts|grading.spec.ts'
pnpm nx run learning-runner:test
docker build -f apps/learning-runner/Dockerfile -t learning-grade:local .
LEARNING_RUNNER_IMAGE=learning-grade:local node tools/learning/check-grading.cjs
pnpm nx run learning:test --runInBand --testFile='lesson.component.spec.ts|app.routes.spec.ts|code-draft.store.spec.ts|challenge-playground-modal.component.spec.ts|challenge-panel.component.spec.ts'
pnpm nx run learning-ui:test --runInBand --testFile=activity-answer.component.spec.ts
pnpm nx run learning-service:build
pnpm nx run learning:build:production
TS_NODE_PROJECT=apps/learning-service/tsconfig.app.json node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/learning/check-tutorials.cjs
```

## Remaining release checks

- Test real author and learner accounts through publication, enrollment, saving, returning and withdrawal. Verify saved progress, retries and grade isolation against PostgreSQL. Browser draft keys now include profile, offering and exercise. Unowned older drafts remain untouched and are never automatically loaded. Anonymous edits are temporary. Check logout, shared devices, offline cache behavior and account changes in multiple tabs.
- Repeat the paired checks on the release image and target host. Add independent wrong solutions for more exercises and review feedback with first-time learners. Qualify written grading separately.
- Observe first-time learners completing each course and record where they need help. Verify diagrams, keyboard and assistive technology, larger text, runner capacity, recovery and rollback on the intended deployment. No production change was made.
