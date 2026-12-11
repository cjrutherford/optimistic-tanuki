# Source discovery assessment

Date: 2026-12-11. Scope: civic-core discovery/directories/outbound policy, document trial reads, registry/persistence, source operations and one-shot operator validation. Production source repair is documented separately. No discovery/application behavior change was deployed.

## Evidence-backed outcome

The happy path and many refusal/persistence boundaries work. Existing checks passed:

- **25 adapter/discovery tests**: official-site discovery, same-name/state disambiguation, robots denial, restricted publishers, recent-item parsing, duplicate addresses and board-specific discovery.
- **51 core tests across five suites**: directory identity, outbound request safety, publisher rules, locality graphs and registry rendering.
- **76 tests across ten real-Postgres service suites**: locality sync, registry loading, adopted-source persistence, overrides/operator history, source requests, editions/corpus queries and alert bookkeeping. Five stage-equivalence cases were skipped because `CIVIC_CORPUS_DIR` was not configured; they do not count as passed.
- The database checks used only a newly created local `postgres:17` container, `ot-discovery-audit-db-20261211`, on loopback port 32769. No production migrations or test schemas were run. Zero test schemas remained, and the owned container was removed after verification.

The DB and benchmark Jest configs initially failed under Node 24 because an extensionless TypeScript config import could not resolve. The two **non-deployed test configuration imports** were corrected to `./jest.config.ts`. The DB suite then passed; benchmark `--listTests` confirmed config loading without executing a broad live crawl. The requested Nx test-path option did not narrow this DB invocation; the complete configured DB suite ran, with the counts above.

[Discovery log](discovery-sourcing-tests.log), [core boundaries](discovery-boundary-tests.log), [real DB log](discovery-persistence-tests.log), [benchmark config/list-only check](benchmark-config.log).

## Unresolved findings and required acceptance

### 1. Trial document parsing bypasses the normal scanning store — high priority

In `libs/civic/core/src/sourcing.ts`, `judge()` creates `memoryBlobStore()` and passes it to adapter fetch/parse. That store's `put()` only hashes and retains bytes. It does not use the scanning `BLOB_STORE` wired by `apps/civic-briefing/src/app/platform.module.ts`. The document adapter respects the supplied store, so the discovery trial parses downloaded files before the normal ingestion scanning path. The production Nashville ingestion command used the normal scanning store; it does not validate the separate discovery-trial path.

Acceptance: inject an ephemeral scanning trial store; infected files and scanner unavailability must refuse adoption before PDF/DOCX parsing. Test both the adapter and production composition with the scanner boundary, preserving temporary-data cleanup. Do not claim the whole service is unscanned: this finding is specifically the discovery trial path.

### 2. Trial resource and cancellation limits are applied too late — high priority

`judge()` limits parsed results to six **after** awaiting adapter fetch. The document adapter may already have downloaded up to its default fifty documents into the memory store. Each document permits up to 400 MiB; there is no demonstrated aggregate trial-byte cap. The document fetch path uses its own per-index/per-document timeouts rather than the supplied trial `ctx.signal`, so the nominal ninety-second trial signal does not bound those downloads.

Acceptance: enforce document/count/aggregate-byte limits before download, propagate cancellation through index traversal/download/OCR, and prove a slow or oversized source cannot exceed the trial's budget. Use small synthetic payloads, not a production exhaustion experiment.

### 3. Crawl accounting and pacing are incomplete

The page budget increments only after a successful page read. Failed requests and address fallbacks still consume network/time without consuming that counter. Robots path denial is covered, but `parseRobots` and the crawl do not represent/enforce crawl-delay. Nashville currently advertises a ten-second delay. No additional broad live discovery benchmark was run after identifying this gap.

Acceptance: count attempted requests and fallback work, enforce a total elapsed/request/byte budget, and apply per-origin pacing across crawler and trial adapters. Test failures, redirects, repeated hosts and cancellation. Keep outbound-policy and publisher restrictions intact.

### 4. Curated-source continuity and county ancestry are not qualified

The pilot YAML sources were not imported by the database-registry transition. Community sync gives Nashville a state parent and does not recover its Berrien County relationship. Existing DB tests prove preservation of rows already present; they do not prove preservation/import of the former curated registry. The municipal source repair fixes one concrete instance, not every former pilot source.

Acceptance: idempotently reconcile a known curated baseline, record provenance and operator decisions, preserve disabled/blocked entries, validate ownership and geography, and retain authoritative county relationships across repeated syncs. Fresh and upgrade paths must produce equivalent supported coverage. Do not patch parents in production if the next sync will overwrite them.

### 5. Directory failures and empty results can cause long gaps

Directory successes, including empty Wikidata answers, are cached for thirty days. The deployed sourcing interval is also thirty days. `lastSearched()` records a date, not a successful usable search outcome; a run that adopts nothing can postpone another attempt for that whole interval. Existing no-sources behavior honestly reports the state, but does not make discovery effective.

Acceptance: distinguish complete no-result, upstream directory/search failure, budget exhaustion and genuinely unsupported coverage; record outcome/reason and use bounded outcome-specific retry. Preserve verified operator-supplied sites as durable seeds. Reproduce Nashville with exact Georgia identity rather than relaxing namesake checks.

### 6. The “blind” live benchmark does not establish discovery recall

The benchmark sets `existing: []` but passes the original locality objects, whose `sources` are still used by `seedsFor()` to seed official hosts. It therefore has curated host knowledge unavailable to a genuinely empty deployed registry. Its assertions check town identity, working directory and output hygiene, not expected-source recovery or zero false-positive adoption. It can pass with no usable adopted sources.

Acceptance: separate true cold-start and seeded-recovery corpora, remove hidden source/website knowledge from the cold-start case, set expected recall/false-adoption thresholds, and fail if the Nashville municipal source is missed. Keep official documents, news, schools, namesakes, changed URLs, blocked sites and no-source towns distinct. A benchmark invocation passing is not itself proof of coverage.

### 7. Runtime and one-shot operational signals need repair

The main registry has no demonstrated immediate refresh operation for a manual source-data repair; its hourly cache can keep showing no sources after a valid row is added. The one-shot Nashville run proved ingestion but hit a live global publication lock. The command nevertheless exited 0. Scripts can therefore report success for failed work. The global publication lock intentionally protects shared story/Markdown writes; removing it is not a valid concurrency fix.

Acceptance: provide an authenticated, scoped refresh/validation operation; prove the live registry reads the repaired row. Make command failures return nonzero, distinguish busy/deferred from failed publication, and coordinate operator work with the active publisher through supported leases/queues. Test concurrent different-town work without duplicate publication or false successful receipts.

## Decision and next slices

**Not yet production-qualified for unattended cold-start discovery.** Passing current tests supports the covered boundaries, but the findings above prevent a general “solid” claim. The next bounded repair should close trial scan/resource/cancellation safety; then repair source continuity and runtime refresh; then make cold-start/seeded recall benchmarks enforceable and qualify retry/pacing behavior. Publication/alert lifecycle findings remain separately recorded. Any application-code rollout requires its own reviewed deployment; the current authorized production action was source data repair only.
