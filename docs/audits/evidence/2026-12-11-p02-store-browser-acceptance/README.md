# P02 — HAI Store cart and checkout boundary

Accepted locally on 2026-12-11 for the bounded cart/unavailable-checkout slice. HAI Store is not accepted for sales or payment collection.

The real production Angular browser/SSR build ran against an isolated, deterministic catalog API fixture. The fixture contains three products, including a long name and an unavailable product. No shared Docker service, production deployment, order, payment or operational account was changed. The fixture is not evidence that the real catalog or commerce backend works.

## Changes and observed failures

- Catalog → cart → checkout → Back to catalog retains the selected catalog ID. The original browser run lost it on desktop and mobile.
- Shared cart quantity and removal controls use common-ui buttons with product-specific accessible names, disabled lower/upper quantity controls and keyboard activation. The original controls had only symbol names.
- Shared cart rows fit 375px screens, including long product names and visible removal controls. Removed literal backslashes from cart and product prices.
- Removed the Store shell's unnecessary nested scrolling and wrapped navigation links. The first revised mobile run could render the return button while other content intercepted its click. The focused desktop/mobile recheck then passed, followed by the full acceptance run.

## Evidence

Claim: P02's browser-local cart and truthful unavailable-checkout behavior passes its scoped acceptance.

Proof: UI/E2E, `NX_NO_CLOUD=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx run store-client-e2e:cart-acceptance`.

Result: 12/12 passed, zero retries; the Store production build also passed through the target dependency. Desktop: 1280×720; mobile: 375×812, touch/mobile emulation, system Chrome. Six scenarios run on each viewport: empty/persisted cart and truthful checkout; selected-catalog return; keyboard quantity/removal and layout; blocked cart storage; corrupt storage/unavailable product; light-theme cart/checkout. Default dark and saved light themes were exercised. The fixture recorded no order/payment calls at the asserted checkout boundary. Page exceptions fail the tests.

- [Final browser/build log](browser-accepted.log)
- [Initial regression log](browser-before.log), [mobile scroll failure](browser-scroll-failure.log), [focused return recheck](return-recheck.log)
- [Mobile before](mobile-before.png), [mobile after](store-cart-mobile.png), [desktop after](store-cart-desktop.png)
- [Mobile light](store-cart-mobile-light.png), [desktop light](store-cart-desktop-light.png)
- [Mobile checkout light](store-checkout-mobile-light.png), [desktop checkout light](store-checkout-desktop-light.png)

Unit checks: `pnpm nx run store-client:test --runInBand` ran all 61 tests; 60 passed and one checkout assertion failed because it equated every shared button with a purchase control. The assertion now checks the checkout action specifically; `pnpm nx run store-client:test --runInBand --testFile=apps/store-client/src/app/pages/checkout/checkout.component.spec.ts` passed 1/1 after correction. The unchanged 60 tests were not repeated. Shared Store UI ran 27/27 passing with `pnpm nx run store-ui:test --runInBand --testPathPatterns=shopping-cart.component.spec.ts` (this workspace ran all four shared suites despite that filter). All used the Nx environment above.

- [Initial Store unit log](store-unit-initial.log), [corrected checkout test](checkout-unit.log), [shared unit log](shared-unit.log)
- [Manual preview diagnostics](preview-diagnostics.json): the fixture intentionally lacks `/api/performance/rum`, producing telemetry 404 console messages. A connection refusal was recorded after the bounded preview server expired. These are recorded rather than represented as a clean full-platform network/console check. Acceptance runs have no runtime page exceptions; full telemetry integration is unverified.

Environment: current host checkout, dirty from earlier authorized slices; no commit or deployed image is asserted. The checked-in Nx target starts and stops its own API/app processes without rebuilding or tearing down shared Compose services. The manual preview tab was closed and its bounded server stopped.

## Still open

C01 must qualify real catalog selection/discovery and authorization, server-priced orders, stock reservation, payment settlement/webhook replay, refunds, receipts, donations and forum identity. Stored cart amounts and quantities are user-controlled selections, never authoritative orders. Bookings, donations, forum journeys, real backend persistence, live payments, other browsers, load, recovery and production deployment were not tested here. P02 does not certify the whole Store application.
