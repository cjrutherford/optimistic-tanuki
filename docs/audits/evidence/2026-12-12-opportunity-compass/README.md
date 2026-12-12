# Opportunity Compass — R07 readiness

**Hold public launch.** Local evidence on December 12, 2026 supports a limited job-search workflow using Jobicy and synthetic profiles. It does not establish broad source coverage, paid-provider capacity or end-to-end AI onboarding.

## R07A — Fresh user and return session

The [live Chrome scenario](../../../../apps/leads-app-e2e/src/leads/stack-flows.spec.ts) registered and signed in through the app proxy. Registration initially returned 400 because the proxy rewrote the registered Host and the API test omitted Origin. The app now preserves Host and the test supplies the actual browser origin. The gateway's authentication checks were unchanged.

- A fresh user opened onboarding. The test submitted a synthetic résumé-derived profile and a topic to the real confirmation endpoint. It selected a current posting title from Jobicy to avoid relying on a particular vacancy remaining open. The worker fetched the feed independently. No HTTP response was mocked.
- The user edited notes and status in Chrome. A discovery retry kept the edits and returned a single matching ID. After logout the API returned 401. A new login restored the record and the detail view linked to the original posting.
- The generation request used the API. The model connection failed and résumé-based generation succeeded. A plain download link previously returned 403 without the app scope. Downloads now use the authenticated HTTP client. Chrome downloaded both résumé and cover letter in DOCX and ODT. The test opened all four archives, verified their XML bodies and found TypeScript in both résumés.
- Separate tests exercised the introductory composer and skipping résumé upload. Completing the interview, parsing a real-format synthetic résumé and verifying successful model output through the UI remain open.

## R07B — Isolation, outages and personal data

Two regressions failed before repair. A provider ID was reusable across profiles, and a failed provider caused previous links to be removed. New external IDs include the application scope and profile. Existing scoped rows can still match their earlier IDs. Failed providers retain their last links. A successful empty search can still remove stale links. Historical ownership conflicts were not audited or rewritten.

The second account could neither read the first record nor download its résumé. It discovered the same posting under a different ID without the private note. Deleting the first opportunity removed its draft history and a subsequent export returned 404. A transaction checks ownership under a read lock before inserting a generated draft, so deletion can be serialized against the final write. The concurrent race itself was not load-tested.

**Open privacy gate.** Removing an opportunity leaves the separate onboarding profile and interview history. Define retention, provide profile-wide erasure and export, and verify qualifications, application versions, stored interview text, logs and backups with two users. Check historical orphaned drafts before rollout. Use synthetic content until model processing and retention are approved.

## R07C — Operating evidence

- Ten public endpoint probes responded successfully across Remote OK, Himalayas, We Work Remotely, Jobicy, funding news, Arbeitnow, Remotive, Hacker News, Greenhouse and Lever. The Muse returned 403 and Overpass exceeded 15 seconds. Google Maps requires a key and was skipped. The combined probe failed. Endpoint responses establish reachability only.
- The Jobicy adapter requests up to 100 jobs with a 15-second timeout. Repeated requests for a pending topic now return its current status. The final live test logged three completed jobs with queue depth returning to zero, waits of 0–1 ms, durations of 480–493 ms and zero provider errors. These are observations on an idle test system. The queue is process-local. Monitor queued depth, oldest wait, completion duration and provider errors. Test restart recovery and sustained backlog before launch.
- Streamed a custom PostgreSQL dump of ot_lead_tracker into a fresh database with pg_restore --exit-on-error. Compared row counts and SHA-256 of ordered JSON rows for leads (15), links (15), topics (11), qualifications (15), flags (0), applications (2) and onboarding profiles (8). The two manifests matched with SHA-256 `61f7f8c3e5c399087666d98c51a77538c04488b5d801e720c73f21bdb2686b95`. No dump or user records were checked in. This drill used one disposable cluster.
- Before public availability, set source-specific request and cost ceilings, stale-result behavior and alerts. Confirm provider access and attribution. Keep paid and unreliable sources outside launch claims until verified. No paid provider was enabled during this work.

## Reproduction

Use isolated migrated services with seeded permissions, a gateway composition exposing authentication, profiles and leads, and the production app server at its registered origin. The local stack used mounted builds. Profile routing needed the AI orchestration and Telos composition entries. The unrelated forum dependency failed startup and was bypassed for this targeted run. A full clean Compose startup remains unverified. The live test requires Chrome, unzip, outbound Jobicy access and permission to create disposable users.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx build leads-app --configuration=production
pnpm nx build lead-tracker --configuration=production
pnpm nx run lead-tracker:probe-sources
PW_CHANNEL=chrome BASE_URL=http://localhost:8095 SKIP_SETUP=true OC_LIVE_DISCOVERY=true pnpm nx run leads-app-e2e:e2e -- --workers=2 --project=chromium --reporter=list
```

Both production builds passed. All 20 Chrome scenarios passed, followed by a successful live rerun after worker instrumentation. Across focused runs 48 client and 85 backend tests passed, counting overlapping discovery tests once. Lint passed for the three affected projects. No production database, provider settings or deployment changed.
