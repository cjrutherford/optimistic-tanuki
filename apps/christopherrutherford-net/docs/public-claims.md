# Public technical claims

Claims made in the "Selected engineering work" section
(`src/landing/case-studies/case-studies.data.ts`), each tied to repository
evidence. Audited 2026-11-21 from local clones and read-only `gh` queries.
Verification is one of Verified, Qualified (true with the stated limit shown on
the site) or Removed.

| Claim                                                                       | Repository        | Evidence                                                                                    | Verification                                  |
| --------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Public AGPL monorepo                                                        | optimistic-tanuki | `LICENSE`; `package.json` AGPL-3.0-only                                                     | Verified                                      |
| Tagged Nx dependency boundaries, transitional allowlist                     | optimistic-tanuki | `docs/architecture/nx-boundaries.md`; `enforce-module-boundaries` config                    | Verified                                      |
| NestJS services over TCP                                                    | optimistic-tanuki | `Transport.TCP` in service `main.ts` files                                                  | Verified                                      |
| Gateway terminates HTTP, SSE and WebSocket                                  | optimistic-tanuki | `chat.gateway.ts`, `social.gateway.ts`, `@Sse` controllers                                  | Verified                                      |
| Go tool compiles one deployment inventory read by Compose, k8s and CI       | optimistic-tanuki | `cmd/deployment-inventory`; `ci-cd.yml` Go tests; `deploy.yml`                              | Verified                                      |
| CI: migration governance, API-client drift, format, affected gates          | optimistic-tanuki | `.github/workflows/ci-cd.yml`                                                               | Verified                                      |
| Three publicly deployed applications                                        | optimistic-tanuki | [W02 link and deployment review](../../../docs/audits/2026-12-13-christopher-rutherford.md) | Qualified                                     |
| Go daemon under systemd; CLI and dashboard share one API; SQLite            | homestead         | `docs/ARCHITECTURE.md`; `systemd/*.service`                                                 | Verified                                      |
| Separate privileged apply unit                                              | homestead         | `homestead-apply.service` split from the server unit                                        | Qualified (design, not field-tested)          |
| Installs only an owner-approved package verified by offline minisign        | homestead         | ADR-025, ADR-063; `internal/release/verify_test.go`; `debianupdate` tests                   | Qualified (design and unit tests)             |
| amd64 and arm64 `.deb` builds exist                                         | homestead         | `make deb`; `scripts/build-deb.sh`; `tests/test_s509_debian_packages.py`                    | Verified                                      |
| Builds not yet signed or install-tested on an appliance; arm64 cross-built  | homestead         | `docs/RELEASING.md`; v0.0.3 draft has no `.minisig`                                         | Verified (stated as a limit)                  |
| v0.0.3 is a draft, not yet public                                           | homestead         | GitHub release list (draft prerelease)                                                      | Verified                                      |
| Scheduler is deterministic; one supervised FFmpeg process per item          | channel-loom      | ADRs 0003 and 0004; `engine.rs`; scheduler crate                                            | Verified (design and code review)             |
| Bounded LRU precache at a capped copy rate                                  | channel-loom      | `precache.rs` byte budget and `copy_bytes_per_sec`                                          | Verified                                      |
| VAAPI is the only hardware encode path, with software fallback              | channel-loom      | `engine.rs` `h264_vaapi` path                                                               | Verified                                      |
| CI runs rustfmt, clippy, tests, Docker, Android TV and desktop builds       | channel-loom      | `.github/workflows/ci.yml`; main CI passing                                                 | Verified                                      |
| Released v0.1.2: linux-amd64 server, Tauri `.deb`, debug-signed APK         | channel-loom      | v0.1.2 release assets                                                                       | Verified                                      |
| Playwright E2E is manual; ARM unvalidated; Plex and remote HTTP not started | channel-loom      | `STATUS.md`; `PLAN-REVIEW`                                                                  | Verified (stated as limits)                   |
| Released v2.3.0                                                             | statocyst         | GitHub release v2.3.0 (Latest, 2026-11-17)                                                  | Verified                                      |
| Embedded libSQL with versioned migrations; no cross-device sync             | statocyst         | `libs/persistence`; ADR-002, ADR-004                                                        | Verified                                      |
| Separate persisted music and podcast queues                                 | statocyst         | ADR-037                                                                                     | Verified                                      |
| Electron e2e checks playback, seek, skip, queue edits, restart position     | statocyst         | `e2e/desktop.spec.ts`; not in `ci.yml`                                                      | Qualified (run locally, not in CI)            |
| Android Auto and screen-off runtime evidence recorded                       | statocyst         | `evidence/S057-android-runtime.txt` and related reports                                     | Qualified (runtime evidence only)             |
| iOS/CarPlay, macOS and Windows not device-tested                            | statocyst         | README platform section; release assets                                                     | Verified (stated as limits)                   |
| Retry classification and backoff; DVR lifecycle tests                       | epg-manager       | `recorder.ts`; `retry-resilience.test.ts`, `dvr-lifecycle.test.ts`                          | Verified                                      |
| Recording in `.part` segments joined to one MP4; boot-time stitching        | epg-manager       | `recorder.ts` `.partN` and concat demuxer; startup recovery                                 | Qualified (partial recordings may have a gap) |
| Stream URL resolved from the database when recording starts                 | epg-manager       | README feature; recorder code                                                               | Qualified (README and code review)            |
| Release workflow reruns unit and e2e and publishes a pinned GHCR image      | epg-manager       | `release.yml`; v0.6.1 release                                                               | Qualified (GHCR listing not inspected)        |
| Released v0.6.1; debug-signed Android APKs                                  | epg-manager       | GitHub release v0.6.1                                                                       | Verified                                      |

