# Opportunity Compass — R07 readiness

**Ready for controlled staging with synthetic data. Hold public launch.** R07A–L cover the local job-seeking workflow, data controls, restart recovery, monitoring, a small concurrent workload and release rehearsal. Approval for production data handling, external alert delivery, target-host capacity and staging with release images remain open.

## R07A — Fresh user and return session

The [live Chrome scenario](../../../../apps/leads-app-e2e/src/leads/stack-flows.spec.ts) registered and signed in through the app proxy. Registration initially returned 400 because the proxy rewrote the registered Host and the API test omitted Origin. The app now preserves Host and the test supplies the actual browser origin. The gateway's authentication checks were unchanged.

- A fresh user opened onboarding. The test submitted a synthetic résumé-derived profile and a topic to the real confirmation endpoint. It selected a current posting title from Jobicy to avoid relying on a particular vacancy remaining open. The worker fetched the feed independently. No HTTP response was mocked.
- The user edited notes and status in Chrome. A discovery retry kept the edits and returned a single matching ID. After logout the API returned 401. A new login restored the record and the detail view linked to the original posting.
- The generation request used the API. The model connection failed and résumé-based generation succeeded. A plain download link previously returned 403 without the app scope. Downloads now use the authenticated HTTP client. Chrome downloaded both résumé and cover letter in DOCX and ODT. The test opened all four archives, verified their XML bodies and found TypeScript in both résumés.
- Separate tests exercised the introductory composer and skipping résumé upload. R07D below extends this coverage.

## R07B — Isolation, outages and personal data

Two regressions failed before repair. A provider ID was reusable across profiles, and a failed provider caused previous links to be removed. New external IDs include the application scope and profile. Existing scoped rows can still match their earlier IDs. Failed providers retain their last links. A successful empty search can still remove stale links. Historical ownership conflicts were not audited or rewritten.

The second account could neither read the first record nor download its résumé. It discovered the same posting under a different ID without the private note. Deleting the first opportunity removed its draft history and a subsequent export returned 404. A transaction checks ownership under a read lock before inserting a generated draft, so deletion can be serialized against the final write. The concurrent race itself was not load-tested.

**Privacy findings before R07E.** Removing an opportunity leaves the separate onboarding profile and interview history. Define retention, provide profile-wide erasure and export, and verify qualifications, application versions, stored interview text, logs and backups with two users. Check historical orphaned drafts before rollout. Use synthetic content until model processing and retention are approved.

## R07C — Operating evidence

- Ten public endpoint probes responded successfully across Remote OK, Himalayas, We Work Remotely, Jobicy, funding news, Arbeitnow, Remotive, Hacker News, Greenhouse and Lever. The Muse returned 403 and Overpass exceeded 15 seconds. Google Maps requires a key and was skipped. The combined probe failed. Endpoint responses establish reachability only.
- The Jobicy adapter requests up to 100 jobs with a 15-second timeout. Repeated requests for a pending topic now return its current status. The final live test logged three completed jobs with queue depth returning to zero, waits of 0–1 ms, durations of 480–493 ms and zero provider errors. These are observations on an idle test system. The queue is process-local. Monitor queued depth, oldest wait, completion duration and provider errors. Test restart recovery and sustained backlog before launch.
- Streamed a custom PostgreSQL dump of ot_lead_tracker into a fresh database with pg_restore --exit-on-error. Compared row counts and SHA-256 of ordered JSON rows for leads (15), links (15), topics (11), qualifications (15), flags (0), applications (2) and onboarding profiles (8). The two manifests matched with SHA-256 `61f7f8c3e5c399087666d98c51a77538c04488b5d801e720c73f21bdb2686b95`. No dump or user records were checked in. This drill used one disposable cluster.
- R07F adds local limits and date filtering. Before public availability, confirm cost ceilings, stale-result behavior for saved records and alerts. Confirm provider access and attribution. Keep paid and unreliable sources outside launch claims until verified. No paid provider was enabled during this work.

## R07D — Interview and model output

Two live Chrome scenarios passed. The first uploaded a synthetic UTF-8 text résumé, answered the profile and DISC questions, reviewed generated topics and confirmed them. The second used a real Jobicy posting and required `modelGenerated` to be true. The test opened the downloaded résumé and cover letter in both DOCX and ODT form as ZIP archives and checked their XML. The résumé contained the supplied TypeScript skill.

The disposable stack used local Ollama with `granite4:tiny-h`. The grounding guard removed unsupported claims during testing. Retain human review. A successful generation does not establish factual accuracy across inputs. PDF and DOCX résumé ingestion, production model selection and real personal data were outside this test.

## R07E — Personal data controls

