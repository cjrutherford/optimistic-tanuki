# Forge of Will verified acceptance scorecard

**Score: 9.50/10**, up from the last published **8.70/10**. The planned individual and team acceptance work is complete. This uses the unchanged weights and 9.5 criteria in the [implementation plan](2026-12-08-forgeofwill-9-5-plan.md). It grades exercised coverage in the controlled local stack, rather than claiming production certification or perfect behavior on every device.

| Area                         | Weight | Score | Verified outcome                                                                                                                                                                                                         |
| ---------------------------- | -----: | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public entry                 |     5% |   9.5 | Landing positioning matches guided project work; public signup reaches a first real task, including narrow-screen entry.                                                                                                 |
| Account and session          |     5% |   9.5 | Verification, recovery, revocation, account switching, export/download and completed deletion work. Active shared ownership blocks deletion before acceptance; prior deleted projects are permanently erased.            |
| Project planning             |    20% |   9.5 | Persisted project/task CRUD, table/board/calendar, risks, changes, journals, timer entries and reminders are covered. Export includes owned data and readable titles.                                                    |
| Team collaboration           |    15% |   9.5 | Invite/join, assignment, completion, live replies, revocation and handoff work. Deletion preserves the successor's active project/task while anonymizing the departing author.                                           |
| Forum and messaging          |    10% |   9.5 | Email-verified authoring/replies persist; direct messages survive recipient reconnect without duplication; audience boundaries are enforced.                                                                             |
| Assistant and follow-through |    20% |   9.5 | Grounded coaching, titles, interruption/outage recovery, exact approval/rejection, rollback/retry and reminder delivery are exercised. Real Qwen drafts completed on small/larger fixtures within the provider deadline. |
| Navigation and feedback      |    10% |   9.5 | Reload, history, missing-task recovery and project switching work. Late responses cannot overwrite the active project. Receipts remain usable after sign-out.                                                            |
| Accessibility and mobile     |    10% |   9.5 | Authenticated desktop/mobile axe and native-keyboard Orca checks pass. Account controls pass at 1280px/375px; the completed receipt passes mobile WCAG A/AA. Shared controls and CDK announcements are reused.           |
| Operations                   |     5% |   9.5 | Source builds, fresh migrations, restore/readback, SMTP delivery, bounded concurrent reads, RPC loopback defaults and fourteen-owner lifecycle pass locally. Migration targeting now verifies fixture identity.          |

The weighted total is **9.50**. These are coverage/readiness judgments against the agreed checklist, not statistical reliability estimates.

## Final acceptance

The [live browser scenario](../../apps/forgeofwill-e2e/src/account-lifecycle.spec.ts) passed in **19.2 seconds** with real services and no request stubs. It covered two-account signup, successor rejection, ownership transfer, creating/joining/deleting another shared project, an actual export containing that deleted project's title, completed account deletion, retained teammate access and rejection of the former session.

Independent PostgreSQL readback found both the private project and previously deleted shared project absent, the active shared task retained, and its original author anonymized. Authentication recorded `complete` with **14 successful owner readbacks**. Evidence: [browser log](../../.runtime-artifacts/forge95/forge95-release-acceptance.log), [project readback](../../.runtime-artifacts/forge95/final-project-readback.log), [deletion readback](../../.runtime-artifacts/forge95/final-deletion-readback.log).

Focused checks passed: project deletion PostgreSQL **4/4**; project fences **3/3**; project-owner PostgreSQL/filesystem **1/1** (the focused case stubs authority; the live browser run uses real grants); encrypted archive storage **13/13**; account controls **11/11**; receipt status **5/5**; shared textarea **10/10**; deletion authority **16/16**; Classifieds config **3/3**. All **15 project export queries** executed against PostgreSQL in a rolled-back validation transaction. A fresh backup restored all **20 current project tables**, including the new fences/ledger, with matching row counts and content digests; see the [restore manifest](../../.runtime-artifacts/forge95/project-backup-restore-20261209.json). Current Forge production and affected service builds passed. A bounded read-only policy review found no concrete remaining regression in the reviewed delta.

Earlier evidence is recorded chronologically in the [plan](2026-12-08-forgeofwill-9-5-plan.md) and [previous scorecard](2026-12-08-forgeofwill-8-25-progress.md). Some earlier temporary artifacts were lost during the server restart; their recorded observations are not represented as fresh reruns.

## Confirmed rules and UI

Active shared projects require a successor from existing members before deletion starts. Projects the owner already deleted are permanently erased with their remaining records. The shared dialog explains both outcomes. The operator confirmed Nexus uploads have never been used in this deployment; future ledgered uploads retain custody/fence/readback checks, while unknown storage remains blocked.

- [Account controls and completed export](../../.runtime-artifacts/forge95/forge-account-rights.png)
- [Completed deletion receipt](../../.runtime-artifacts/forge95/account-deletion-complete-desktop.png)
- [Mobile receipt](../../.runtime-artifacts/forge95/forge-account-deletion-status.png)

## Evidence limits and incident

These checks use isolated synthetic data and controlled services. Production traffic, external collector/provider retention, production backup custody, audible human screen-reader assessment and every theme/device combination were not qualified. Orca verified real announcement generation through a silent backend. Downloads, backups and external providers remain outside the UI's application-storage deletion promise.

During verification, a worker mistakenly applied three Project Planning migrations to unrelated local container `db`. The incident was disclosed, writes stopped, and no rollback was attempted. Read-only checks found the new reminder/fence/ledger tables empty; no account erasure was attempted there. The schema additions remain installed. The [incident record](../../.runtime-artifacts/forge95/DATABASE-INCIDENT.md) has the exact list and evidence. This was a verification-process failure, not a successful deployment action. The [fixture migration helper](../../e2e/forge-project-migrations.cjs) now rejects a mismatched Compose project before migrations.
