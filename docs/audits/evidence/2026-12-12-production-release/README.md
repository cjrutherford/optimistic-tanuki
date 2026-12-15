# Production release — PR 314

Revision: `0e0e65f353f4952eeae1133e4f8543f5273b57f2`, immutable image tag `sha-0e0e65f`.

The PR merged after 97 passing checks. Main CI/CD run 48929750406 concluded success; its nonblocking staging-overlay job failed separately. Production uses the operator's `/home/chris/deploy-tanuki.sh` on tanuki-central, not the staging overlay.

Status: **deployment complete and runtime checks verified**.

## Verified at 2026-12-12 11:43–11:44 UTC; refreshed at 12:47–12:49 UTC

- All 48 running platform application containers use the release tag. Running image IDs match the tag IDs; recorded revision labels match the merged revision.
- All 53 running containers are running; no defined health check reports unhealthy. Services without health checks are not thereby functionally qualified.
- Forge of Will, Optimistic Tanuki and Towne Square homepages return HTTP 200 with a browser User-Agent.
- Daylight edition listing and Nashville GA source status return HTTP 200; Nashville reports `has-sources`.
- Nashville's latest published briefing is dated 2026-12-11, with one source and a quiet-week result. This is a readback, not a new publication claim.
- Tifton's latest 2026-12-11 briefing remains readable and still contains the previously identified Albany material. Historical content reclassification/regeneration remains open.
- Previously recorded mount destinations and named volumes match. The predeployment receipt does not record bind source paths, so exact bind-source equivalence cannot be established from that receipt.
- The preserved host backup SHA-256 remains `2b2ae2fd6c2531bebe72f8823f0e32d1fee576e276ccf9e6562cf2ff73ca9ab0`.

Sanitized receipts are retained locally in `.agent/release-evidence/`: `production-after-0e0e65f.json`, `verification-summary.json`, `public-after-0e0e65f.json`, `daylight-detail-after-0e0e65f.json`, and `mount-comparison.json`.

## Script completion

The first rollout stopped after starting ClamAV and left mixed versions. The authorized retry completed application replacement and migration checks, and is currently removing old images. At 2026-12-12T12:37:17Z the original deployment process remained active (78 minutes elapsed), removing an older Video Client image (`sha-c221c72`); host free space was 373 GiB. Cleanup is progressing; the completion log still ends at its cleanup header. Its final Civic-service step and final exit still require observation. Do not start another deployment while this process remains active. Runtime verification above does not claim the script has exited.

This deployment does not close the remaining application production-readiness gates recorded in the master audit.