Settings offers a JSON export of the active profile's interviews, applications, opportunities, topics, links, flags and qualifications. The gateway uses session identity and requires explicit confirmation for changes. The [transaction](../../../../apps/lead-tracker/src/app/opportunity-data.ts) implements two manual actions.

- Trim keeps the latest interview and the latest application version per opportunity.
- Erase removes interview records including parsed résumé data, drafts and qualifications. Saved opportunities, notes, topics, platform account and downloaded copies remain.

Chrome exercised two synthetic accounts, two interview records and two draft versions. It verified export, cancellation, rejection without confirmation, trimming, erasure, preservation of notes, repeat erasure and a second account unaffected by a supplied profile ID. The gateway handler suite passed 37 tests. This is scoped history deletion. Approve time-based retention and model processing, check historical orphan records and verify log and backup handling before accepting real personal data.

## R07F — Discovery sources and limits

- A repeat probe reproduced HTTP 403 for The Muse and a 15-second timeout for Overpass. Both are retired in the [registry](../../../../libs/leads/contracts/src/lib/lead-source-registry.ts). Historical identifiers and links remain. Old topics cannot query either provider or silently switch to other sources. Choose an active source when editing a retired selection.
- All ten public endpoints listed in R07C returned HTTP 200 on the subsequent probe. Google Maps was skipped because it requires a key. New topic defaults exclude it. The interview requires explicit opt-in for Maps suggestions. Existing configured topics retain their choices. Tests used simulated Maps responses.
- Jobicy, Himalayas, Remote OK, Remotive, Arbeitnow, We Work Remotely, Hacker News and funding news check published dates. The window is 120 days with one day of forward clock tolerance. Explicit invalid dates and elapsed expiry dates are excluded where supplied. Missing dates stay eligible. This does not revalidate saved opportunities or establish freshness for undated boards.
- The [request budget](../../../../apps/lead-tracker/src/app/discovery/discovery-http.ts) allows 30 calls per rolling minute per adapter or lookup category, 10 for Maps. Search, page analysis and posting enrichment have separate buckets. Discovery requests have a 15-second ceiling with shorter existing deadlines preserved. These provisional caps apply per worker across profiles and reset on restart. Multiple replicas multiply capacity. Confirm vendor quotas, attribution and spend alerts before launch. Endpoint availability alone gives no assurance of matching results.
- Production builds passed for gateway, lead-tracker and leads-app during D–F. Lint passed with warnings. The full local Chrome run passed 22 scenarios with live checks enabled. After the final opt-in and internal-source changes, the interview, Jobicy and source picker scenarios passed again. Focused tests covered retirement, expiry, rolling limits, opt-in and request cancellation. The first Maps suite exhausted a shared budget across independent cases. Each case now receives a fresh budget, with a regression test proving an exhausted budget makes no paid request.

## R07G — Model processing and personal data

Model calls now require `LEAD_TRACKER_MODEL_ENABLED=true` on the worker. A configured Ollama host alone is insufficient. The default keeps the deterministic interview and document paths available. The switch applies to the entire lead-tracker service. Before enabling it, approve the target host, any fallback model, who can access requests, and retention at each hop. Restart the worker after changing settings. Disabling the switch does not erase previous records.

The model and fallback logs now omit raw parser exceptions, supplied filenames and generated topic names. The focused configuration, model, onboarding and document generation run passed 42 tests. Both workers in the restart drill reported deterministic mode. The live model test in D predates this switch. No new production model, privacy policy, log purge or backup lifetime was approved.

## R07H — Paid requests and operational alerts

Maps is off by default. Enable only with an approved key, `LEAD_DISCOVERY_GOOGLE_MAPS_ENABLED=true` and a positive integer `LEAD_MAPS_DAILY_REQUEST_LIMIT`. The [Maps client](../../../../apps/lead-tracker/src/app/discovery/maps-client.ts) covers autocomplete, geocoding, text search and place details. All workers sharing the database must use the same limit. Their local minute limits still apply. The daily counter uses UTC and reserves before sending, including requests that later fail. The counter stores a date and count. A missing cap, exhausted budget or failed reservation prevents sending. Different request types can have different prices. This ceiling does not establish a dollar budget or cover other services using the same key.

Six concurrent calls through separate client instances competed for three slots on disposable PostgreSQL 17. Three reached a simulated transport. A new connection still rejected the seventh call. No paid traffic was sent. Focused tests exercised the two thresholds, denied requests, autocomplete and Maps discovery.

