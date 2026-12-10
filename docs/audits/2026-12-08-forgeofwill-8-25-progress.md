# Forge of Will progress toward 8.25

The first implementation pass brought the weighted score to **6.975/10**, displayed as **7.0/10**. The follow-up score is recorded below. The [previous scorecard](2026-12-07-forgeofwill-overhaul-scorecard.md) was 6.6. Weights and scores for untouched categories carry forward.

| Area                         | Weight | Before | Now | Evidence                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | -----: | -----: | --: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Planning                     |    20% |      7 | 7.5 | The same task appeared in the list, board, and calendar in the authenticated browser run. The shared task grid has explicit column sizes so the first render can show its cells. Due-date changes and deletions update both the current project and cached project list. A focused test verifies a late due-date update stays associated with the correct project. |
| Team collaboration           |    15% |      7 | 7.5 | The two-account browser run covered a message sent by the invited member and read by the owner after reload. Forge reuses the shared chat acknowledgment flow so a failed send retains the draft. The project conversation offers a shared retry button when loading fails.                                                                                        |
| Assistant and follow-through |    20% |      7 |   8 | The gateway selects the requested task from the signed-in user's project and rejects unavailable or closed tasks. Linked-task coaching streams from Llama 3.2 3B through the conversational model with no MCP tools. Forge substitutes known task and project IDs in the visible reply.                                                                            |

The public landing score remains 8, account and sessions 7, forum and direct messages 5.5, navigation and feedback 6, accessibility and responsive UI 6, and operations 5.

## Verification

- Scoped development builds passed for Forge, gateway, and AI orchestrator. The final Forge build included the shared task table and conversation changes.
- Focused Jest passed 74 Forge tests, 42 gateway tests, 44 orchestrator tests, and 20 shared project UI tests.
- The authenticated Chrome scenario passed with real local Llama inference. It required a streamed text chunk and the Llama model result, checked the task in all three views, and exercised membership and discussion with two accounts. The two public accessibility cases also passed. The isolated stack used current built artifacts for Forge, gateway, and the orchestrator, plus cached dependency images.
- The grid fix followed a browser failure in which the existing title cell stayed hidden under AG Grid's deferred column render state. The visibility assertion passed on the corrected build.

## Open work after the first pass

The general-purpose MCP agent still uses the shared model configuration. Linked-task coaching uses Llama by taking the conversational path directly. Exact draft approval and persistence, broader model routing with identical tool choices, and larger-project analysis still require live acceptance checks. Planning still needs the supporting risk, change, journal, and timer journeys. Collaboration still needs generic conversation endpoint and live-delivery revocation checks. The [9.5 plan](2026-12-08-forgeofwill-9-5-plan.md) tracks checks across the other weighted areas.

## Follow-up verification and revised score

The weighted score is **7.40/10**, up from 6.975. The remaining gap to 8.25 is 0.85 points.

| Area                            | Weight | Previous | Current | Evidence                                                                                                                                                          |
| ------------------------------- | -----: | -------: | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public entry                    |     5% |        8 |       8 | Two landing checks passed, including the 375px layout.                                                                                                            |
| Account and sessions            |     5% |        7 |       7 | Password registration, sign-in and authenticated reload passed. The fake OAuth callback check timed out.                                                          |
| Project planning                |    20% |      7.5 |     8.5 | A signed-in planner created a risk, change and journal entry through the UI and read all three back. A task timer survived reload and recorded its end time.      |
| Team collaboration              |    15% |      7.5 |       8 | An invited member could read project discussion through the project and generic chat APIs before removal. Both generic read routes denied access after removal.   |
| Forum and messaging             |    10% |      5.5 |       6 | The public topic and scoped thread-list checks passed. Posting, replies and direct-message delivery remain open.                                                  |
| Assistant and follow-through    |    20% |        8 |     8.5 | The approval panel showed the task title and exact proposed note. Approval saved the note once, rejection saved nothing, and a repeat decision returned HTTP 409. |
| Navigation and feedback         |    10% |        6 |       6 | Existing project creation, edit, deletion and reload passed. Missing-link and switching recovery still need coverage.                                             |
| Accessibility and responsive UI |    10% |        6 |       6 | The approval panel uses shared buttons, input and empty states. Authenticated keyboard and screen-reader journeys still need coverage.                            |
| Operations                      |     5% |        5 |       5 | The isolated stack started with local builds and cached dependency images. Clean release and delivery tests remain open.                                          |

The browser run exposed three blockers in the planning flow. The grid templates omitted the shared modal's visibility input. The enclosing card's hover transform displaced the fixed dialog. The risk client sent a creator field that gateway validation rejected. The templates now pass visibility explicitly, the project card opts out of hover motion through a shared input, and the gateway supplies risk ownership from the session.

The Forge development build, 289 shared project UI tests, and seven focused risk client tests passed. The Chrome batch had five passes and one timeout in the fake OAuth callback. The authenticated test used seeded approval drafts. Sequential repeat handling passed. Simultaneous approvals, model-generated drafts and live socket revocation still need independent verification.

