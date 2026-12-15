# W03 · Digital Grange

December 13, 2026 · Local qualification · Hold public release

A publisher can prepare an illustrated article privately, publish it and take it offline again. A visitor can read it without JavaScript, ask a question and participate in a public forum after signing in. These outcomes have local evidence across separate browser, gateway and database checks. A single trial with real accounts across the deployed services is still outstanding.

**Local readiness is 8.0/10.** Each area carries 20% of the score.

| Area          | Score | Evidence and limit                                                                                                                 |
| ------------- | ----: | ---------------------------------------------------------------------------------------------------------------------------------- |
| Usefulness    |     8 | Working exercise, article links, contact retry and forum reporting. The editor supports small inline images.                       |
| Correctness   |     8 | Second-profile rejection, public draft exclusion, scoped publication, withdrawal and recovery. The browser tests simulate the API. |
| Shared UI     |     9 | Shared editor, form, hero action, forum shell and moderation controls. Existing sidebar and status markup still vary across apps.  |
| Accessibility |     8 | Keyboard inquiry retry and three mobile axe scans passed. No screen reader or full editor accessibility trial.                     |
| Operations    |     7 | PostgreSQL restore and local SMTP succeeded. Live routing, identity and mailbox delivery remain open.                              |

## Publishing and recovery

- The site uses the existing project and application scope `digital-homestead`. Blog requests select the fixed `digital-grange` workspace. Other workspaces cannot supply article details for that selection. An unavailable site never falls back to the global post list.
- Public search forces published results. Private detail requires the author and read permission. Component reads check the parent post. Mutations enforce ownership and prevent changing the parent or injecting a record ID. Drafts are excluded from SEO. The sanitizer no longer logs article bodies.
- A verified account with the site-level `digital_homesteader` role can choose **Set up publishing** on the blog when the workspace is missing. The gateway registers a profile-backed workspace, grants its owner the child permission scope and activates it. It rejects a mismatched identity or existing foreign workspace. Assign the publishing role only to the intended publisher.
- The editor compresses selected or dropped PNG, JPEG and WebP files up to 8 MiB into inline WebP images. Each encoded image must fit 48,000 characters. All HTML and images share the existing 100,000-character post limit. Oversized posts remain in the editor. This avoids an independently public upload. External embeds and older asset links have independent access and backup requirements.
- A disposable PostgreSQL 16 run of `grange-publishing.spec.ts` used the actual post service and sanitizer. A second profile had no draft result and could neither edit nor publish. The owner published, withdrew and republished. A custom-format dump restored into a separate database preserved the post ID, published state, content checksum and image. Chrome with JavaScript disabled rendered the restored row through a local API fixture and decoded its image. This exercised backup recovery, with no per-article revision history.

## Forum and inquiries

- Readers can browse public discussions. Signed-in standard members can start threads, reply and report posts or threads. The separate `digital_grange_moderator` role manages topics and reviews or dismisses reports. Assign at least one moderator before launch. Report status changes alone leave the content visible.
- Both the permission JSON and the shell seed restrict moderation to the moderator among the Grange roles. The changed SQL fragments ran twice on disposable tables with the same grants. Gateway permission checks remain authoritative.
- Digital Grange inquiries use `public-intake:digital-homestead` and chris@christopherrutherford.net. Missing routing fails closed. A retry reuses the submission key. The success message acknowledges queuing. The database and SMTP test used a loopback recipient, verified one delivery, isolation from the portfolio and the sender reply address. No external message was sent.
- The homepage replaces invented endorsements, pretend articles and unavailable workshop promotions with a practical backup exercise and links to the blog and forum.

## Verification

- Nx production builds passed for Digital Grange, gateway, blogging, permissions and lead tracker. Site lint and the app test target passed. Focused checks covered workspace authorization, posts, components, gateway contact, assets, moderation, permissions, shared UI and SMTP. The build emitted stylesheet budget warnings. Nx Cloud declined remote cache storage.
- Chrome passed 35 selected cases against local production output, including the six cases in `grange-workflows.spec.ts`. Browser fixtures simulate session, publishing, contact and forum responses. The pre-existing skipped live editor suite remains outside this result. A populated blog exposed two ambiguous layout selectors, corrected to target the outer card.
- At 360 px the homepage, sample article and public forum had no document overflow and no automated axe violations under WCAG 2.0 and 2.1 A/AA tags. The sign-in link contrast was corrected.
- Six JavaScript-disabled checks covered home, article and unavailable article with and without a configured origin. Public canonical and social URLs appear only for a configured HTTPS origin. Unavailable articles returned 404 with noindex and no canonical URL. Base Compose, base plus development overlay, and the Kubernetes Compose variant validated.
- To repeat the database checks, use a disposable loopback PostgreSQL instance with databases `grange_test` and `hai_delivery_test`. Set `GRANGE_TEST_PG_PORT` for the blogging publishing spec and `HAI_TEST_PG_PORT` for the lead tracker delivery spec. The tests initialize test schemas. Keep them away from live databases.

## Before launch

1. Configure the gateway and optionally set `DIGITAL_GRANGE_PUBLIC_URL` to the final HTTPS origin. Leave it empty until confirmed. Check social previews, recovery from a gateway outage and response headers on the actual host.
2. Apply permission seeds, identify the publishing owner and moderator, initialize the workspace and review any legacy unscoped posts or forum content separately. No production data was moved.
3. Exercise the owner, a separate member and a signed-out reader through real cookie sessions and the gateway. Confirm private media stays private, updates require ownership, guest posting fails, reports reach the assigned moderator and ordinary members cannot access the queue. Restore a deployed backup in isolation.
4. Confirm a real inquiry arrives at the selected inbox, verify retry and alert handling, and agree on retention and moderation coverage. Complete manual keyboard and screen reader checks before opening publishing to users.
