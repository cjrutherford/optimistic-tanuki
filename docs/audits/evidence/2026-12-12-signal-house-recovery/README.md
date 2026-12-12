# Signal House V2 — processing recovery

**COMPLETE locally on 2026-12-12 for the tested single-service configuration.** Signal House is the display name in the browser, app bar, account pages, about text and registries. The app ID remains `video-platform`, the permission scope and Nx project remain `video-client`, and the existing URLs are unchanged.

## Observed results

The [upload journey](../../../../apps/video-client-e2e/journey/upload.spec.ts) passed in 10.8 seconds. The [four recovery tests](../../../../apps/video-client-e2e/recovery/processing.spec.ts) passed in 27.5 seconds. Neither run skipped a case or retried a test.

| Scenario            | Evidence                                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publication         | Chrome checked the Signal House title, decoded and sought through a generated clip, then repeated playback after reload and in an anonymous session. The JPEG thumbnail, HLS playlist and all listed segments returned 200. |
| Interrupted worker  | The test paused the worker and stopped it after staging began. My Channel showed the failure. Retry processed the same video and it played. The API refused to queue the ready job again.                                   |
| Interrupted service | Both services stopped with an input staged. Restart recovered the job without another upload. The video played and the job's staging and output files were absent.                                                          |
| Invalid input       | The browser blocked a file one byte above the existing 25 MiB scanner limit. A direct oversized request returned 413. Invalid MP4 bytes produced a failed job and a 404 watch API response.                                 |
| Competing retries   | Two concurrent requests for the same failed job produced one accepted retry. A second signed-in creator could neither list nor retry it.                                                                                    |
| Dropped transfer    | Playwright aborted one asset request. The form kept its selection and a new full transfer succeeded. There is no byte-offset resume.                                                                                        |

The final database check across development runs found thumbnails on all nine ready videos and none on three deliberately malformed jobs. The source staging and worker directories had no remaining media files. Worker lock files are retained. Processed asset publication follows local output cleanup. Encrypted assets created during a partial import still need orphan reconciliation testing.

## Coverage and operating limits

The [reproduction instructions](../../../../apps/video-client-e2e/README.md) require an isolated local Compose project. Recovery tests deliberately interrupt containers. This run used local development bundles with a rebuilt Go worker image, real PostgreSQL, ClamAV, asset storage and system Chrome. No production services or user data were used.

The client, gateway and videos development builds passed. Go tests and the affected TypeScript tests passed, including the corrected controller tests after changing retry payloads. Six separate account-export PostgreSQL tests require their own opt-in fixture and did not run. Lint passed with existing warnings in the legacy browser suite and a gateway directory test.

Creator requests use the signed-in profile. The service conditionally changes failed jobs to pending and serializes processing for each video with a PostgreSQL advisory lock. The obsolete HTTP completion route was removed. The worker returns its results directly to Videos. Any external caller of that route would need to migrate. The creator view currently lists the 50 most recent jobs and uses manual refresh.

V3 still needs a full visibility and mutation matrix, especially direct URLs for original files, thumbnails and HLS segments. V4 must exercise multiple replicas, sustained load, queue limits and recovery during partial imports. The single-service result does not establish production readiness.
