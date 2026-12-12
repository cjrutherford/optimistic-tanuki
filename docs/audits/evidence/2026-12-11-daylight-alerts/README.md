# Deployed Daylight failure-email investigation — 2026-12-11

Read-only investigation of tanuki-central, deployed civic-briefing revision `c221c72c88c60edbff48bb25f484245d7794f7d2` as observed in the preceding public-app acceptance batch. No service restart, source crawl, model call, email send, database write, configuration change or production deployment was performed. SQL sessions explicitly used read-only transactions and rolled back. Four public-page GET probes were made from the host and briefing container; they did not invoke the pipeline.

## What explains the email volume

Application records from December 4 UTC through the capture on December 11 show **59 distinct notification timestamps covering 106 notified problem rows**. December 8 had 17 notification batches, December 9 had 12. The application groups problems discovered in one health check into one email. These are application-side successful-send records, not independently verified inbox deliveries. A narrow connected Gmail search returned no matching messages, so mailbox coverage remains unverified.

[Daily counts and capture time](summary.json), [volume chart](alert-volume.html), [database readback](detail.log).

### 1. A retry is incorrectly treated as recovery

The deployed health report selects each town's latest run, including an in-progress run. `pipelineProblems()` includes a run problem only when that run is failed/blocked. `PipelineAlerts.check()` resolves every open alert whose key is absent from the new problem list. Consequently:

`failed → email → running retry → alert resolved → same failure → another email`

A running attempt is not evidence that the problem has cleared. Stable town/cause keys do not prevent this lifecycle error.

The database confirms **22 run alerts reopened without a successful or partially successful run between notifications, across 11 alert keys**. In **21** cases, the prior alert was resolved during the interval of a running attempt. This is not just an inference from source presence.

Concrete Corolla example, December 11 UTC:

- 13:45:31: alerted for `unsupported-named-state-qualifier`.
- 14:27:55: another attempt started.
- 14:30:56: the existing alert was marked resolved while that attempt was still running.
- 14:31:17: the attempt failed with the same cause.
- 14:45:35: the same key was notified again.

No duplicate keys within one captured notification batch were found by the query. The observed amplification is repeated lifecycle reopening, rather than demonstrated concurrent duplicate inserts.

Source: [pipeline health and alerts](../../../../apps/civic-briefing/src/app/health/pipeline-health.ts), particularly latest-run selection, `FAILED_RUNS`, and absent-key resolution. Existing persistence tests exercise failed → failed deduplication and genuine success/recovery, but omit failed → running → same failure.

Evidence: [recurrence query](recurrence.sql), [recurrence counts and model-stage metadata](recurrence.log), [run/alert timelines](detail.log), [alert history](sources.log).

### 2. Real source retrieval failures generate separate incidents

There were **43 failed runs reporting that every enabled source failed during gather**. Fetch records since December 4 contain 562 network failures, 22 decode failures, four HTTP 404s, two HTTP 403s and one HTTP 522. There were also 67,985 changed/unchanged HTTP-200 fetch records. The feed is operating, with intermittent and source-specific failures, rather than every request failing.

The largest network-failure groups were Trumbull CT (106), Athens/Clarke County's `accgov.com` (90), and Rome GA (54). Stored errors include connection establishment exceeding the outbound client's five-second limit and DNS `EAI_AGAIN`. Some towns have several adapters pointing at the same host; a single host disruption can affect several source IDs and a whole town's gather step.

All three hosts, plus the Tifton control, returned HTTP 200 during current host and container probes. Container probe times were approximately 0.5–3.1 seconds. This rules out calling them a confirmed persistent outage at inspection time. It does not reproduce the pipeline's exact transport, concurrency, historical DNS conditions or document-specific paths, and does not prove the intermittent failures are fixed. Decode/404/403 cases need source-specific repair; a retry policy cannot repair an invalid feed URL or bypass a site's access policy.

Evidence: [fetch/active-alert readback](sources.log), [failure groups by host](more.log), [host probe](config-network.log), [container probe](container-network.log). The container probes used normal Node fetch; the application uses its pinned-address outbound-policy transport.

