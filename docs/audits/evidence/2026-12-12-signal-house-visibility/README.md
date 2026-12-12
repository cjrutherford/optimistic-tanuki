# Signal House V3 — visibility and mutations

**COMPLETE locally on 2026-12-12 for the tested gateway routes.** The [visibility test](../../../../apps/video-client-e2e/visibility/visibility.spec.ts) created two independent creator accounts and a guest session in system Chrome. It uploaded a private 16-second clip, verified playback and then reused the same URLs across visibility changes and deletion. The test required multiple segments and requested every segment in the playlist.

| State         | Creator                                   | Other account and guest                                                |
| ------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| Private       | Channel listing, watch metadata and media | Hidden from listings and schedule. Metadata and all media returned 404 |
| Unlisted      | Channel listing, direct playback          | Direct playback with the link. Hidden from public and channel listings |
| Public        | Listed and playable                       | Listed, scheduled and playable                                         |
| Private again | Owner access preserved                    | Previous links returned 404 and the scheduled item disappeared         |
| Deleted       | Previous links returned 404               | Previous links returned 404                                            |

Media checks covered the original upload, a 100-byte MP4 range, JPEG, manifest and each segment. Original files stayed creator-only in every live state. The creator changed the title and visibility and deleted the video. The second account could neither reuse the source nor edit or delete the video. Guest mutations were denied. Private view increments and scheduling were denied to unauthorized callers. An anonymous viewer decoded and sought through the unlisted video.

## Verification

- Follow the [local stack instructions](../../../../apps/video-client-e2e/README.md). This run used an isolated Compose project, development builds mounted into the service containers, real PostgreSQL, authentication, asset storage, scanning and the FFmpeg worker. No production changes.
- The visibility test passed in 16.1 seconds. The separate public upload journey passed in 9.4 seconds. The oversized and malformed upload recovery case passed in 9.2 seconds after adding the disposable project name to the recovery harness. No skips in these runs. The other interruption scenarios were last exercised in V2.
- Focused Nx tests passed across 13 suites with 176 tests. Development builds passed for gateway, videos and assets. Lint passed for those services and video-client-e2e with existing warnings.
- In a separate legacy simulation, the test operator removed the video restrictions from five disposable assets on a video-client profile. Anonymous reads of the public MP4, thumbnail and manifest succeeded. The original and unbound segment returned 404. All five returned 404 after changing the video to private.

## Rollout limits

Deploy coordinated versions of Assets, Videos and Gateway. New uploads and derivatives use an internal restriction in the existing JSON column. Legacy ordinary images and videos require an additional profile lookup. Inventory existing video profiles before rollout. Unlinked media on those profiles, including old HLS segments and potentially standalone artwork, fails closed. Reprocess legacy streams or verify their bindings before enabling HLS. No historical production data was inspected or changed.

Deletion removes the video and view records and revokes access through those video links. Storage reclamation, backups, copies already downloaded and retention remain separate operational work. V4 covers worker concurrency and resource limits.