| Worker log signal                                | Operator response                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `oc_maps_budget threshold=80` or `threshold=100` | Check vendor usage and current spend. At 100 percent, wait for UTC rollover or disable Maps.            |
| `oc_maps_budget_unavailable`                     | Check database reachability and the counter migration before retrying.                                  |
| `oc_discovery_error`                             | Review the affected provider or worker. Confirm configuration and probe public sources before retrying. |
| `oc_discovery_wait_over_60s`                     | A job waited over one minute before starting. Check backlog and provider latency.                       |
| `oc_discovery_queue_unavailable`                 | Check the queue migration and connection pool. Workers recheck every 15 seconds.                        |

These are log events. R07J adds independent polling and deduplicated webhook delivery for aggregate health signals. Configure production notification routing before launch. A stopped worker cannot emit its own alerts.

## R07I — Worker restart recovery

Apply both generated lead-tracker migrations before rolling out the worker. Drain older in-memory workers first. The [queue](../../../../apps/lead-tracker/src/app/discovery-queue.ts) commits one pending row per topic before acknowledging a request. Rows hold only the topic ID and queue time. Workers claim rows with PostgreSQL row locks, skip locked rows and reload topic state. Startup and periodic scans recover interrupted jobs. Deleting a topic leaves no job payload to process. Normal handled failures finish with a retry action. Detailed diagnostics stay in worker memory.

The delivery guarantee is **at least once**. A process loss after writing results and before acknowledging the job can repeat a provider call. The queue transaction holds a database connection during execution, so reserve pool capacity for the worker's other queries. Test long-running requests and pool saturation in staging.

### Local crash drill

1. Generated both migrations with the owning Nx target, reviewed their SQL and ran all 26 migrations on a fresh PostgreSQL 17 database. The repository migration validator and Compose configuration check passed.
2. Created two synthetic topics with deliberately unmatched Jobicy keywords. Submitted the first twice and the second once through the real queue. Verified two pending rows.
3. Held topic updates in a separate transaction, started the built lead-tracker process and confirmed a second connection could claim only one of the two queue rows with `SKIP LOCKED`. Killed that worker and released the test transaction. Both jobs remained.
4. Started a replacement without resubmission. Both topics acquired a last-run timestamp, both jobs completed with zero provider errors and the queue emptied. No matching job was expected. This drill exercised process loss on one database, without database failover.

The production worker build and lint passed. Focused tests also verified that unavailable storage prevents acknowledgement, a pending job is visible after restart, a delayed job emits a warning and disabled Maps retains existing links. The 22-scenario Chrome result belongs to D–F. G–I were verified at service and database level.

## R07J — Independent monitoring

The opt-in [Compose overlay](../../../../docker-compose.oc-monitor.yaml) publishes the discovery health endpoint on host loopback at port 19126. It reports pending rows including active claims, oldest age, daily Maps usage percentage and failures in the last five minutes, capped at 100. The recent failure count is per process and resets on restart. It contains no profile or posting details.

Run the [monitor](../../../../tools/opportunity-compass/monitor.mjs) independently of the worker. It checks every 30 seconds and confirms a change twice before sending a JSON POST. The default backlog thresholds are 50 rows or 60 seconds. Any recent discovery failure, 80 or 100 percent Maps usage, or a failed health request also triggers an incident. The request and delivery deadlines are five seconds. The monitor retains the last delivered state across restarts and retries failed delivery. It sends a recovery when all signals clear. Normal retries can repeat a delivery if the receiver accepted it but the response was lost.

For a Linux staging host, use Node 22 or 24, install the script at `/opt/oc-monitor/monitor.mjs` and the [unit](../../../../tools/opportunity-compass/oc-monitor.service) in the system service directory. Set `OC_ALERT_WEBHOOK` to an approved HTTPS JSON receiver in a root-only `/etc/oc-monitor.env`. Configure the worker with the overlay, verify `/health` returns 200 and start the unit. Confirm test receipt before relying on it. Route monitor failures separately. A monitor on the same host cannot detect loss of that host.

Local validation included Compose configuration, systemd unit verification and a receiver test covering failed delivery, retry, suppression and recovery. Stopping and restarting the actual test worker produced exactly one outage POST and one recovery POST with repeated samples. Samples were invoked directly to avoid the 30-second interval. The receiver was local. No operator was contacted.

## R07K — Bounded capacity and generation

Three simultaneous Chrome journeys registered separate users, discovered the same live Jobicy posting, retried discovery, generated applications through local Granite, verified a second account's isolation and opened the exported files. Initially all three failed. The model rewrote the candidate's skill and the fact guard removed every substantive section, leaving an almost empty document. The worker now constrains the model's skill vocabulary and restores verified candidate material when the guard empties a section. When neither document retains substantive model material it records deterministic fallback. Removed claims still appear in the evidence. Review drafts before using them.

