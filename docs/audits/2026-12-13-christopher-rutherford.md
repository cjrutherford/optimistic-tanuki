# W02 · Christopher Rutherford

December 13, 2026 · Locally qualified · Production delivery unverified

## Can a visitor evaluate the work and get in touch?

A recruiter can download the two-page résumé without an account. A consulting prospect can reach the inquiry form from the services section, select a subject, submit by keyboard and retry after an unconfirmed submission. A lead receipt confirms that the inquiry was saved. The mail provider can still be retrying delivery.

The local readiness score is **8.4/10**. Each area carries 20% of the score.

| Area                     | Score | Evidence and limit                                                                                                                |
| ------------------------ | ----: | --------------------------------------------------------------------------------------------------------------------------------- |
| Visitor usefulness       |     9 | Direct work samples, confirmed live destinations, revised résumé and email fallback. No uncoached recruiter trial.                |
| Correctness              |     9 | Form validation, scoped routing, PostgreSQL replay, simulated mail outage and service restart passed. No live inbox confirmation. |
| Shared UI fit            |     8 | Shared hero, navigation, headings, cards and contact controls. Status rendering remains local.                                    |
| Accessibility and mobile |     9 | Keyboard navigation, focus, narrow layouts and automated A/AA checks passed. No screen reader listening test.                     |
| Operational evidence     |     7 | Local production builds and delivery tests passed. Deployment, production routing and retention still require review.             |

## Consulting inquiries

Previously a portfolio message could land on the first global profile without any email. The browser treated every successful HTTP response as confirmation, even without a lead ID.

- [Portfolio form](../../apps/christopherrutherford-net/src/landing/contact/contact.component.ts) checks trimmed inputs, blocks overlapping sends, retains the message after an error and requires a lead ID. [Shared retry handling](../../libs/blogging-data-access/src/lib/intake-attempt.ts) keeps a random key in memory until receipt. Reloading resets it.
- [Gateway](../../apps/gateway/src/controllers/blogging/contact.controller.ts) requires a dedicated server-side profile and inbox. The [packaged configuration](../../apps/gateway/src/assets/config.yaml) routes only to the owner-confirmed address chris@christopherrutherford.net. Missing configuration fails closed. A caller cannot choose a recipient or override the profile. The HAI honeypot and ten-per-minute notification limit also cover this site. Anonymous visitors behind a shared proxy can share a limit.
- [Lead tracker](../../apps/lead-tracker/src/app/leads.service.ts) stores the lead and notification together. Portfolio inquiries use a dedicated routing identity, separate from the HAI owner queue. They skip qualification scoring and HAI deadline alerts. The mail reply address is the visitor’s validated email. Completed jobs discard the subject and bodies. The underlying inquiry remains stored.
- [Delivery test](../../apps/lead-tracker/src/app/hai-delivery.spec.ts) used disposable PostgreSQL 16 and local SMTP. A 421 outage left the inquiry queued. Replaying the request returned the same ID, with one notification. A fresh service instance delivered one message with the expected recipient, subject, body and reply address. Ordinary unrelated profiles and the HAI owner lookup could not read it. [Gateway tests](../../apps/gateway/src/controllers/blogging/contact.controller.spec.ts) used service doubles. Browser tests intercepted the API. These checks cover the layers separately. No real mail was sent.

## Résumé, navigation and metadata

The [public PDF](../../apps/christopherrutherford-net/public/assets/christopher-rutherford-resume.pdf) now lists Georgia, openness to New York City relocation and the website email. Removed the previous street address, phone and alternate email. Checked extracted text, PDF objects, links, two-page layout and header rendering. The work history is unchanged. The site versions download links to avoid reusing a previously cached document and serves the file as an attachment with revalidation. The final SHA-256 is `9657123d0b21277a9e6bc0ef20588153544f607bb1cf2cdbdf953dd1ac01ed8b`. This change does not remove historical copies from Git, caches or earlier downloads.

[Browser checks](../../apps/christopherrutherford-net-e2e/src/portfolio.spec.ts) cover the real PDF download, form recovery, keyboard menu, focus, catalog and page metadata. The server returned the profile heading, canonical URL, Open Graph metadata, Twitter card and parseable Person and WebSite data. The preview image is 1200 × 630. Unknown routes returned 404 and noindex without a homepage canonical. Checked menu anchors at desktop and mobile sizes, direct fragments, expandable details and overflow. Axe found no violations under the selected WCAG 2.0 and 2.1 A/AA tags with the catalog expanded at 375 and 1280 pixels.

## Deployment and link review

Only [Forge of Will](https://forgeofwill.com/), [Optimistic Tanuki](https://optimistic-tanuki.com/) and [Towne Square](https://towne-square.com/) qualify for live links under the owner-confirmed list. An internal registry entry suppresses a live link. The [catalog](../../apps/christopherrutherford-net/src/landing/project-grid/project-grid.component.ts) distinguishes development projects and internal tools. Registry visibility alone cannot add a deployment. Source links remain available. The project descriptions use Signal House and Open for Business.

HTTP GET followed redirects on 37 distinct destinations. All 19 workspace source links, 12 case-study links, the GitHub profile, company homepage and three deployed homepages returned 200. LinkedIn returned 999 to automated access. Profile validity remains unverified. HTTP availability does not certify application readiness. Historical technical claims retain the limits in the [claims register](../../apps/christopherrutherford-net/docs/public-claims.md).

## Verification and release gates

Production builds passed for the portfolio, gateway and lead tracker. Portfolio lint, 76 portfolio tests, 15 gateway contact tests, 41 lead service tests, the PostgreSQL/SMTP test and 295 HAI regression tests passed. Chrome passed all 36 tests against local server-rendered production output with shared Docker setup and teardown disabled. The local server used the default registry fallback. The final PDF layout adjustment received a separate download check.

Before public launch, deploy the matching application and server configuration, verify the deployed PDF digest and cache headers, submit a controlled inquiry through the public proxy and confirm receipt and reply in the real mailbox. Verify LinkedIn in a normal browser, check spoken feedback and agree on retention for lead records, backups and mailbox copies. No deployment or history rewrite was performed.
