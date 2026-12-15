# Signal House V4 — processing capacity

**COMPLETE locally on 2026-12-12 for two Videos processes sharing PostgreSQL, one worker and shared scratch storage.** This establishes a bounded local configuration. Production throughput, Kubernetes and horizontal worker scaling remain unqualified.

## What happened under contention

The [capacity test](../../../../apps/video-client-e2e/recovery/capacity.spec.ts) paused the worker after an upload started. With the test queue limited to two jobs, three simultaneous submissions competed for one slot. One returned HTTP 201 and two returned 503. PostgreSQL held exactly two pending or processing rows. A second Videos container started against the same database and waited on two exclusive advisory locks. After resuming the worker both jobs reached ready, the lock waits cleared and Chrome decoded and sought through the original video. The first job produced exactly one playback file, thumbnail, playlist and one asset per listed segment. A later submission succeeded and reached ready.

The first run hit the 128-process ceiling and one thumbnail failed. After limiting FFmpeg decoder, encoder and filter threads, both jobs finished and the worker's cgroup reported zero process-limit hits on the final run.

## Operating limits

| Resource          | Enforcement                                                                                                                                                                                                                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admission         | The database serializes the count and write for creates and retries. The default ceiling is 32 pending plus running jobs combined. Set VIDEO_PROCESSING_CAPACITY to 1–32 consistently across processes. A full queue rejects new video creation and leaves failed retries unqueued. Restart recovery reads bounded batches. |
| Compute           | At most two active jobs per Videos process and two per worker. VIDEO_PROCESSING_CONCURRENCY can reduce service concurrency. Compose limits Videos to 1 CPU and 768 MiB, the worker to 2 CPUs and 1 GiB, and each to 128 processes or threads.                                                                               |
| Upload and output | Source download and worker input are limited to 25 MiB. Linux enforces a 25 MiB file limit on the worker and its children. Encodes reaching that limit fail. The worker accepts up to 10 minutes of playback and 128 HLS segments.                                                                                          |
| Deadlines         | Asset lookup has 15 seconds, source transfer 120 seconds, worker execution including lock wait 5 minutes, worker TCP response 310 seconds and derivative import RPCs a shared 120-second budget. These are stage deadlines. Database and filesystem stalls can still delay the overall job.                                 |
| Temporary disk    | The worker checks a 1 GiB workspace budget before admission, reserving two 96 MiB outputs and requiring at least 192 MiB free. It rejects completed output above 96 MiB. These checks allow transient writes during encoding. A dedicated volume quota is still appropriate for a hard filesystem ceiling.                  |
| Retention         | Successful publication and normal errors clean up temporary media. At startup and every 10 minutes, Videos and the worker check for abandoned staging and output directories at least one hour old. Cleanup respects job locks and preserves deletion fences.                                                               |

## Reproduction and limits of evidence

Follow the [isolated journey instructions](../../../../apps/video-client-e2e/README.md). This run used locally compiled service bundles and a static Go binary mounted into disposable runtime containers with real PostgreSQL, ClamAV, FFmpeg and Chrome. Docker inspection confirmed CPU, memory and process limits. Production Compose configuration validation passed.

- All five recovery cases passed in 36.4 seconds with no skips. The focused capacity rerun passed in 10 seconds. A generated 601-second clip sent directly to the worker failed with the duration limit and left no output directory.
- The Videos processing, admission, client and deletion fence suites passed 40 tests. The Go worker tests passed, including occupied slots, sparse oversized files, cancelled lock waits and pruning. Gateway, Videos and worker builds passed. Lint passed for Gateway, Videos and video-client-e2e with existing warnings.
- Only the isolated test stack was exercised. No sustained load or production-volume benchmark was run. Keep a single worker until capacity and storage coordination across multiple workers are demonstrated. These limits are initial safety choices and can reject small but long clips or source files whose encoded output grows too large.
- Published assets, backups and encrypted uploads that never get attached to a video are outside temporary cleanup. The client uploads before requesting queue admission, so a 503 can leave an unattached upload. V6 still needs a storage budget and a safe orphan and deletion policy. V5 is the next viewing and accessibility slice.
