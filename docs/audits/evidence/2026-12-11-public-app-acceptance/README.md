# Public application acceptance batch — 2026-12-11

R01–R03 were investigated and bounded repository fixes were verified locally. **No deployment, restart, migration, account mutation, email send, source crawl or briefing regeneration was performed on tanuki-central.** The operator requested that it remain unchanged. Production acceptance remains conditional on the outstanding operational gates.

The checkout is on `main`, based on `c221c72c88c60edbff48bb25f484245d7794f7d2`, with previous authorized work and this batch uncommitted. Local test builds are dirty builds; their generated manifests deliberately use an unknown revision. They are not represented as the deployed revision.

## R01 — Forge of Will

Read-only SSH inspection on the operator-confirmed tanuki-central host found `fow_client_interface` running image ID `sha256:bda9fe171904197d6c2c559e3aff5c143a9801b365e8020edd15fc9bedb796d3`, with OCI revision label `c221c72c88c60edbff48bb25f484245d7794f7d2`. The public root returns 200. `/deployment-manifest.json` redirects to `/`, so the deployed browser files cannot yet be checked through the existing manifest probe.

Local repair: the Forge Docker build now calls the existing manifest generator with revision/workflow metadata. The generator and public probe accept Forge explicitly. Tests exercise generation, actual fixture HTTP asset matching, and the image build contract. The locally built Forge server serves its manifest with revalidation and serves dynamic documents/session redirects with `no-store`.

Decision: bounded provenance/cache repair locally verified; deployed repair and whole-product production acceptance remain open. The December 9 controlled-stack lifecycle scorecard is reused as historical evidence, not claimed as a fresh production run. A full Docker image build/push was not run.

## R02 — Optimistic Tanuki

Read-only host inspection found `ot_client_interface` running image ID `sha256:3654a5134b1e25338fcedbee825f6e1a6c33fc8d9d8b71946de7481f3c86825b`, with the same full OCI revision label. The public probe matched 87 same-origin browser files to the served manifest and expected revision, with zero mismatches. Two external critical resources remain unchecked: this is not complete verification of every dependency or server/backend code.

The deployed homepage and manifest were served with a one-year public cache policy. Local repair: shared SSR cache policy revalidates stable files/documents/manifests while preserving long-lived caching for hashed JavaScript/CSS. Dynamic documents and session redirects use `no-store`. The three public frontends consume the same policy.

Decision: cache repair locally verified. The deployed image/revision observation supplies part of X02, not acceptance of all X02 requirements. X01–X04 remain open in the canonical handoff.

## R03 — Towne Square and Daylight

Read-only host inspection found `ot_local_hub` running image ID `sha256:8bb7be6d3118f04562f8d631d843499978f17768e6bec31b139e800fa69ac2de`, with the same full OCI revision label. The public probe matched 97 same-origin files with no mismatches or unchecked critical resources. Relevant gateway/civic service identity labels were also recorded. Runtime image IDs and OCI labels are observations, not signed source attestations.

The operator added Nashville/Tifton briefing investigation, Albany content in Tifton, published-town discovery and nearby-first ordering:

- The public API reports 161 towns with published editions. Tifton's December 10 edition renders in the deployed browser. Nashville has no published briefing; its page correctly shows a no-sources notice. This is not a platform-wide absence of editions.
- Read-only database queries found five enabled Tifton sources and fourteen stored briefings. Nashville's November 24 discovery adopted zero sources and refused 73 candidates: 70 failed Georgia locality confirmation, two yielded nothing parsable, and one had no recent dated items. The deployed scheduler is enabled and re-sources every **30 days**, so a failed search is not retried every day. No safety check or deployment setting was bypassed.
- Albany item `25610` was included in Tifton because the source was owned by Tifton. Its coverage is `mentions`, and its body does not mention Tifton. The geographic filter returned `source owned by edition` before checking the mention requirement. Local repair: mentions-only news must establish geographic relevance even when its source is owned by the town or a place within it. Explicit jurisdiction and all-coverage/government behavior retain their existing contracts. A regression models the observed Albany case.
- The old homepage treated the three configured pilot links as evidence of published briefings. It now queries the published-editions directory, joins explicit locality mappings or exact community slugs, and shows publication badges/links only for published towns. Nonpilot briefing routes resolve through the same directory. Town names are not used as join keys.
- Both town and published-edition lists order by distance when a browser location grant exists or the visitor presses the shared location button. Coordinates remain in memory for the tab, are not persisted or submitted by this feature, and missing-coordinate towns appear last. Without a grant, the page keeps a deterministic manual-search fallback without automatically requesting permission. Published links are limited to six nearest/matching towns, with the available count and a search explanation. An editions outage keeps town navigation available and displays a distinct failure state.

