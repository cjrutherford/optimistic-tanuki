# Signal House V5 — viewing experience

**COMPLETE locally on 2026-12-12 for the tested browser and service configurations.** Follow the [verification instructions](../../../../apps/video-client-e2e/README.md) to reproduce both test paths.

## Browser playback

The [playback suite](../../../../apps/video-client-e2e/playback/decoded.spec.ts) passed all 12 cases in 23.2 seconds with no skips. System Chrome 158, Playwright Firefox 155 and Playwright WebKit 26.6 each passed the four cases below. The test intercepted HTTP requests against a development browser build and served real FFmpeg-generated silent H.264 MP4 bytes, including range requests. Linux WebKit used locally extracted libmanette, hidapi and GStreamer plugins.

- Decoded frames advanced, seeking worked and playback survived reload and a second 375 × 812 session.
- A processing record never requested the original file.
- A failed record never requested the original file.
- An initial media failure exposed a keyboard-accessible retry. Holding the response open produced a buffering message. Releasing it resumed playback. K toggled play and pause, J and L sought five seconds, and M toggled mute.

## Live local services

Two Chrome journeys passed individually with a disposable Compose stack, locally compiled services and real account registration, scanning, transcoding and video storage.

- The [creator journey](../../../../apps/video-client-e2e/journey/upload.spec.ts) passed in 9.9 seconds. The creator and an anonymous session played the published video. The thumbnail, HLS manifest and every referenced segment were fetched.
- The [viewer journey](../../../../apps/video-client-e2e/journey/viewer.spec.ts) passed in 11.8 seconds. The upload page displayed the caption policy and preparation status. The home, watch, channel and history pages fit a 375-pixel viewport. The original channel navigation measured 401 pixels and now wraps into two columns.
- A second creator subscribed from Watch, reloaded, verified the owner's count, unsubscribed on Channel and verified removal after reload. Returning an explicit deletion acknowledgement fixed a case where removal succeeded but the UI reported failure. Cross-account subscription creation and listing requests were denied.
- History started disabled. The viewer enabled it, played a clip, opened it from history using Enter and cleared it. The app stores only the 20 most recent distinct video IDs and timestamps per signed-in profile in tab session storage. The history page checks access again before showing metadata.

The client, gateway and Videos development builds passed. Five focused client suites passed 43 tests and the gateway controller suite passed 14. Lint passed across five projects with existing warnings.

## Release boundaries

- **REWORD** — History does not sync between devices or resume a saved playback position. The README now reflects that scope.
- **COMPLETE** — The uploader tells creators to include visible captions for speech and important sounds. Separate tracks and automatic captions remain unsupported. Creator compliance was not measured.
- **DEFER** — Comments remain a planned feature. The viewing UI makes no comments promise.
- Desktop WebKit is an engine check. Physical iOS and Android devices, native Safari HLS decoding, audio, screen readers and sustained bandwidth throttling remain unverified. The delayed response test covers buffering and recovery. V6 remains the operational release gate.
