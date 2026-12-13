# Signal Foundry · R09A–D

December 12, 2026 · Local production build · Browser-local projects

The template workflow passed in Chrome at 1280 × 850 and 390 × 850. A synthetic offer called Field Notes used a web page, email, social posts and a flyer. The [walkthrough](../../../../tools/marketing/check-workspace.cjs) starts an ephemeral loopback server from the production build and directs model traffic to an unavailable local endpoint.

| Slice                 | Evidence                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A · Campaign          | An incomplete custom brief blocked review. Selected the second direction, typed web and flyer edits, regenerated another block, saved a version, changed the web copy and restored the version. Both edits and the selected direction survived a direct reload. The editor keeps focus across immutable updates. The first snapshot uses the generated project.                                              |
| B · Recovery          | A clean profile rejected an invalid file, imported the backup as a separate copy and retained the edited text and history after reload. Unit checks cleared storage and restored an earlier imported version. Simulated blocked reads, full storage and corrupt JSON each allowed generation and backup. The unreadable project store remained intact.                                                       |
| C · Exports           | Downloaded HTML, Markdown, JSON and manifest at both widths. Parsed the JSON files, compared all eight paths, checked both edits in Markdown and opened the HTML documents in a separate page. Tests covered safe links, rejected markup, image fallback and duplicate material filenames. Remote images still require network access.                                                                       |
| D · Limits and access | No model requests during either template flow. The API refused missing consent, returned templates through six unavailable-model requests and returned HTTP 429 on the seventh. Tests covered concurrency, rolling expiry, model abort, client timeout, malformed replies and simulated AI provenance. Editors had accessible names, accepted keyboard input and the result page had no horizontal overflow. |

## Reproduce

Run from the repository root with system Chrome installed.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx run marketing-generator:test --runInBand
pnpm nx run marketing-generator:build:production
node tools/marketing/check-workspace.cjs
```

The application suite passed 154 tests across 17 suites. After the final consent and timeout changes the four affected suites passed 113 tests, including the added abort test. The final production build and Chrome walkthrough passed. The initial bundle was roughly 1.27 MB against a 1 MB warning threshold. Shared style and Angular warnings remain. Theme diagnostics reported a missed 7:1 contrast target.

## Release boundary

Backups are plaintext and contain the brief. The current browser profile is the privacy boundary. There is no account isolation or hosted recovery. Imported remote image links can contact the image host. Do not promise rendered artwork or automatic publishing.

The server caps model calls at 25 seconds and the browser at 30 seconds. Two concurrent calls and six starts per minute are provisional per-process defaults shared by both endpoints. Confirm deployment-wide capacity and retention policy before public model access. No live model, production proxy, screen reader, physical mobile device or public deployment was tested. Review generated claims and links before use.
