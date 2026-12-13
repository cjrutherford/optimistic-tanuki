# How much detail does each Let’s Go course provide?

December 12, 2026 · Editorial review against the published course outcomes

Seven courses scored 7 or below at commit `d8f938f0a`. The five new introductions led a learner through one worked project but gave little opportunity to debug, test or solve a fresh problem. Several TypeScript and Rust lessons showed syntax without tracing what happened when the input changed.

I assessed the [built-in lesson inventory](lessons.md), the exercises and the assigned projects. I weighted five teaching questions equally. Each earns up to two points, with partial credit for uneven coverage.

1. Does the course explain its purpose and operating model? A language course must explain the design choices, the build or execution path and the trade-offs a programmer encounters.
2. Does it teach readers how to interpret unfamiliar notation? For programming this includes how syntax expresses types, control flow, data movement and failure.
3. Can learners follow the sequence, reproduce a worked example and explain the expected result?
4. Can they diagnose a plausible failure or test a boundary?
5. Can they solve a different problem and check their work independently?

A 9 means strong coverage of the stated outcome with one point of remaining gaps. For the five short courses the outcome is an introductory project in a particular language. The rating does not imply complete language coverage. This is a course-level judgment. Individual lessons vary, and the [verification record](README.md) distinguishes executable checks from editorial assessment.

| Course                                                  | Before |     Now | Evidence and remaining gap                                                                                                                                                                                                          |
| ------------------------------------------------------- | -----: | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [TypeScript](lessons.md#typescript)                     |      7 |       9 | Sixteen additional practice cases cover topics from runtime import resolution to typed test doubles. The final import report checks malformed data and strict compilation. Framework examples still require separate project setup. |
| [Go](lessons.md#go)                                     |      8 |       9 | Fourteen additional cases include control flow, encoding and concurrent updates. The word counter asks who closes each channel and tests an empty input. Scheduling failures remain difficult to reproduce on demand.               |
| [C++](lessons.md#c)                                     |      8 |       9 | The reading log combines vector ownership, rollback, object lifetime and exception tests. Learners still need their own setup to compare toolchains and allocation behavior.                                                        |
| [Rust](lessons.md#rust)                                 |      7 |       9 | Thirteen new cases trace moves, borrows, missing values and channel shutdown. A parsing project tests overflow in both build modes. More guided practice with compiler diagnostics would help.                                      |
| [Tech Literacy](lessons.md#tech-literacy)               |      9 |       9 | Fictional account recovery and a private maintenance plan already ask for applied decisions. Device-specific variations still require judgment.                                                                                     |
| [Programming Concepts](lessons.md#programming-concepts) |      9 |       9 | Learners predict behavior and design two ways to protect a counter. The comparison is mainly conceptual and needs an additional language environment for execution.                                                                 |
| [Systems Design](lessons.md#systems-design)             |      9 |       9 | Failure cases build toward a design note about ownership, duplicate awards and limits of proof. There is no live load or failure lab.                                                                                               |
| [Zig](lessons.md#zig)                                   |      5 | Pending | A capacity example grows into value versus pointer semantics, optional search, parse errors, a test of state after rejection and a first-fit dispatcher. Allocation strategies are outside the exercise.                            |
| [Nim](lessons.md#nim)                                   |      5 | Pending | Sensor data introduces named records, safe parsing, mutation, assertions and a streak calculation that preserves missing days. File-based ingestion would be a useful extension.                                                    |
| [Mojo with Python](lessons.md#mojo-with-python)         |      6 | Pending | Typed loops and validation lead to Python JSON, a cross-check that shows how two calculations can agree and still be wrong, and a batch report. Python environment troubleshooting is introductory.                                 |
| [Kotlin](lessons.md#kotlin)                             |      6 | Pending | Data copies, sealed outcomes, grouping and discount boundary checks culminate in a checkout with bad inputs. The examples stay with the command-line JVM.                                                                           |
| [Gleam](lessons.md#gleam)                               |      6 | Pending | Custom types, guarded cases, recursive search and a two-value fold lead to a scoreboard with skips and rejected entries. The examples use the JavaScript target only.                                                               |

## What changed in language instruction

Learner feedback showed the earlier 9s for the five local courses overstated their accessibility. Each now has four additional opening lessons before the original project. A new reader should be able to describe the trade-off the language makes, trace the first example aloud, predict a change and repair a small mistake without help. Keep these scores pending until a beginner has tried those tasks. The nine opening lessons now pair a design decision with a concrete prediction, a runtime explanation and an annotated reading of the first program. The 39 modules in the original four language courses introduce syntax in their first lessons. Each of the 50 lessons across the newer five has a syntax guide. That is 89 distinct guides.

| Opening lesson                                                                                                      | Question to answer after reading                                                         |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [TypeScript](../../../../apps/learning-service/src/assets/content/letsgots/modules/basics/01-hello-world.md)        | Why can the checker reject a call that JavaScript can execute?                           |
| [Go](../../../../apps/learning-service/src/assets/content/letsgogo/modules/basics/01-hello-world.md)                | Why can a background greeting disappear when main returns?                               |
| [C++](../../../../apps/learning-service/src/assets/content/letsgocpp/modules/basics/01-hello-world.md)              | What distinguishes an error during compilation from a missing definition during linking? |
| [Rust](../../../../apps/learning-service/src/assets/content/letsgorust/modules/basics/01-hello-world.md)            | When does a formatting macro discover a missing argument?                                |
| [Zig](../../../../apps/learning-service/src/assets/content/zig/modules/before-the-project/purpose.md)               | Why does Zig ask the programmer to choose how a number is stored?                        |
| [Nim](../../../../apps/learning-service/src/assets/content/nim/modules/before-the-project/purpose.md)               | How does indentation tell both a reader and Nim which steps belong together?             |
| [Mojo with Python](../../../../apps/learning-service/src/assets/content/mojo/modules/before-the-project/purpose.md) | Why might a team keep Python for some jobs and use Mojo for others?                      |
| [Kotlin](../../../../apps/learning-service/src/assets/content/kotlin/modules/before-the-project/purpose.md)         | How does Kotlin make the risk of a missing name visible?                                 |
| [Gleam](../../../../apps/learning-service/src/assets/content/gleam/modules/before-the-project/purpose.md)           | Why keep the original score when calculating a new one?                                  |

The five short courses grade the quizzes inside the full application. Their local programs and the independent projects rely on self-review. A learner can therefore pass a quiz without demonstrating the entire programming task.