The next 0.85 points should come from evidence across messaging, project navigation and feedback, authenticated mobile accessibility, assistant delivery, and operations. Priorities are a two-account forum and direct-message write journey, keyboard recovery from an unavailable task, concurrent approval checks, and verified reminder delivery.

## Task recovery, concurrent approval, and reminder delivery

The weighted score is **7.70/10**. These four rubric changes add 0.30 points to the previous 7.40. All other rows carry forward.

| Area                            | Weight | Previous | Current | Evidence                                                                                                                                                                        |
| ------------------------------- | -----: | -------: | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assistant and follow-through    |    20% |      8.5 |       9 | Two parallel HTTP approval requests produced one successful response, one conflict, and one exact task note. The test inbox received one reminder with the project's task link. |
| Navigation and feedback         |    10% |        6 |       7 | A signed-in planner opened an unavailable task URL, returned to the project overview, and reopened the real task with its saved status.                                         |
| Accessibility and responsive UI |    10% |        6 |     6.5 | The planner activated the shared recovery control with Enter. The public 375px layout check passed again.                                                                       |
| Operations                      |     5% |        5 |       6 | The local isolated stack delivered a scheduled reminder over SMTP into Mailpit. The browser test checked the recipient, subject, task link, and queue removal.                  |

The Forge and project-planning development builds, seven project-planning approval tests, and three Chrome checks passed. The approval test used seeded proposals. The database claims a pending decision before applying the side effect. If the service exits in between, recovery of that claimed decision remains open.

The remaining gap to 8.25 is 0.55 points. Forum and direct-message writes, live socket revocation, model-generated proposals, authenticated screen-reader checks, and OAuth callback recovery still need verification.

## Named-host signup, team handoff, and messaging

The weighted score is **8.275/10**, displayed as **8.28/10**. Five rows changed after the 7.70 pass.

| Area                    | Weight | Previous | Current | Evidence                                                                                                                                                                                                                           |
| ----------------------- | -----: | -------: | ------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public entry            |     5% |        8 |       9 | A new planner starts from the public signup CTA and reaches a first task created through the shared form.                                                                                                                          |
| Account and sessions    |     5% |        7 |     8.5 | Password signup and the fake OAuth callback use the same named origin. A separate run disabled automatic verification and completed verification by email before sign-in.                                                          |
| Team collaboration      |    15% |        8 |       9 | Two browser accounts verified assignment by name, teammate completion, persisted status in both views, and unassignment.                                                                                                           |
| Forum and messaging     |    10% |        6 |     8.5 | An email-verified account created a thread and reply through the browser and saw the reply after refresh. Two accounts verified recipient discovery and direct-message persistence. Reconnect and moderation journeys remain open. |
| Navigation and feedback |    10% |        7 |     7.5 | The browser proved the landing signup action is clickable and can reach project and task creation. The task UI reports a failed update.                                                                                            |

The browser and gateway checks used local Compose with cached dependency images. Controlled email verification used an isolated SMTP inbox. Production provider evidence, broader accessibility and mobile journeys, account recovery, reconnect, assistant outage and interruption recovery, data lifecycle, upgrades and operational recovery remain in the [9.5 checklist](2026-12-08-forgeofwill-9-5-plan.md).

## Recovery, live collaboration, and release rehearsal

The weighted score is **8.70/10**. The release goal stays at **9.5/10**.

| Area                         | Weight | Previous | Current | Evidence                                                                                                                                                                                                                          |
| ---------------------------- | -----: | -------: | ------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account and sessions         |     5% |      8.5 |       9 | Password recovery used a real email delivered to an isolated inbox. Reset revoked the old session. The same browser signed out and signed into a different account.                                                               |
| Team collaboration           |    15% |        9 |     9.5 | A project member received a live reply while the project was open. After removal, fresh reads were refused and a later reply did not appear on the open screen.                                                                   |
| Forum and messaging          |    10% |      8.5 |       9 | The recipient reconnected and received exactly one copy of a direct message sent during the offline period. The sender's composer now waits for persistence acknowledgment.                                                       |
| Assistant and follow-through |    20% |        9 |    9.25 | Real Llama coaching succeeded after a client interruption. Losing Ollama produced a task-specific fallback without a mutation. A database fault rolled back both a pending approval and its note write, and retry saved one note. |
| Navigation and feedback      |    10% |      7.5 |       8 | Browser Back and Forward restored the overview and saved task. Keyboard Escape closed the assistant after a failed request.                                                                                                       |
| Accessibility and mobile     |    10% |      6.5 |    7.25 | Scoped axe checks on authenticated task controls passed at 375px. Password recovery used the same narrow viewport. A manual screen-reader run remains open.                                                                       |
| Operations                   |     5% |        6 |       8 | The production Forge build and local browser checks passed. The planning reminder migration applied, reverted and reapplied in a separate database and preserved the pre-upgrade project.                                         |

The public entry and planning grades carry forward. Operations still needs production-like release, load and recovery evidence. Forge's account export and deletion services do not yet cover project data. The treatment of shared projects owned by a departing account needs a product decision before implementation. [Release checklist](2026-12-08-forgeofwill-9-5-plan.md)
