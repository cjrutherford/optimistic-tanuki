# Daylight discovery and publication release fixes

Scope: local changes for the next release. Production source repair is separate evidence; no deployment or host restart is included.

## Acceptance and order

1. **Discovery safety.** Scan trial documents before parsing, fail closed when scanning fails, clean temporary storage, and enforce document, aggregate byte, and elapsed-time budgets during fetching rather than afterward. Preserve adopted source configuration. Prove rejected documents never reach parsers and cancellation reaches downloads and OCR.
2. **Publication and operator outcomes.** Preserve the global publication lock and atomic compensation. Classify contention explicitly, leave existing editions intact, and return a failing command status when requested work fails or is deferred. Test concurrent ownership and command outcomes.
3. **Incident lifecycle.** Keep an existing failure incident open while a retry is running or deferred. Resolve it on confirmed recovery; notify again only after recovery and recurrence, or for a distinct cause. Prove this with persisted alert rows and captured email calls.
4. **Source continuity and discovery evidence.** Repair the path that loses curated source availability and county ancestry without overwriting operator blocks or disabled sources. Separate cold-start discovery from curated-seed recovery in the benchmark and assert useful outcomes. Avoid broad live crawling until publisher pacing is respected.
5. **Release evidence.** Run affected checks against an isolated local database, review cross-service risks, record skipped checks and remaining operational gates, and synchronize the release audit. Local verification does not establish deployed acceptance.
6. Resume the remaining application acceptance work, starting with the next unfinished FinCommander slice in the platform plan.

## Ownership and verification

One implementation writer at a time in the existing checkout. The discovery worker owns sourcing, document/OCR adapters, their tests, and the scan composition in civic-briefing. The primary owns this plan and evidence, and assigns later slices after reviewing the first handoff. Preserve unrelated existing changes.

Use the narrowest meaningful Nx tests with the daemon, plugin isolation, and cloud disabled. Database checks use a newly owned disposable PostgreSQL container, never a shared or deployed database. Record exact commands and results under `.runtime-artifacts/daylight-release` and publish a concise durable evidence report under `docs/audits/evidence`.

Do not weaken grounding, geography, robots policy, or operator source overrides to make editions publish. Do not call seeded recovery a cold-start discovery success. No commits, pushes, package installs, or production changes are included.
