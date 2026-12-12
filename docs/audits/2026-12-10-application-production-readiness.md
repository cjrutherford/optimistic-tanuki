# Application inventory and production readiness — 2026-12-10

## Operator correction and repair follow-up

The operator confirms **Forge of Will, Optimistic Tanuki and Towne Square** are publicly deployed. This is operator evidence, not a deployed-host probe. **Open for Business** is the selected name for `business-site`; **Signal Foundry** belongs to `marketing-generator`. Default registry metadata/page title were corrected; persisted live registry entries were not mutated.

The source-level Setup Console exposure and Store demo-cart/missing-route findings below describe the initial inventory. Subsequent local repairs add a default-disabled, credential-protected loopback console and a real cart with explicit unavailable checkout. Subsequent local core installation/operator acceptance and P02 Store browser checks are recorded in the completion plan. The Store checks use a catalog fixture; real commerce, optional installer products/providers and production deployment remain open. The [acceptance completion plan](../plans/2026-12-10-platform-acceptance-completion.md) is the current execution map and records verification; historical audit findings do not imply the repaired source is unchanged.

## Decision

Treat FinCommander and Video Client as production candidates requiring release qualification. Neither receives production sign-off from this review. This is a source/configuration and historical-evidence assessment at commit `c221c72c8`, not a fresh runtime certification. No application code was changed and no build, browser, integration, load, restore, or security test was run.

The strongest existing release evidence belongs to Optimistic Tanuki (`client-interface`) and Towne Square (`local-hub`). The [master audit](../release-readiness/MASTER-AUDIT.md) explicitly limits its active scope to those products and describes local verification. That does not certify other products or prove a production deployment.

## Follow-up inventory

The [remaining-application assessment](2026-12-10-remaining-application-inventory.md) refines the release boundaries for every frontend and accounts for all backend/worker projects. Recommended grouping: ten application product families, four customer solution templates, three public websites, four companion/runtime clients and three platform interfaces. These are release-planning categories, not independent production certifications. See the [machine-readable inventory](2026-12-10-application-inventory.json).

The follow-up also corrects the historical Forge reference below: its December 9 verification scorecard supersedes the December 7 findings.

## What exists

The Nx application query returned **62 application-type projects**. The `apps/*/project.json` inventory contains **95 projects: 24 Angular application entry points, 36 backend/worker projects, one UI playground, and 34 E2E projects**. Nx also includes `screenshots`, a tooling project outside that inventory. These are project counts, not 62 distinct customer products. Services and E2E projects must not be counted as additional products.

Every Angular entry point is accounted for below. “Unqualified” means this review did not establish production readiness; it does not mean the application is broken or empty. Product descriptions outside the two priority products are inferred from project names and need individual workflow audits.

