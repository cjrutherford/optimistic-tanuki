# Let’s Go tutorial usability and completeness

December 12, 2026 · R08 learner review · Public release remains on hold

Every built-in lesson has reading material, something to try and a route onward or back to the course. The [lesson index](lessons.md) lists the 223 lessons in teaching order and links each one to its source. This review covers 59 modules across seven built-in courses. A deployment can also contain authored courses or stored versions that replace built-in tracks.

## What learners can do

| Course               | Lessons | Lessons with code |  Quiz | Written | Independent project | New self-check | What changed                                                                                                                                    |
| -------------------- | ------: | ----------------: | ----: | ------: | ------------------: | -------------: | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript           |      38 |                33 |     0 |       0 |                   0 |              5 | Distinguished runnable practice from reference snippets. Added checks on request handling, APIs, database types, library choice and deployment. |
| Go                   |      49 |                46 |     0 |       0 |                   0 |              3 | Placed 12 detail lessons after their four respective overviews. Added function declaration, multiple return and variadic practice.              |
| C++                  |      24 |                23 |     0 |       0 |                   0 |              1 | The final lesson asks when a failed prerequisite should stop a test.                                                                            |
| Rust                 |      25 |                24 |     0 |       0 |                   0 |              1 | Learners distinguish testing a public interface from testing private helpers.                                                                   |
| Tech Literacy        |      27 |                 0 |     1 |       4 |                   2 |             20 | Corrected forward references. Projects use private notes and fictional examples without screenshots or credentials.                             |
| Programming Concepts |      30 |                 0 |     3 |       4 |                   1 |             22 | Added prediction and tracing tasks. The counter project includes an expected result for two concurrent increments.                              |
| Systems Design       |      30 |                 0 |     3 |       6 |                   1 |             20 | Added design decisions and worked examples. The final project tests the design against a lost response.                                         |
| **Total**            | **223** |           **126** | **7** |  **14** |               **4** |         **72** | The 126 coding lessons include 164 exercises.                                                                                                   |

Self-checks ask a question before revealing a worked answer. They do not send answers to a grader. Independent projects explain how to finish offline. The site does not accept those uploads. Lesson reading progress remains separate from graded results.

## Verification

The [Chrome walkthrough](../../../../tools/learning/check-tutorials.cjs) passed in 14 course and viewport combinations. It started at each course’s first lesson and followed Next to the end at 390 × 850 and 1280 × 850. All 446 page visits checked the expected URL, lesson title and position, previous and next destinations, readable prose and horizontal page fit. It checked for code editors, answer controls or independent project instructions as applicable, opened every new answer by keyboard and checked each final course link. The production browser build used the actual learning service lesson reader with an in-memory built-in catalog and anonymous session, dashboard and progress fixtures. The service worker was disabled.

The focused service suite passed 90 tests including the full-catalog practice and navigation checks. Catalog coverage passed 54 tests. Client checks passed for drafts, challenges, routing and lesson interaction, and 16 activity component tests passed. Both production client and service builds passed. Loading the author editor on demand brought the initial bundle below the existing limit. Angular template and stylesheet warnings remain.

Run from the repository root with system Chrome installed.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx run learning-service:test --runInBand --testFile=app.service.spec.ts
pnpm nx run learning-domain:test --runInBand --testFile=catalog-coverage.spec.ts
pnpm nx run learning:test --runInBand --testFile='lesson.component.spec.ts|app.routes.spec.ts|code-draft.store.spec.ts|challenge-playground-modal.component.spec.ts|challenge-panel.component.spec.ts'
pnpm nx run learning-ui:test --runInBand --testFile=activity-answer.component.spec.ts
pnpm nx run learning-service:build
pnpm nx run learning:build:production
TS_NODE_PROJECT=apps/learning-service/tsconfig.app.json node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/learning/check-tutorials.cjs
```

## Remaining release checks

- Test real author and learner accounts through publication, enrollment, saving, returning and withdrawal. Verify saved progress, retries and grade isolation against PostgreSQL. Browser draft keys now include profile, offering and exercise. Unowned older drafts remain untouched and are never automatically loaded. Anonymous edits are temporary. Check logout, shared devices, offline cache behavior and account changes in multiple tabs.
- Run known passing and failing submissions for each exercise against the intended isolated runtimes. Verify written feedback and quiz scoring. Rendering an editor cannot establish that the example compiles or the grader teaches the right lesson.
- Observe first-time learners completing each course and record where they need help. Verify diagrams, keyboard and assistive technology, larger text, runner capacity, recovery and rollback on the intended deployment. No production change was made.