The repeat passed in 21.2 seconds with journey durations of 13.4, 18.4 and 20.7 seconds. Nine discovery jobs reported no provider errors. The longest observed queue wait was 679 ms and the slowest job took 841 ms. These are end-to-end observations on this machine, including model work. They do not establish sustained throughput or a production concurrency limit.

The new `lead-tracker:probe-pool` target is restricted to an explicitly disposable loopback database. The probe used the worker connection configuration with two pool slots and held both. A third checkout failed after 4,001 ms and a query succeeded after one slot was released. The worker now bounds checkout at four seconds. This does not cancel a long-running SQL statement.

With the isolated database settings exported and the test stack running, use the following commands.

```sh
OC_DISPOSABLE_DB=true POSTGRES_HOST=127.0.0.1 pnpm nx run lead-tracker:probe-pool
PW_CHANNEL=chrome BASE_URL=http://localhost:8095 SKIP_SETUP=true OC_LIVE_DISCOVERY=true OC_REQUIRE_MODEL=true pnpm nx run leads-app-e2e:e2e -- --project=chromium --workers=3 --repeat-each=3 --grep='live Jobicy'
```

## R07L — Local release qualification

- Started a new isolated Compose project with PostgreSQL 19 and Redis. Database setup completed all 26 lead-tracker migrations and permission seeding exited successfully. Ran authentication, profiles, permissions, app configuration, social, gateway, worker and the production SSR app. Existing container images hosted mounted local bundles, with the scoped gateway started independently of unrelated services. This was a fresh application database and local rollout. A complete platform image installation and a production rollout were outside the drill.
- Built the gateway, app and worker. Focused gateway, UI and worker runs passed 37, 61 and 49 tests respectively. Lint passed with warnings. The shared checkout contained unrelated in-progress gateway and authentication work. Rebuild from the release commit in CI before promotion.
- Verified a rollback to the previous local worker bundle and a return to the candidate. SHA-256 prefixes read inside the running containers were `a1a7539991a0` and `701005f2ca90`. Both passed the TCP health check. Compared counts and ordered row hashes for nine tables before, during and after. The manifests were identical at `4bf06afa9a82e703825bda7586285a8c8aa4005acfff9ae7953dcd73804a2788`. The candidate returned HTTP 200 with an empty queue. The rollout kept the same schema. No destructive migration reversal was exercised.
- Tested landing, login, registration, onboarding, topics, settings and leads at 375, 768, 1024, 1280 and 1536 CSS pixels. Fixed a nested main landmark, unnamed dialog and switch, low contrast in paused topics, tablet navigation overflow and an offscreen editor exposed to keyboard and assistive technology. The leads table can be scrolled with a keyboard. The export gateway now uses the session name with an editable placeholder when absent, keeping internal account identifiers out of documents.
- All 35 route and width combinations passed overflow checks. Axe reported no violations in the 14 scans at 375 and 1280 pixels. The checks include keyboard focus entry. They do not cover screen reader usability, every dialog state or physical mobile devices.
- The full 27-scenario Chrome suite passed with live interview, Jobicy and required model output enabled. A focused rerun passed after correcting the assertion that rejects account UUIDs in all four exported files.

### Release decision

Proceed to controlled staging with synthetic data. Keep real personal data on hold until model handling, retention and deletion policies are approved. Keep Maps disabled until explicitly funded. Route alerts to an approved destination and test that receiver. Repeat the workload at expected traffic on the intended host and deploy immutable CI images in staging before public release.

## Reproduction

Use isolated migrated services with seeded permissions, a gateway composition exposing authentication, profiles and leads, and the production app server at its registered origin. The local stack used mounted builds. Profile routing needed the AI orchestration and Telos composition entries. The unrelated forum dependency failed startup and was bypassed for this targeted run. A full clean Compose startup remains unverified. The live tests require Chrome, unzip, outbound Jobicy access, a reachable model configured for interview and application generation with `LEAD_TRACKER_MODEL_ENABLED=true` set inside the test worker, and permission to create disposable users.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx build gateway --configuration=production
pnpm nx build leads-app --configuration=production
pnpm nx build lead-tracker --configuration=production
pnpm nx run lead-tracker:probe-sources
PW_CHANNEL=chrome BASE_URL=http://localhost:8095 SKIP_SETUP=true OC_LIVE_DISCOVERY=true OC_LIVE_INTERVIEW=true OC_REQUIRE_MODEL=true pnpm nx run leads-app-e2e:e2e -- --workers=2 --project=chromium --reporter=list
```

In the earlier A–C run both app and worker builds passed. All 20 original Chrome scenarios passed, followed by a successful live rerun after worker instrumentation. Across focused runs 48 client and 85 backend tests passed, counting overlapping discovery tests once. Lint passed for the three affected projects. No production database, provider settings or deployment changed.
