# Signal House V6 — operating user uploads

**HOLD public launch.** Local testing on December 12, 2026 covered report handling, media access, recovery and the Videos account lifecycle component. Production settings and public upload permissions were unchanged.

## Review a report

A signed-in viewer can select **Report video** on a watch page. The gateway checks the Signal House identity, app scope and current visibility before submitting to Social. Reporting alone leaves the video available. Anonymous visitors see a sign-in link.

Run the [operator utility](../../../../scripts/signal-house-ops.cjs) from a secured checkout with dependencies installed. Use a named database login supplied through the operator's secret manager using standard pg environment settings. Both ot_social and ot_videos must be on the configured host. Restrict permissions to reading the relevant rows, updating report status and video visibility and timestamp, and inserting moderation actions. Reserve writes for reviewers. The test stack used a disposable database identity. Production permissions still need verification.

```sh
node scripts/signal-house-ops.cjs queue
node scripts/signal-house-ops.cjs hold "$REPORT_ID" "$REVIEW_TICKET"
# After successful appeal, use the report that established the hold
node scripts/signal-house-ops.cjs release "$REPORT_ID" "$APPEAL_TICKET"
# For an unrelated report where no restriction is justified
node scripts/signal-house-ops.cjs dismiss "$OTHER_REPORT_ID" "$OTHER_TICKET"
```

1. Review the oldest 100 open cases by report ID, content ID, reason and age. Use the restricted case record for details. Escalate credible immediate danger promptly to the incident lead. Avoid downloading suspected illegal material or disclosing the reporter. Record the decision and rationale in a private ticket. Use only an opaque ticket reference in commands.
2. Apply a hold if warranted. Check that the watch metadata and direct files are inaccessible. Notify the creator through the approved private channel and provide an appeal path. Have a second reviewer assess appeals. Release returns the item to private so the creator decides whether to publish again.
3. Reconcile the report and moderation actions before closing the case. The databases commit separately. A requested action records the database login and ticket before the visibility change. If interrupted, inspect both records and retry the same decision, report and ticket when still pending. Escalate conflicting states. Never force a video public by editing the database.

The Chrome [review journey](../../../../apps/video-client-e2e/operations/review.spec.ts) passed on the restored stack in 11.5 seconds with two accounts and no skips. A viewer could report but could not access operator reports. While held, both accounts lost metadata, channel listing and saved source, MP4, thumbnail, playlist and segment access. Creator edits and creating a new video from the held source failed. After release the viewer could neither see nor report the private item. The owner played and deleted it and the source URL returned 404. This is a per-video restriction. Previously downloaded copies and separately uploaded duplicates remain outside its reach. Dismissal and interrupted decision recovery still need dedicated drills.

## Capacity and costs

Assume sufficient local storage for fully self-hosted operation. The upload allowance is **2 GB (2,000,000,000 bytes) per creator profile** across channels. Assets measures decoded originals and custom thumbnails before encryption. Worker-generated copies are excluded. For legacy video bindings without byte counts, reserve 25 MiB per original or custom thumbnail. Unbound historical files are outside this calculation. No historical files were changed.

Assets locks the profile in PostgreSQL while counting usage and inserting the pending reservation. Pending uploads and deletions count until removal. Removing a video listing alone does not reclaim the underlying files. If the thumbnail exceeds quota after its video was accepted, the client requests removal of that unlinked source and warns if cleanup fails. A failed or interrupted upload can still leave stored files. Keep asset cleanup and creator-facing storage management in the launch backlog.

The [database test](../../../../apps/assets/src/app/video-upload-quota.postgres.spec.ts) ran on disposable PostgreSQL 17. With seven bytes left, exactly one of two concurrent seven-byte reservations succeeded. A further byte was rejected. Another creator could reserve space and physical row removal restored the allowance. To reproduce, set SIGNAL_QUOTA_TEST_PORT and SIGNAL_QUOTA_TEST_PASSWORD for an isolated loopback PostgreSQL instance with role and database quota_test. Run `pnpm nx run assets:test --runInBand --skip-nx-cache --testFile=video-upload-quota.postgres.spec.ts`. Assets, gateway and upload component tests cover decoded sizes, HTTP 413, feedback and thumbnail cleanup. The quota has not been exercised on production.

