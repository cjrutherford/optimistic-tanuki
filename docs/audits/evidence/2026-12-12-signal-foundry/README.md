# Signal Foundry · R09A–D

December 12, 2026 · Local production build · Browser-local projects

The template workflow passed in Chrome at 1280 × 850 and 390 × 850. A synthetic offer called Field Notes used a web page, email, social posts and a flyer. The [walkthrough](../../../../tools/marketing/check-workspace.cjs) starts an ephemeral loopback server from the production build with template-only, unavailable-model and local Ollama modes.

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
node tools/marketing/check-workspace.cjs --disabled
node tools/marketing/check-workspace.cjs
# Optional live check against local Ollama with granite4.2:3b installed
node tools/marketing/check-workspace.cjs --live
```

## Follow-up verification

The app suite passed 156 tests in 17 suites. The product theme suite passed 11 tests. The affected model and limiter tests passed after the final headline and concurrency changes.

- **Startup.** The production initial bundle fell from 1.27 MB to 878.00 kB (206.56 kB estimated transfer) against the unchanged 1 MB warning threshold. Browser project validation uses the installed Zod package’s v3 entry point to avoid importing its full v4 locale catalog. The results component and several shared styles still exceed their separate stylesheet warning budgets.
- **Access.** The default theme no longer logged the 7 to 1 contrast failure. Axe reported zero automated WCAG 2.0/2.1 A and AA violations on the overview, offers, new brief and editor at 390 and 1280 pixels. Keyboard editing, version restore and downloads passed. This excludes manual screen-reader review, alternate user themes and physical devices.
- **Hosting.** Compose configuration and the production Kubernetes overlay rendered successfully. AI is disabled by default. Health, no-store capability discovery, disabled model responses and denial of the config and usage URLs passed against the local production server. The browser restricts network connections to its own origin. HTTPS image references can still contact external hosts. See the [hosting settings](../../../../apps/marketing-generator/README.md#hosting).
- **Model quality.** The initial full-campaign request hit the 25-second deadline. Earlier short responses repeated names and fabricated collaboration features. The wizard now requests headline suggestions, retains supporting text from the brief and marks accepted changes as hybrid. Basic filters reject repeated labels, duplicates, markup, some unsupported numbers and off-topic copy. They cannot establish factual accuracy. With local Granite 4.2 3B at temperature zero, the synthetic Field Notes run accepted one of six suggestions in 10.05 seconds. The other five retained templates. The accepted title, “Field Notes Journaling App”, was accurate but generic. One earlier trial accepted no suggestions. Quality remains experimental.
- **Capacity.** Allowing two concurrent operations against one device led to a 25-second timeout. With the new one-operation limit, a three-request burst returned one applied response in 11.78 seconds and two HTTP 429 responses in 12 ms each. The client uses local templates on rejection. The six-start rolling minute cap is shared across both model routes in one server process.

## Release boundary

The local template workflow is ready for a deployment trial. No production deployment was performed. Before inviting users, check HTTPS forwarding, proxy log retention and downloads on the intended host. Backups are plaintext and include the brief. Anyone using the same browser profile can see local projects. There is no hosted recovery or account isolation.

Keep AI disabled for public use until more representative briefs demonstrate consistent quality, the operator confirms model retention, and a shared capacity policy covers all replicas. Review claims and links before publishing.