## Changed, qualified or removed claims

- Homestead "v0.0.3 ships signed Debian packages": removed. The release is a
  draft, the packages are not in `SHA256SUMS` and carry no signature. Copy now
  says the builds are unsigned and not install-tested, and no release link is
  shown.
- Homestead "signed package updates ... APT transaction": reworded to the
  verified design (owner-approved package, offline minisign verification) and
  marked as unit-tested only.
- TunerDaemon "writes segmented MP4": removed. The recorder writes `.part`
  segments and joins them into one MP4 at finalization.
- TunerDaemon "Published container images and versioned releases": narrowed to
  the release workflow pushing a pinned image.
- Statocyst "only one queue is active": removed. Separate persisted queues are
  documented; single-active behaviour was not confirmed.
- Statocyst "Electron end-to-end tests assert ...": qualified as run locally,
  not in CI.
- Optimistic Tanuki "current build and test status sits on the Actions tab":
  removed, because it implied a healthy main. Copy states the gates that exist.
- Optimistic Tanuki workspace project counts: removed. The totals include e2e
  projects and libraries and do not count products.
- Optimistic Tanuki "portfolio of products": the December 13 review limits live links to Forge of Will, Optimistic Tanuki and Towne Square. A public repository alone does not establish a deployment.
- ChannelLoom v0.1.4 publishes both Linux architectures. ARM execution and full ErsatzTV parity remain unverified.
- No metrics, adoption figures, or links to playable media appear in the
  section.

## December 2026 portfolio refresh

The earlier release and packaging observations above are historical. The
current release labels come from the checked-in GitHub snapshot. From the
workspace root, run `pnpm nx run christopherrutherford-net:sync-releases`
before publishing, review the generated changes and build the site. The
refresh requires an authenticated GitHub CLI. It reads four named public
repositories, writes only after all lookups succeed and leaves normal builds
independent of GitHub. A release tag establishes publication only.

- Homestead documents [agent responsibilities](https://github.com/cjrutherford/homestead/blob/main/AGENTS.md).
  The [alert implementation](https://github.com/cjrutherford/homestead/commit/5d372ed5180bfb635db22d0a72e423bad86f5c77)
  and [review correction](https://github.com/cjrutherford/homestead/commit/150bf4dad6cc2614e98af5858ef616b5bbeedb29)
  show the change to the monitoring rule and its regression test. They do
  not establish which lines an agent wrote.
- Quick-RTS documents [canvas and playtest coverage](https://github.com/cjrutherford/quick-rts/commit/01a0d2b155701d1775fa88db05973c6ddd127515)
  and [browser fallback](https://github.com/cjrutherford/quick-rts/commit/39676f38d283ed2034e137914cd547dac8a86aed).
- OpenCode Model Guide documents [agent scoring](https://github.com/cjrutherford/opencode-model-guide/commit/22112d13fe457680a859b32d2430bd9666a9a569)
  and [provider evidence](https://github.com/cjrutherford/opencode-model-guide/commit/a86b2d0ed651961ed8fdf2b7dd1b6ebea2740a3c).
- Cradle of Cities documents [route tests](https://github.com/cjrutherford/cradle-of-cities/commit/9198733985bce14b9ef48c139db14538c656e6ef)
  and [staffing tests](https://github.com/cjrutherford/cradle-of-cities/commit/ff612df55a5825543e2082e76c3029a1a23dcbf3).
- The project explorer links to the public game demos for Quick-RTS, Something in the Static,
  and Cradle of Cities. All three responded over HTTP. Gameplay was not evaluated.
  T3 Code is labeled as a fork contribution. Private work is summarized
  without repository names, source links or operational configuration.

## Screenshot inventory · January 1, 2027

All nine case-study screenshots use dated WebP filenames. When a UI changes,
recapture the corresponding view, check it for personal data, replace the
dated asset, update its description and record the source here. The portfolio
E2E tests check that every capture decodes on desktop and mobile. Release
metadata synchronization does not refresh images.

| Application             | Capture source                                                                                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quick-RTS               | [Published Studio](https://cjrutherford.github.io/quick-rts/studio/) with a snowy map loaded                                                                                                  |
| Cradle of Cities        | [Browser game](https://cjrutherford.github.io/cradle-of-cities/) after loading, showing the main menu                                                                                         |
| OpenCode Model Guide    | [Published guide](https://cjrutherford.github.io/opencode-model-guide/), including its own data update date                                                                                   |
| Statocyst               | [Desktop build](https://github.com/cjrutherford/statocyst/tree/49269c059b775c982ce568c5ebf032c8ee9a3060) running the demo library, captured by the project's Electron screenshot script       |
| TunerDaemon             | [Angular and API build](https://github.com/cjrutherford/epg-manager/tree/b692d1e7693a9555c32b30194852e0851c8b3100) with the project's E2E fixture database. Dashboard counts are synthetic.   |
| Optimistic Tanuki       | [Public homepage](https://optimistic-tanuki.com/) in the signed-out early access view                                                                                                         |
| Homestead               | [Embedded dashboard build](https://github.com/cjrutherford/homestead/tree/6b783cfadc4b467e2893f672a32085cfccb88982) with a temporary E2E owner and local app catalog. No apps were installed. |
| Something in the Static | [Published browser game](https://cjrutherford.github.io/something-in-the-static/play.html) after starting a new local sanctuary without an account                                            |
| ChannelLoom             | [v0.1.4 Linux amd64](https://github.com/cjrutherford/channel-loom/releases/tag/v0.1.4) running locally. Studio shows five sample channels using synthetic media.                              |