| Application(s)                                                                                    | Product role                                | Readiness disposition                                                                                                                                            |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client-interface`, `local-hub`                                                                   | Optimistic Tanuki and Towne Square          | Existing local release evidence; revalidate deployed artifact, operations and launch conditions                                                                  |
| `fin-commander`                                                                                   | Personal/tenant finance and planning        | Substantial implementation; production qualification required; priority 1                                                                                        |
| `video-client`                                                                                    | Video viewing, channels and upload          | Substantial implementation; production qualification required; priority 2                                                                                        |
| `forgeofwill`                                                                                     | Project planning                            | [December 9 scorecard](2026-12-09-forgeofwill-verification-scorecard.md) records substantial controlled-local acceptance; deployed production not certified here |
| `business-site`, `business-configurator`                                                          | Business Site and companion builder         | Qualify together; audit authoring-to-public-rendering and tenant boundaries                                                                                      |
| `configurable-client`                                                                             | Configurable client experience              | Unqualified; audit configuration, permissions and public rendering                                                                                               |
| `leads-app`                                                                                       | Opportunity Compass / opportunity discovery | Unqualified; audit onboarding, live discovery, ownership, lifecycle and export                                                                                   |
| `store-client`                                                                                    | HAI Store / commerce companion              | Incomplete checkout route; qualify order/payment/refund/inventory lifecycle before selling                                                                       |
| `learning`                                                                                        | Learning experience                         | Unqualified; audit enrollment, execution, progress and access                                                                                                    |
| `digital-homestead`, `christopherrutherford-net`                                                  | Publication/personal sites                  | Unqualified; audit publishing, accessibility and deployment                                                                                                      |
| `hai`                                                                                             | Product/navigation surface                  | Unqualified; advertised availability must match individual product evidence                                                                                      |
| `marketing-generator`                                                                             | Marketing creation                          | Unqualified; audit generated output, persistence and claims                                                                                                      |
| `developer-portal`                                                                                | Developer experience                        | Unqualified; audit credentials, documentation accuracy and API access                                                                                            |
| `owner-console`, `setup-console`, `system-configurator`                                           | Administrative/operator applications        | Unqualified; privileged authorization and recovery are release gates                                                                                             |
| `whitebox-civic-core`, `whitebox-field-flow`, `whitebox-practice-vault`, `whitebox-project-nexus` | Domain-specific applications                | Unqualified; define audience, data boundaries and one complete primary workflow each                                                                             |
| `d6`                                                                                              | Daily Reflections / wellness tracking       | Daily reflection/wellness application; qualify private/public entry lifecycle and truthful claims                                                                |

`ui-playground` is development/design-system tooling, not a customer product.

Backend/worker inventory: `admin-api`, `ai-orchestrator`, `app-configurator`, `assets`, `authentication`, `billing`, `blogging`, `bug-report`, `chat-collector`, `civic`, `civic-briefing`, `civic-contributions`, `classifieds`, `compliance-audit`, `directory`, `directory-worker`, `finance`, `forum`, `gateway`, `lead-tracker`, `learning-runner`, `learning-service`, `payments`, `permissions`, `profile`, `project-planning`, `prompt-proxy`, `social`, `statocyst`, `store`, `system-configurator-api`, `telos-docs-service`, `video-transcoder-worker`, `videos`, `wellness`, `workspace`.

## FinCommander

### Existing implementation

- [Routes](../../apps/fin-commander/src/app/app.routes.ts) expose onboarding, personal finance, tenant accounts/membership, plans, cash flow, goals, scenarios and imports. Finance screens compose the shared finance UI.
- [Finance services](../../apps/finance/src/app/services/) include accounts, transactions, budgets, recurring items, inventory, tenant scope, planning, funding directives, projection and bank connections. [Plaid integration](../../apps/finance/src/app/services/plaid-bank-provider.service.ts) and vault services exist. Their presence does not prove a working production bank connection.
- [User journey tests](../../apps/fin-commander-e2e/src/user-journey.spec.ts), [membership tests](../../apps/fin-commander-e2e/src/entity-membership.spec.ts) and [cookie-session tests](../../apps/fin-commander-e2e/src/oauth-cookie-session.spec.ts) cover meaningful intended workflows.
- The [August scorecard](2026-08-11-fin-commander-scorecard.md) records historical persistence and tenant-isolation evidence and a 5/10 usefulness score. It is stale: current services include capabilities that the old report described as missing. Do not reuse that number as today's rating.

### Required qualification slices

| Order / owners                                  | Deliverable                                                                                                               | Acceptance evidence                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1 — FinCommander, finance-ui, finance, gateway | Define the first supported product: personal/tenant money planning; explicitly decide which bank/import capabilities ship | A fresh user creates the first account and transaction, creates a budget/plan, leaves and returns with correct data; no seeded-account dependency                                                                      |
| F2 — finance, shared models/data access         | Establish financial correctness                                                                                           | Fixtures verify cents/decimal boundaries, negative amounts, currency separation, duplicate imports/sync retries, balance reconciliation, edits/deletes and transaction rollback; displayed totals match stored records |
| F3 — finance, permissions, gateway              | Prove tenant and credential isolation                                                                                     | Owner/admin/member/revoked/unrelated matrix against real APIs; tampered object IDs denied; provider tokens absent from browser responses/logs; key rotation and bank disconnect exercised                              |
| F4 — finance/import libraries                   | Qualify each advertised import/bank path                                                                                  | Provider sandbox exchange, sync, retry, expired consent, reconnect and duplicate prevention; malformed files produce actionable errors without partial corruption                                                      |
| F5 — FinCommander, finance-ui                   | Prove the planning outcome                                                                                                | Real transactions drive a cash-flow projection and a goal/scenario; any funding directive has explicit review and an auditable effect; distinguish estimates from authoritative balances                               |
| F6 — service/deployment owners                  | Release and recover the product                                                                                           | Fresh DB migration, upgrade, backup restoration and rollback rehearsal; traceable image SHA; monitored sync failures, API errors and denied access; export/deletion checked                                            |

A decimal database column exists in [transactions](../../apps/finance/src/entities/transaction.entity.ts), while [summary calculations](../../apps/finance/src/app/services/finance-summary.service.ts) convert values to JavaScript numbers. This is a correctness review target, not evidence of a demonstrated rounding defect.

Launch recommendation: qualify a clearly bounded planning/ledger product first. Treat bank connectivity as optional only if the product and published claims explicitly exclude it until qualified. Do not describe it as a complete accounting system without specifying and validating the accounting obligations being promised.

## Video Client

### Existing implementation

- [Routes](../../apps/video-client/src/app/app.routes.ts) expose home, watch, channels, upload, history, profile and channel management.
- [Video service](../../apps/videos/src/app/services/video.service.ts) includes visibility-aware retrieval; private videos are intended to be restricted at the service boundary.
- [Processing service](../../apps/videos/src/app/services/video-processing.service.ts) tracks processing status, concurrency and restart recovery. The [Go worker](../../apps/video-transcoder-worker/internal/transcode/worker.go) produces MP4 and HLS using FFmpeg. This is more than a player shell.
- Source includes deletion/export owners and processing fences. End-to-end cleanup and privacy still require qualification.

### Confirmed verification gap

The [video E2E suite](../../apps/video-client-e2e/src/video-platform.spec.ts) skips subscription/comment paths after unsuccessful requests and skips downstream checks when IDs were not created. A green run can therefore omit promised capabilities. Required release journeys must fail on unavailable dependencies; intentional exclusions must be declared before execution. Current [browser configuration](../../apps/video-client-e2e/playwright.config.ts) also leaves mobile projects commented out.

### Required qualification slices

| Order / owners                     | Deliverable                              | Acceptance evidence                                                                                                                                                                                    |
| ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1 — video-client-e2e, videos-e2e  | Make the critical journey authoritative  | Fresh user creates channel, uploads a real small video, waits for ready, watches decoded frames with advancing playback, seeks, reloads and views from another session; zero unexpected skips          |
| V2 — videos, worker, assets        | Qualify media processing and recovery    | MP4/HLS/thumbnail requests succeed; malformed/oversized media rejected; worker interruption/restart recovers; failures visible and retryable; duplicate jobs do not publish conflicting output         |
| V3 — gateway, videos, assets       | Prove visibility and mutation boundaries | Anonymous/owner/other-user matrix for metadata, original files, manifests, every segment, thumbnails, edits and deletes; private media cannot leak through a direct asset URL                          |
| V4 — videos/worker deployment      | Establish safe processing scale          | Two service replicas cannot process one job unsafely; exercise claimed ownership/locking or constrain deployment to one replica; bound upload size, queue depth, disk, CPU, job duration and retention |
| V5 — video-client, shared video UI | Qualify supported viewing experience     | Keyboard operation, captions policy, 375px layout, supported browsers, slow network and processing/error states; subscriptions/history/comments verified if advertised                                 |
| V6 — product/operations owners     | Launch and operate user-uploaded media   | Storage/egress budget, moderation/reporting workflow, abuse handling, upload limits, deletion/export, backup restore, monitoring and rollback demonstrated                                             |

[V4 verified two Videos processes with a single worker locally](evidence/2026-12-12-signal-house-capacity/README.md). [V6 operations evidence](evidence/2026-12-12-signal-house-operations/README.md) covers reporting, holds, recovery and configuration rollback. Self-hosting assumes sufficient disk with 2 GB of uploads per creator profile. Public launch remains on hold for appeals and incident coverage, full account lifecycle verification and production recovery drills. Chris is the initial reviewer.

Launch recommendation: begin with on-demand upload/channel/watch. Broadcast/live/scheduling capabilities should receive separate acceptance if offered; related entities or methods alone do not establish a live streaming product.

## Shared definition of production-ready

Every product needs a release record with an accountable owner, supported audience, supported workflows, explicit exclusions, artifact SHA, test environment and dated evidence. Require:

1. **Usable outcome:** a fresh user completes the primary task, returns later and retains correct data; actionable empty/error/loading states and accessible mobile/keyboard flows.
2. **Security/privacy:** service-enforced authorization, cross-tenant denial, session expiry/revocation, safe uploads, secret handling, export/deletion and visibility consistent with the HAI philosophy.
3. **Data integrity:** validation, concurrency/idempotency, migration upgrade and rollback strategy, backup restoration with stated recovery objectives.
4. **Deployability:** reproducible production build, documented configuration, dependency readiness, TLS/origin/session behavior, traceable images and rollback procedure.
5. **Operability:** owned alerts, logs without secrets, health/queue/storage signals, expected-load tests, capacity/cost limits, incident and support procedures.
6. **Truthful release claims:** classify each advertised capability as VERIFY, COMPLETE, REWORD, RETRACT or DEFER. A COMPLETE item must fit a bounded implementation-and-validation slice.

Recommended sequence: F1–F3 and V1–V3 establish whether the primary products are safe and useful; then qualify optional integrations and production operations. Keep this application-wide inventory separate from the OT/Towne Square release queue unless that queue is explicitly expanded. Do not add deferred features simply to increase an apparent completeness score.

## Evidence and limitations

Commands: `NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx show projects --type app --json` succeeded; resolved FinCommander project query succeeded and lists build/container/lint/serve/test targets. Inventory also inspected application entry points, routes, service implementations, E2E sources/configuration, Compose references and dated audit documents. Tests existing in source were not executed. Prior reports are historical evidence, not fresh passes.

No numeric readiness score is assigned: there is insufficient current runtime evidence to justify one. No current production environment, SLO achievement, security certification or release acceptance is asserted. Remaining applications need the same focused workflow and operational review before individual readiness decisions.
