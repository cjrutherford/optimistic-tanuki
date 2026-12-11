# P02 — Store browser acceptance

Scope: store-client cart/catalog/checkout navigation and browser storage; shared store-ui cart controls/layout; focused browser harness and regression tests. Preserve installer/naming/audit work. No payment collection, order mutation, public/shared-stack changes, or claim of full commerce readiness.

Use the real built SSR/browser bundle with a separately labelled local catalog API fixture. Verify desktop and 375px catalog → selected cart → quantity/removal → reload → honest unavailable checkout, keyboard controls, source-catalog return, corrupt/blocked storage, and no order/payment requests. Fix source failures in the shared component rather than app copies. Record fixture boundaries and screenshots; real catalog/backend/payment acceptance remains C01.

Completed locally: 12/12 desktop/mobile browser checks passed; source-catalog return, shared cart controls/layout/currency and shell scrolling repaired. [Evidence and remaining commerce boundary](../audits/evidence/2026-12-11-p02-store-browser-acceptance/README.md).