Decision: investigation and bounded local regression fixes verified. RR-07's complete locality/source-quality acceptance remains conditional. Nashville still needs verified appropriate sources and an operator-approved discovery action. Existing Tifton briefings and stored inclusion decisions are unchanged; a reviewed, controlled reclassification/regeneration is required to correct historical content after any eventual deployment.

## Verification

All Nx commands used `NX_NO_CLOUD=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false`. No unexpected skips or retries count as passes.

| Check                                                                                                                       | Result                                                                           | Artifact                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `node --test scripts/tests/rr12-deployment-evidence.test.mjs`                                                               | 16 passed                                                                        | [Provenance tests](provenance-tests.log)                                                  |
| `pnpm nx run common-ui:test --runInBand --testFile=libs/common-ui/src/lib/common-ui/ssr-config.spec.ts`                     | 31 passed                                                                        | [Cache tests](cache-tests.log)                                                            |
| `pnpm nx run-many --target=build --projects=forgeofwill,client-interface,local-hub --configuration=production --parallel=2` | Three builds passed                                                              | [Builds](public-app-builds.log)                                                           |
| `node docs/audits/evidence/2026-12-11-public-app-acceptance/verify-built-cache.mjs`                                         | 14 real built-server HTTP checks passed, rerun after the Daylight frontend build | [HTTP results](built-http-cache.json), [harness](verify-built-cache.mjs)                  |
| `pnpm nx run civic-core:test --runInBand --testFile=libs/civic/core/test/geography.test.ts`                                 | 10 passed                                                                        | [Geography tests](daylight-geography-unit.log)                                            |
| `pnpm nx run civic-core:typecheck`                                                                                          | Passed                                                                           | [Typecheck](daylight-core-typecheck.log)                                                  |
| `pnpm nx run local-hub:test --runInBand --testFile=apps/local-hub/src/app/services/community.service.spec.ts`               | 53 passed                                                                        | [Directory tests](daylight-directory-unit.log)                                            |
| `pnpm nx run local-hub:test --runInBand --testFile=apps/local-hub/src/app/pages/landing/landing.component.spec.ts`          | 20 passed                                                                        | [Homepage tests](daylight-landing-unit.log)                                               |
| `pnpm nx run local-hub:build --configuration=production` and `pnpm nx run civic-briefing:build`                             | Passed                                                                           | [Frontend build](daylight-frontend-build.log), [service build](daylight-civic-build.log)  |
| `pnpm nx run local-hub-e2e:daylight-acceptance`                                                                             | 8 passed; desktop/mobile, light/dark, no retries                                 | [Browser results](daylight-browser.log), [diagnostics](daylight-browser-diagnostics.json) |

The homepage browser suite runs the real production app with browser-intercepted deterministic API fixtures, an unavailable loopback gateway for SSR, and synthetic geolocation. It proves client behavior and nonpilot navigation, not a new real-service briefing generation. The geographic regression uses the actual observed source-policy conditions but does not mutate or replay production data. Browser diagnostics show no non-resource runtime errors; 401 signed-out and deliberately simulated 503 responses are retained. Build logs retain existing budget/CommonJS warnings. Full a11y, authenticated product regression, source-quality review and other browsers were not rerun.

## Receipts and screenshots

- [Public headers/probes](public-probes.json), [OT file verification](ot-public-bundle.json), [Towne Square file verification](ts-public-bundle.json), [running image identities](deployed-image-identities.log)
- [Public Daylight summary](daylight-public-summary.json), [read-only database readback](daylight-readback.log), [relevance readback](daylight-relevance-readback.log), [scheduler metadata](daylight-schedule-metadata.log)
- [Read-only SQL](daylight-readonly.sql), [relevance SQL](daylight-relevance-readonly.sql); both explicitly use a read-only transaction and rollback
- [Deployed Nashville](deployed-nashville.png), [deployed Tifton](deployed-tifton.png), [deployed Nashville diagnostics](deployed-nashville.json), [deployed Tifton diagnostics](deployed-tifton.json)
- [Local desktop](daylight-homepage-desktop.png), [local mobile](daylight-homepage-mobile.png), [desktop dark](daylight-homepage-desktop-dark.png), [mobile dark](daylight-homepage-mobile-dark.png)

## Remaining operator gates

X01: real provider/OAuth/email/invitation delivery evidence. X02: the newly observed image/browser identity is only part of the gate; secure deployed configuration, production AV definitions, reliability/load and replica evidence remain unqualified. X03: executed backup restore, retention/purge and remote-copy custody proof. X04: demonstrated support intake/delivery and the operator's explicit release decision. Existing R6/account-rights receipts remain immutable historical snapshots. No new full production sign-off is asserted.
