# Video Client V1 — creator to viewer

**COMPLETE locally on 2026-12-12.** The [required journey](../../../../apps/video-client-e2e/journey/upload.spec.ts) passed twice after the final view-count and navigation assertions were added. The repeat started from empty PostgreSQL and media volumes and took 11.2 seconds in Chrome after startup. One test passed with zero retries and zero skips. The browser used real HTTP and cookie sessions. Email verification used the isolated stack’s automatic verification setting.

## Observed behavior

- A new user registered, signed in, opened channel management after a full navigation, created a channel and submitted a generated six-second H.264 video through the upload form. ClamAV scanned the upload. The Go worker produced a distinct playable asset and an HLS manifest.
- The app waited for ready status and opened the watch page. Chrome decoded frames, advanced and sought past three seconds. Playback also worked after reload and in a separate signed-out context. Each play received a successful view acknowledgement. Both API and database readback showed three views.
- Independent anonymous requests returned HTTP 206 and exactly 100 bytes for MP4 bytes 0–99, HTTP 200 for the playlist and HTTP 200 for its 179,916-byte segment. The source staging area contained zero files after completion.
- The development builds for video-client, gateway and videos passed. The worker image built. Focused tests passed for the upload components (15), gateway video controller (13) and processing service (4). The latter checks temporary file removal on success, worker failure and rejected media reads. Four lint targets passed with 92 existing warnings in the legacy video suite and one in a gateway directory spec.

## What changed

The SSR proxy preserves the browser host for registration. The registry app ID remains `video-platform` and the permission scope is `video-client`. Protected navigation restores the session profile. The gateway checks the creator against the channel and supplies the initial processing state. A successful view write gets an explicit reply so the gateway can acknowledge it.

Storage files contain encrypted envelopes. The service now requests the source from authenticated internal media delivery after checking ownership. It stages the decrypted input with private permissions under the video deletion fence and removes it in a finally block. The worker runs as UID 1000 so videos can read its private output directory.

## Reproduction and limits

See [local commands](../../../../apps/video-client-e2e/README.md). This run used current development bundles mounted into local runtime containers, a Node 22 SSR container, local dependency images and a newly built transcoder image. The isolated Compose overlay started real migrations, permission seeds, the scanner, media services and audience checks. No production data or deployment was involved. A full rebuild of all release images and external identity-provider login remain unverified.

Before rollout, verify that an existing processing volume and its fence directory are accessible to UID 1000 without losing any fences. The videos service needs the same internal media URL and secret as the gateway. Existing profiles created under an earlier scope require compatibility testing. Do not advertise private uploads until V3 covers direct asset access.

V2 remains open for interrupted jobs, duplicate work, malformed and oversized files, thumbnails, retries and visible failures. Include cleanup of plaintext worker output and crash-interrupted staging. V3–V6 still cover access boundaries, scale, viewing accessibility and operations. The older conditional suite remains outside this acceptance result.
