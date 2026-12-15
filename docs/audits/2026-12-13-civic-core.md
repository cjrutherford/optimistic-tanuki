# T01 · Civic Core in Nashville, Georgia

**Local trial passed on December 13, 2026. Customer release remains on hold.** All writes went to a disposable local database. No notice was sent to residents. This exercise made no changes to Towne Square, Daylight or municipal systems.

## What worked

| Check                  | Observed result                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locality and source    | The [city's December 14 agenda](https://www.nashvillega.com/AgendaCenter/ViewFile/Agenda/_12142026-47) was a JPEG. We checked the city, council, 6 p.m. local meeting time, venue and four numbered business items. The importer retrieved the official file and checked it against the [reviewed summary and SHA-256](../../apps/whitebox-civic-core-e2e/trial/nashville.json). |
| Recovery and freshness | A simulated 503 left search results unchanged. Restoring the live city URL imported all four items. Substituting different image bytes yielded 409. Replaying the official file returned the same record ID and one search result. This checks that specific file at import time.                                                                                                |
| Publication boundary   | Another town's simulated publisher received 403 on agenda import and emergency publication. A conflicting tenant ID in the Nashville staff request body could not redirect the import. A separate service test denied a different tenant before fetching a configured source.                                                                                                    |
| Resident workflow      | At 390 × 844 in Chrome, a wastewater search found the sampler item. The source link matched the city URL. The map linked to that meeting's numbered business, with no page overflow. The external directions query included 405 W Washington Ave, Nashville, GA 31639.                                                                                                           |
| Notice lifecycle       | An eight-second local exercise notice arrived over server-sent events. Chrome displayed the headline and instructions and removed the notice while offline. The service excluded it after expiry. Expired notices are filtered before the query limit.                                                                                                                           |

The approximate street map uses [Census TIGERweb roads, layers 6 and 8](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer) and the [Census address range match](https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=405%20W%20Washington%20Ave%2C%20Nashville%2C%20GA%2031639&benchmark=Public_AR_Current&format=json). The locally served map is specific to this venue. The pin is approximate. No external directions service was opened.

## Replay

Use a fresh, isolated PostgreSQL database named `t01_trial` on loopback. Set the port and local login in the shell. The trial needs system Chrome, TCP port 14326 available and read access to the city agenda. It intentionally fails on a changed document.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false
export POSTGRES_HOST=127.0.0.1 POSTGRES_DB=t01_trial
: "${POSTGRES_PORT:?Set the dedicated local PostgreSQL port}"
pnpm nx run civic:typeorm:migration:run
pnpm nx run whitebox-civic-core-e2e:nashville-trial
pnpm nx run whitebox-civic-core-e2e:e2e --workers=1
```

Four migrations ran against fresh PostgreSQL 16. Civic, Gateway and portal builds passed. Focused tests passed for Civic service (21), Gateway controller and guards (9), portal (9) and the separate browser suite (6). The [trial](../../apps/whitebox-civic-core-e2e/trial/run.ts) ran the Gateway controller over HTTP, real tenant and locality guards, Nest TCP transport, Civic service and PostgreSQL. It used ephemeral test identities and simulated the platform permission. The database account was privileged, so this does not establish database role isolation.

## Before any public rollout

- Obtain municipality approval, a support owner, an approved host, real staff accounts and a tested permission assignment. Repeat the allow and deny cases through deployed authentication, the proxy and a restricted database role. See [configuration](../civic-core-agenda-source-ingestion.md).
- Assign an agenda reviewer, test the next meeting and an amendment, and monitor missing or stale publications. Preserve attribution for archived meetings when rotating configuration. Automatic discovery of future Nashville images remains open.
- Confirm the venue and accessibility with the municipality. Exercise notice approval, corrections, outage handling and recovery with authorized staff. This trial covers an in-portal banner only.
