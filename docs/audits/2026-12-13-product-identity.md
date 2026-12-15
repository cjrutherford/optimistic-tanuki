# P00 product identity · 13 December 2026

**Local acceptance passed. Live reconciliation requires operator review.** No deployment, registry write or public destination change was made on Tanuki Central.

| Product             | Stable IDs                         | Decision                                                                                                                       |
| ------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Open for Business   | `business-site`                    | Review Business Shell, Business Site and the former Signal Foundry label only on this ID. Keep Business Site Builder separate. |
| Signal Foundry      | `marketing-generator`              | Internal local entry on port 8092. No known production destination.                                                            |
| Signal House        | `video-platform`, `video-client`   | Preserve both registrations. Review Video Platform and Video Client.                                                           |
| Opportunity Compass | `opportunity-compass`, `leads-app` | Preserve both registrations. Leave the separate `lead-tracker` service alone.                                                  |

Local defaults, generator input, wizard labels, installable app metadata and portfolio source links now reflect these identities where applicable. The portfolio groups standard aliases only when URL and visibility agree. Its local catalog contains 14 visitor-facing projects and six internal tools. These are project listings, not a count of deployments.

## Tanuki Central inspection

Read-only checks on the operator-confirmed host found Gateway `sha-9428b3f` and App Configurator `sha-0e0e65f`. GET `/api/registry/apps` on optimistic-tanuki.com, forgeofwill.com and towne-square.com returned `yaml-fallback` with draft status. The mounted `/usr/src/app/config/app-registry.json` had 20 IDs. Business Shell appeared once and Video Platform twice. Both Opportunity Compass IDs had the right name. Each alias pair shared its respective destination. Signal Foundry was absent. The matching Optimistic Tanuki navigation link already targeted `opportunity-compass`.

A read-only database transaction found zero entries and zero releases. There is no saved release to rename there. Locally, the original first seed failed with “Empty criteria(s) are not allowed for the delete method.” The deployed TypeORM installation also rejects empty criteria. This is a plausible cause of fallback. A successful production seed and readback remain unverified.

## What changed and how to release

1. Before upgrading, preserve the mounted file and database, then recheck counts and review the deployment-specific file with the operator. If still empty, approve only the three label edits above. Retain IDs, URLs, scopes, visibility and navigation. Never substitute the local fixture. Add Signal Foundry only after its destination and audience are approved.
2. Coordinate App Configurator, Gateway and Owner Console upgrades. Avoid editing with older consoles during rollout. The first successful seed inserts release 1 from the mounted source. Existing releases skip seeding. Entries without releases stop seeding for investigation. Draft replacement uses the supported transactional delete operation.
3. For populated installations, open Registry Management with `registry.manage`. Review each suggestion, including whether a legacy name is intentional. Skip tenant branding. Link suggestions depend on the target ID and an exact legacy label. Save the apps and links drafts separately as applicable. Use one editor at a time because saves still replace collections. Check drift and drafts before publishing with notes.
4. Confirm the protected working endpoint shows the edits. Public reads should still show the last published snapshot. Publish, then verify database origin, intended labels, unchanged IDs and destinations, audit events and all three sites. Review the fallback file too, since it can serve during outages. Restore a prior release via rollback and verify the new audit event if needed. For a first seed with no older release, use the saved deployment and database recovery plan.

## Evidence

- Nx focused tests passed for the registry library (10), App Configurator (18), Gateway (28), Owner Console (21) and portfolio (11). They cover exact-label matching, custom names, draft isolation, cached public reads, permissions metadata, failed loads and unsaved edits.
- Nx builds passed for App Configurator, Gateway, Owner Console and the portfolio. Six Chromium checks passed against the locally served portfolio build, including repository links, keyboard interaction and mobile layout. No live owner browser write was attempted.
- Go registry tests, default and sample YAML validation, generation and wizard catalog tests passed. The generated local product names and ports agree with both fallbacks and E2E. E2E uses the numeric loopback address for Open for Business.
- PostgreSQL 17 trial ran migrations on a fresh database, rejected a partial seed, seeded legacy rows, recreated the service, reviewed three app names and one link, saved drafts, published version 2 and read back the result. Version 3 restored version 1. All five audit events were present. Synthetic tenant branding, paths, alias IDs and custom URLs survived. This exercised real persistence with service instances in one process.

### Repeat the isolated persistence trial

Run from the repository root with Docker and dependencies available. The script requires the dedicated loopback container below and creates a randomly named database inside it.

```bash
set -e
docker run -d --rm --name p00-db -e POSTGRES_HOST_AUTH_METHOD=trust \
  -e POSTGRES_DB=p00_registry -p 127.0.0.1::5432 postgres:17-alpine
trap 'docker stop p00-db' EXIT
export POSTGRES_HOST=127.0.0.1 POSTGRES_DB=p00_registry POSTGRES_USER=postgres
export POSTGRES_PORT=$(docker port p00-db 5432 | cut -d: -f2)
timeout 30 bash -c 'until docker exec p00-db pg_isready -h 127.0.0.1 -U postgres -d p00_registry; do sleep 1; done'
TS_NODE_PROJECT=apps/app-configurator/tsconfig.json \
TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node","experimentalDecorators":true,"emitDecoratorMetadata":true}' \
node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/registry/identity-trial.ts
```
