# @optimistic-tanuki/billing-sdk

Small provider-neutral helpers for clients that call Optimistic Tanuki billing services.

This package is intended for browser or server runtimes. Transport adapters should stay outside this package.

## Workspace usage

The example uses workspace packages. Public installation is pending package publication. Run it in a TypeScript project in this workspace.

```ts
import { buildBatchRecordUsagePayload } from '@optimistic-tanuki/billing-sdk';

const payload = buildBatchRecordUsagePayload([
  {
    tenantId: 'demo-tenant',
    appScope: 'demo-app',
    eventKey: 'demo-request-001',
    meterId: 'api-requests',
    quantity: 1,
    occurredAt: new Date(),
  },
]);

console.log(payload.events.length);
```

## Generated client (Track A pilot, O15)

`src/generated/billing.ts` is orval output from the gateway OpenAPI document
(`dist/openapi.json`, `billing` tag only) — do not edit by hand. Regenerate:

```bash
pnpm run get-openapi
pnpm exec nx run billing-sdk:generate
```

The package re-exports the generated `OptomisitcTanukiAPIService` (Angular
`HttpClient` client for `POST /api/billing/usage/record`,
`POST /api/billing/usage/batch`, `POST /api/billing/invoices/preview`) so it
is the single `/api/billing/*` caller. The `build*Payload` builders above are
kept as thin domain helpers; `billing-sdk-generated-parity.spec.ts` pins
builder output against the generated parameter types (including the
`Date`→ISO-string wire boundary). Angular is a peer dependency.

## Runtime

This package is intended for browser or Node.js consumers. It keeps transport details outside the package and depends on `@optimistic-tanuki/billing-contracts` for shared payload types.

## Source And Releases

Source development happens in the internal Optimistic Tanuki monorepo. Verify both packages and their supported versions in the public registry before documenting external installation.

## Repo Role

- shared client-side billing helpers
- intended for browser or server consumers, without embedding transport specifics

## Nx Commands

```bash
pnpm exec nx build billing-sdk
pnpm exec nx test billing-sdk
```
