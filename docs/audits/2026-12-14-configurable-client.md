# S01 Configurable Client · 14 December 2026

**Local workspace lifecycle passed. Production qualification remains open.** Configurable Client is a shared runtime. Business Site Builder remains in R06. Each generated product still needs its own outcome checks.

## Local evidence

The [repeatable trial](../../tools/configurable-client/workspaces.ts) used two synthetic community workspaces with different owners, app instances and memberships. Workspace and App Configurator ran against separately migrated PostgreSQL 17 databases. Chrome exercised the built Angular application. Playwright provided a synthetic signed-in session and routed API requests to the service methods. The trial did not exercise deployed HTTP routing, real login cookies or Gateway transport.

| Check              | Observed result                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh publication  | Orchard Club and Night School each published version 1. An omitted manifest returned from PostgreSQL as null and originally prevented publication. The service now accepts the absent optional manifest while validating supplied manifests.                                                                                       |
| Isolation          | A different owner could not resolve the first workspace or its owner context. Cross-workspace configuration reads, edits, publication and rollback failed. Public results omitted owner IDs, workspace ID, draft revision and history.                                                                                             |
| Draft and recovery | Orchard Club changed Saturday to Sunday. The draft remained private and a stale publication returned 409. Version 2 published Sunday and version 3 restored Saturday.                                                                                                                                                              |
| Browser editing    | The owner changed the heading to Friday, chose to stay when leaving with unsaved changes, saved and refreshed. Chrome confirmed Saturday remained public until version 4. Restoring version 1 created version 5. Night School remained unchanged.                                                                                  |
| Navigation         | Direct reloads worked for both IDs. Same-tab navigation from the light garden page to the dark ceramics page removed the first page and its custom CSS. The second page fit a 390 × 844 viewport. A missing ID cleared the page and showed the unknown state. A unit test verified clearing protected state on session expiration. |
| Managed media      | An unverified asset URL in a draft produced no browser asset request in preview. The editor blocked saving it and publication returned 403. The prior release stayed available. Unit checks covered rollback, structured media, rich text, grid images, safe public URLs and conflicting legacy domains.                           |

## Release limits

- Managed media has no verified workspace ownership binding in the configuration contract. The client and publisher block recognized managed references for every workspace, including the same workspace. This protection covers landing configuration. It does not prove authorization for direct asset downloads. Before a release, check existing public snapshots for these references, replace them with approved public URLs or provide a scoped media contract and test it with two real owners. Affected legacy snapshots cannot be served or restored as-is.
- Test real Gateway sessions and service transport in staging. Verify the deployment host serves deep links, each customer domain resolves correctly and both logout and permission revocation remove private content. The standalone discovery suite depends on a separately seeded stack and was not run.
- No production changes, external accounts or customer content were involved.

## Verification

The client and App Configurator built successfully. All 376 focused tests passed across Configurable Client (236), App Configurator (67), Workspace (21) and Gateway (52). The E2E and trial TypeScript checks passed. The [workspace trial command](../../apps/configurable-client/MULTI_TENANT.md) completed and removed its disposable container.