The [processing limits](../2026-12-12-signal-house-capacity/README.md) include a 25 MiB source, ten minutes of playback and a default ceiling of 32 queued plus active jobs. The oversized and malformed upload journey passed again. These limits do not cap total storage or egress.

For planning, assume 10 uploads per day over 30 days and reserve 25 MiB per source, 96 MiB of derivatives and another 25 MiB for a custom thumbnail. That gives 300 × 146 / 1024 = **42.77 GiB** of added storage before backup and overhead. At 1,000 complete 25 MiB MP4 plays daily, monthly delivery is **732.42 GiB** before HLS, retries, thumbnails and probes. These are illustrative platform-wide figures across multiple creators. Monitor disk growth, backups and outbound traffic on the self-hosted system. No paid storage budget is assumed.

## Monitor and recover

```sh
node scripts/signal-house-ops.cjs health
node scripts/signal-house-probe.mjs "$ORIGIN" "$PUBLIC_CANARY_UUID" > current.json && cmp baseline.json current.json
```

Set VIDEO_PROCESSING_CAPACITY to the same value as Videos. Health exits 0 when clear, 1 for execution errors and 2 for a full queue, processing older than 12 minutes, a failure updated within the hour or a pending report older than 24 hours. The malformed upload triggered exit 2. Route processing alerts to operations and overdue reports to reviewers. Inspect worker availability, disk and queue age before retrying. Use a short, stable synthetic clip for the [probe](../../../../scripts/signal-house-probe.mjs). Record baseline output on a known-good release. It downloads the complete media and checks watch HTTP, public ready metadata, a 100-byte range and media hashes. Run a browser playback journey after recovery.

1. Record image IDs, configuration revision, encryption key references and baseline. Stop writers and shut PostgreSQL down cleanly for a cold backup. Archive the PostgreSQL data directory and Assets storage together with ownership preserved. Check both archives against SHA-256 digests. Store backups securely and preserve keys separately.
2. Restore into fresh isolated volumes with the same PostgreSQL image and compatible application builds and keys. Keep the original volumes untouched. Start the database and scanner, then dependencies, worker and Videos, then gateway and client. Skip seeding and database initialization. Compare the probe result, case history and processing state before switching traffic.
3. On a failed probe, isolate the affected release and restore the recorded application configuration and compatible images. Verify IDs, probe and playback before resuming traffic. If schemas are incompatible, keep writes stopped and rehearse recovery separately before cutover.

Two disposable Compose projects used local development builds. The cold restore retained four moderation actions, a failed job and a ready public clip. MP4 (161,794 bytes), JPEG (8,547), playlist (154) and one segment (180,104) matched the baseline by SHA-256. A deliberately unreachable gateway returned 504. Restoring the client configuration recovered the same image ID and all hashes. This demonstrated configuration rollback only. Production still needs off-host restore, key recovery, timed recovery objectives, alert delivery and a rollback across release versions.

## Data rights and remaining launch gates

All 17 focused account tests passed, including real PostgreSQL export snapshots spanning seven sources and over 1,000 identities. A separate creator fixture exercised the deletion fence, erase and readback with the existing migration. It verified a private anonymized placeholder with cleared media references and preservation of another viewer's record. Authority, worker and staging were test doubles using a supported local-hub grant. The [platform deletion contract](../../../../libs/models/src/lib/libs/account-deletion/account-deletion.contract.ts) excludes video-platform. Prove Signal House account export, authorized deletion, physical media removal and retention expiry end to end before launch.

Chris is the initial reviewer. The product owner still needs to assign incident coverage, a private abuse contact and an independent appeals contact. Operations must provision and test restricted reviewer access, alert delivery and recovery. Keep the launch decision open until those checks and the account lifecycle journey pass.

Development builds passed for social, gateway, videos and video-client. Six projects passed 96 focused tests. Seven affected projects passed lint with warnings. The creator publication journey also passed on the original stack. No production deployment was performed.
