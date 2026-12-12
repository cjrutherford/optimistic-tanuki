# R06B — Open for Business integrity

**Verified locally on December 12.** The isolated R06A stack was extended with the asset delivery dependencies, ClamAV and test-only internal media settings. No public deployment or data was changed.

- Two concurrent Store requests for one owner's available override produced two appointments before the fix. The [PostgreSQL regression](../../../../apps/store/src/appointments/booking-collision.postgres.spec.ts) now admits one, checks the persisted count, rejects a repeat and a request extending beyond the opening, and permits adjacent bookings and a second owner. The check and pending insert share a transaction and a per-owner advisory lock. This covers creation. Administrative rescheduling, historical duplicates and changes to published availability during checkout need separate checks.
- Public lead attribution and client task identities come from the session. Owner schedule writes and routine assignments use the authenticated owner. Routine completion filters by client as well as owner. Named site editor reads use the active configuration's workspace slug. The previous editor discovery 503 and product 400 did not recur in the focused traces.
- Five Chrome scenarios passed in 19.7 seconds. Two owners saw separate settings and a cross-tenant write failed without changing the target. Incomplete onboarding returned to setup. A logged-out session could no longer access owner bookings. After a new owner published and approved a client, replaying the booking returned HTTP 400 and the client saw exactly one approved session.
- An authenticated editor test exercised a navigation link and browser Back. Focus entered the shared dialog. Escape, Close, backdrop and Keep editing retained the draft. Discard exited and reopening showed the saved value. A real PNG upload returned 201 and decoded on the published page. Studio preview and published content matched for hero, custom, image and gallery blocks.

## Reproduce

Use an isolated migrated E2E database only. Set BUSINESS_TEST_PG_PORT and BUSINESS_TEST_PG_PASSWORD for the disposable loopback ot_store database. The test creates and removes random owners' fixture rows. The browser target requires seeded comparison tenants and the SSR and gateway ports described in [R06A](../2026-12-12-open-for-business-lifecycle/README.md).

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx run store:test --runInBand --skip-nx-cache --testFile='(appointments.service|booking-collision.postgres).spec.ts'
SKIP_SETUP=true pnpm nx run business-site-e2e:e2e --grep='keeps owner views|protects unsaved|applies on-change|routes owners|registers a new owner' --reporter=list
```

The Store, gateway and business site development builds and lint for five projects passed with warnings. Focused tests passed across Store, gateway, setup, editor, products and data access. The standard Compose overlay passed configuration validation. Its automatic teardown was not run against the shared host. Browser verification used a separate Compose project with mounted local builds.