### 3. Generated prose is failing validation

Failed-run classification since December 4:

| Cause                                    | Failed runs |
| ---------------------------------------- | ----------: |
| All enabled sources failed during gather |          43 |
| Claim-grounding rejection                |          40 |
| Run lease expired                        |           3 |
| Truncated/incomplete model prose         |           3 |
| Model-service DNS/unavailable error      |           1 |

Examples include Charleston agenda-time/modal wording, Athens unsupported numbers/identifiers, Philadelphia named identifiers, Corolla's unsupported Virginia qualifier, and Bridgeport's truncated prose. Corolla's latest two model attempts both used its WTKR source and failed the same qualifier check, across the primary and fallback models. The model availability failure is distinct from an answered request whose text was rejected.

There were 501 successful and 122 partially successful runs alongside the 90 failed runs in this snapshot. An in-progress run and three skipped-overlap rows are counted separately. The deployed default allows three failed attempts per town per day; each strict briefing can also try two models. Combined with false recovery between attempts, repeated deterministic rejection produces repeated mail.

These records establish the rejection rules and affected inputs, not that every rejection is a model hallucination. Representative cited evidence/output must be reviewed to distinguish bad source geography, unsupported generation, and false-positive validator rules. The prior Tifton source-ownership geography defect is relevant input-quality work, but this investigation does not assert that it explains every grounding failure. Validation was not relaxed.

Evidence: [run failures/statuses](readback.log), [cause/town grouping](more.log), [Corolla model-stage metadata](recurrence.log).

### 4. The daily digest is disabled by an empty recipient setting

The deployed alert loop checks every 900,000 ms (15 minutes), with two immediate-alert recipients. `DAYLIGHT_DIGEST_EMAIL` exists but is empty, yielding zero effective digest recipients. The code's nullish fallback to `DAYLIGHT_ALERT_EMAIL` does not apply to an empty string. There are no digest records in the inspected period.

Thus the operator receives incident alerts without the daily aggregate designed to explain health, quiet sources and trends. This is an observed configuration effect; it does not establish whether disabling it was intentional. The current source records quiet/stale sources for the digest without immediately emailing them, so the 192 open quiet-source rows at first capture are not 192 pending urgent emails. Historical stale rows with notified timestamps should not be treated as current-policy sends without revision/time qualification.

Evidence: [effective non-secret mail settings](mail-config.log), [digest count](more.log), [digest configuration source](../../../../apps/civic-briefing/src/app/health/pipeline-digest.ts).

## Ranked corrective slices

1. **Alert lifecycle regression and repair:** keep an incident open through running/skipped/unknown retry states; resolve it on confirmed recovery or an explicit supported lifecycle transition. Prove failed → running → same failure sends once, recovery resolves, and a later genuine recurrence alerts again. Verify a changed cause separately. This addresses the demonstrated notification amplification without hiding failed work.
2. **Operator digest decision:** choose explicit recipients for a daily summary, or retain deliberate disablement. Treat empty versus unset settings clearly in setup/configuration. Do not change the deployed setting without operator authorization.
3. **Source reliability:** reproduce exact failing URLs through the deployed transport and concurrency; distinguish DNS/connectivity bursts from stale/bad adapters. Apply bounded retry/backoff and sustained-recovery rules where justified, then correct invalid/obsolete sources independently.
4. **Content validation:** review representative failed model outputs with their cited source evidence; repair locality contamination, generation or overly strict rules by cause. Re-run the exact failed cases. Do not blanket-remove grounding or locality checks.

Nashville's no-sources condition is explicitly suppressed from failed-run alerts by the current health code. Its missing briefing is separate from these repeated failure emails.

## Limits and evidence handling

No production behavior was changed and no new behavior-fix tests/builds were needed for this read-only diagnosis. Source tracing was correlated with actual persisted run and alert timelines. Counts are a captured snapshot, not a live mailbox total. Subsequent scheduled runs can change them. Probe results show present reachability only. Raw model outputs, email addresses, passwords, operational configuration files and mailbox contents were not copied into this evidence packet. Private SSH credentials were requested through the secret tool and the temporary file was removed after inspection.
