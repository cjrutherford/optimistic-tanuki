# Open for Business — R06A

**Core lifecycle verified locally. Public launch remains on hold.** The product is `business-site`. The separately packaged business configurator and optional modules still require qualification.

## What the test proves

The [Chrome journey](../../../../apps/business-site-e2e/src/business-site/business-site.spec.ts) registers a unique owner, saves a draft, signs out and signs back in. It reads the saved name through the editor and verifies that an anonymous session cannot retrieve the draft by slug. The owner edits and publishes the site. The anonymous browser verifies the new public name on the same hosted route, registers a new client there and opens the portal.

The owner uses authenticated API calls for availability, client approval and booking approval. The client uses the browser to select a published time and request a booking. The test checks that the owner receives the matching title, then checks the exact approved appointment ID, title, status and tenant query on the client dashboard request and one upcoming session in the UI. No responses are intercepted. This exercises the default booking feature without requiring an optional service catalog. The owner's approval controls still need separate UI coverage.

## Repairs and limits

- Fresh sites had empty scheduling owner IDs. Provisioning and editor saves now derive them from the authenticated owner. Named calendar lookups with missing ownership return 404 instead of using shared availability. Legacy unlinked sites need an authenticated owner save with site settings before booking. No production records were changed.
- The offers endpoint sent a bare identifier to a Store command expecting an owner object. Named businesses now use their own availability for fallback offers. The test requires a successful offers response.
- The client dashboard requested bookings without a slug because the route parameter lived on its parent. The shared resolver now follows the nearest route declaring the slug. Dashboard data requests track both client and business changes.
- The isolated editor also returned HTTP 503 for workspace discovery and HTTP 400 for the owner product lookup. The test composition omits App Configurator. Reproduce with the intended deployment composition before assigning a root cause. No catalog or live blog acceptance is claimed.

## Local evidence

The shared PostgreSQL and Redis ports were already in use. The run used a disposable Compose project based on the E2E stack with fresh migrations, permission and business seeds, the business gateway composition, local development builds, system Chrome, and the SSR server on loopback port 8094. Shared services were left running. The seed supplied comparison tenants and the reusable owner session. The journey created its own business and client.

On an equivalent isolated, seeded stack with the gateway on port 3000 and SSR on 8094, run from the repository root.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
SKIP_SETUP=true pnpm nx run business-site-e2e:e2e --grep="registers a new owner|keeps owner views and mutations isolated|covers the public landing page and booking flow" --reporter=list
```

All three Chrome scenarios passed in 11 seconds with zero skips, including the two-owner configuration isolation check and the seeded anonymous booking request. Development builds passed for the nine business stack projects. The two gateway suites passed 71 tests and three portal suites passed 12. Lint passed for gateway, business-data-access and business-portal-ui with warnings. The full browser suite, live email, payments, backup recovery and production deployment were outside this run.

## Next acceptance checks

R06B covers tenant boundaries, session changes, uploads, unsaved edits, preview parity and conflicting bookings. In particular, the appointment service returns early on an available override before its normal conflict check. Verify simultaneous bookings for the same override against PostgreSQL. R06C covers enabled modules, accessibility, delivery and recovery.
