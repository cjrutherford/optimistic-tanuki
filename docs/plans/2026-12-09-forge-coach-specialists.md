# Forge main coach and specialists

**Goal:** Give each person a continuing main coach and explicit, contextual specialist consultations.

**Architecture:** Extend Forge's existing assistant service and shared project/persona UI. Telos remains the authority for persona expertise and capabilities. Existing project APIs enforce membership and approval requirements. Coaching context stays personal; no automatic publication to team chat.

**Decisions:** The main coach is distinct from the active specialist. Choosing a specialist does not replace the coach. Users review a short handoff before consulting; returning a specialist finding requires an explicit action. Conversation histories stay separated by profile, project, and persona. Remembered coaching on this browser is opt-in and can be cleared; cross-device sync is outside this storage mechanism and must not be advertised.

## Implementation

1. Add service tests for coach selection, specialist handoffs, return, project/account isolation, reload continuity, and busy-state protection.
2. Extend the assistant state with a main coach, contextual consultation, explicit return, and bounded opt-in browser persistence. Remove the old unscoped persona preference.
3. Compose shared buttons, form controls, chat window and persona selector into coach/specialist controls. Describe privacy and local storage plainly. Retain backward-compatible shared inputs/outputs.
4. Translate Telos expertise into bounded subordinate prompt context; retain tool capability and approval rules. Worker owns persona-voice service/tests only.
5. Run focused Nx tests and Forge build; record exact evidence and limitations. Validate interactions with component tests. Do not restart or mutate unrelated databases.

## Acceptance

- Main-coach choice survives specialist selection; project/persona histories remain separate.
- Only the user-entered handoff crosses into the specialist's thread; no automatic private transcript transfer.
- Returning findings explicitly puts the selected finding in the coach thread without applying project changes.
- Remembering is opt-in, profile-scoped, bounded, reloadable and removable; logout discards in-memory state and stale responses.
- Shared UI identifies coach versus specialist, displays the scope/privacy, and blocks switching during a request.
- Telos skills/objectives affect response context without overriding operational rules.

## Evidence

- Forge assistant service: 27 focused tests passed (profile/project isolation, late responses, specialist briefs, explicit return, opt-in persistence and erasure).
- Shared assistant UI: 21 focused tests passed, including reviewed handoffs, edited/omitted findings, busy-state protection and project-change draft clearing.
- Telos persona voice: 21 focused tests passed, including expertise bounds and exclusion of raw templates/examples.
- Forge development build and AI orchestrator build passed.
- Checked-in `coach-specialists.spec.ts`: 1 browser test passed in 5.7 seconds at the registered Forge origin. Real registration, session, profile and persona discovery; deterministic intercepted AI stream. Desktop consultation and mobile coach screenshots are in the test-results directory.
- A read-only worker review found no actionable correctness issues in this slice.
- `git diff --check` passed for the touched paths.

## Operational notes and limits

- The frozen offline dependency install restored missing executable links without changing the lockfile.
- A temporary review port was rejected by origin-bound registration; verification moved to the registered `forgeofwill.localhost:8081` origin. Authentication policy was not changed.
- Only the local Forge frontend and AI orchestrator are refreshed from their existing read-only artifact mounts. No database migrations or unrelated service restarts.
- The browser test proves UI orchestration with a controlled AI response. Live-model coaching quality and comparative persona benchmarks are not established by that test.
- Remembering is optional and local to this browser/profile, with bounded recent text (20 threads, 40 turns per thread, 6000 characters per turn). It does not provide cross-device account synchronization. Tool payloads and actionable approval controls are not persisted.
- Specialist handoffs use the user-reviewed brief rather than automatically copying the coach transcript. A specialist may still read shared project information within the user's permissions.
