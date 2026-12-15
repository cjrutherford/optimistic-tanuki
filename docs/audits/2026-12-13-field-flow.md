# T02 · Field Flow

**Apex Mobile Detailing qualifies for a local, unpaid trial only.** The trial used the existing [sample business profile](../../libs/whitebox-brand-config/src/lib/brand-config.models.ts) and synthetic customer and staff identities. No payment, SMS, crew dispatch or production change occurred.

## Findings and evidence

| Area        | Result                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estimate    | **COMPLETE for the trial.** The server now reads the selected business's package, tax rate and fixed deposit. Apex returned $120, $220 and $360 base prices and a $50 deposit estimate. Vehicle estimates exclude building square footage. These are sample settings.                                                                                                                                                              |
| Scheduling  | **COMPLETE for one trial crew.** In PostgreSQL two simultaneous bookings for the same morning across different packages produced one 201 and one 409. The server serializes competing reservations, rejects unlisted windows and uses package duration when displaying and reserving time. The trial assumes future Eastern dates, a 5 p.m. finish and at least two hours per visit.                                               |
| Isolation   | **COMPLETE in the trial.** The Gateway supplies the authenticated user ID. Another customer could neither read the tracking code's job nor reclaim a booked estimate. Cross-tenant estimate and status checks passed in service tests. The customer interface no longer exposes technician controls.                                                                                                                               |
| Fulfillment | **COMPLETE through the staff API.** A customer received 403. Staff advanced scheduled → en route → in progress → completed. Repeated requests left exactly four history entries including creation. An illegal jump returned 400 and a stale change returned 409. The customer could read each state.                                                                                                                              |
| Offline     | **COMPLETE for interrupted booking submission.** Chrome lost the booking request, showed the pending state, recovered the saved request after reload, and displayed a link to the single persisted appointment. Changed replay details were rejected. Storage is separated by customer and tenant. A replay naming a different customer from the authenticated session returned 403. This does not establish full offline startup. |
| Payments    | **DEFER.** The old direct PaymentIntent path did not establish a paid booking. Both the Gateway and Payments message handler block it. The portal no longer claims payment, refunds or SMS dispatch. C01 integration, duplicate provider events and refunds remain unverified.                                                                                                                                                     |

## How to reproduce

Use a disposable loopback PostgreSQL database named `t02_trial` with its own port and login, system Chrome, and TCP port 14327 available. The [trial runner](../../apps/whitebox-field-flow/trial/run.ts) only accepts the dedicated local database. It uses the Gateway controller, tenant resolver, Nest TCP transport, Lead Tracker, PostgreSQL and a built portal. It substitutes authentication and uses a payment client that fails on any call.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false
export POSTGRES_HOST=127.0.0.1 POSTGRES_DB=t02_trial
: "${POSTGRES_PORT:?Set the disposable database port}"
pnpm nx run lead-tracker:typeorm:migration:run
pnpm nx run whitebox-field-flow:local-trial
```

All 26 existing migrations applied to fresh PostgreSQL 16. Production builds passed for the portal, Gateway, Lead Tracker and Payments. The portal build emitted shared component style budget warnings. Tests passed for the portal (128), Flow Gateway controller (15), Flow message controller and service (10), and Payments controller (11). The broader Lead Tracker run had 243 passes and one skip, including the Flow cases. Chrome exercised the 390 × 844 viewport. A full accessibility review, deployed session checks and a restricted database role remain open.

## Qualification before any customer deployment

1. Connect the [C01 checkout and ledger](2026-12-13-hai-store.md) to a dedicated Field Flow reservation. Bind the booking, tenant, owner and server-calculated amount to one receipt. Define hold expiry and release unpaid slots. Reconcile duplicate, late and out-of-order provider results and prove refunds and retry recovery with Stripe test credentials. C01 currently polls. No Field Flow payment was simulated as settled.
2. Confirm customer identity through real Gateway cookies, register a business host and test staff assignment with real accounts. The trial sets `FLOW_TRIAL_STAFF` on Lead Tracker to a JSON map of tenant IDs to staff user IDs for `POST /api/v1/flow/jobs/:id/advance`. The body contains `expectedStatus` and `status`. Without an assignment, the service denies staff actions. The operation currently supports the unpaid exercise only. A production workflow needs payment enforcement and an operator interface.
3. Review legacy ownership before rollout. Existing bookings without a customer-bound key are inaccessible through the new status lookup. The original unscoped browser store is neither replayed nor erased. Define retention and verified recovery for those records, customer photos and access instructions. Validate account switching, session expiry, storage exhaustion and shared devices.
4. Agree on crew capacity, operating days, travel buffers, rates, cancellation rules and support ownership. Verify each additional business independently.
