# Landing page redesign — Optimistic Tanuki and Towne Square

**Status:** Draft for review (Milestones 1–3). No code changed yet.
**Source brief:** product philosophy and landing redesign specification supplied by the owner on 2026-12-05, plus follow-up direction (below).
**Apps:** `apps/client-interface` (Optimistic Tanuki), `apps/local-hub` (Towne Square).

## Owner direction that overrides everything else

1. **Sell the experience, not the software.** Pages describe what a person's life looks like on the platform, not a feature inventory.
2. **Optimistic Tanuki anchors on "You are the social network."** Do not dilute it with long feature lists.
3. **Towne Square is practical first.** People arrive for a used lawnmower, a local business, or a public meeting; some become active community members. Design around that entry point.
4. **HAI stays understated.** It is the organisation and the shared philosophy, not the brand a visitor has to identify with. The existing `hai-about-tag` in the app chrome is enough. No HAI sections on either landing.
5. **The brief's headlines, ordering and visuals are recommendations.** The product philosophies and privacy constraints are settled decisions. No claim ships until the verification slice (Slice 0) confirms it.

---

## Milestone 1 — Audit of what exists

### Optimistic Tanuki (`apps/client-interface`)

- **Route:** `''` → `components/landing.component.*` (`app.routes.ts:105`). A logged-in visitor briefly sees the landing, then is redirected to `/feed`.
- **Size:** one 509-line template and a 1,427-line SCSS file, with no child components.
- **Current page:**
  1. Hero: "Your people, your social network.", a "You"-centred network SVG, and a stats strip made of non-stats ("You" / heart / shield on "Early access").
  2. How it works.
  3. Communities, with four use-case cards.
  4. Features, with six cards.
  5. CTA band.
  6. An inline-styled resource nav.
- **What works:** the copy is honest. It is already individual-first. The "You"-centred network illustration is exactly the right metaphor.
- **What doesn't work:**
  - The hero reads generic, and the anchor line is missing.
  - The forum sits in one clause even though `/forum` is **public and readable without an account**. That is the only thing a visitor can actually try before signing up.
  - The real differentiators are never stated: a newest-first feed, a per-post audience, private and invite-only communities, block and mute, and export and deletion.
  - How it works, Features and Communities repeat one another.
  - The Towne Square mention is plain text with no link.
  - `PRODUCT_DESCRIPTORS` describes the product as "Community-owned social networking for defined groups", which contradicts the brief.

### Towne Square (`apps/local-hub`)

- **Route:** `''` → `pages/landing/landing.component.*`. It is the same page for logged-in visitors.
- **Size:** one 310-line template and an 812-line SCSS file.
- **Current page:**
  1. Hero: "A shared space for your local life", with "Explore Map" and "Create an account" CTAs, a three-item trust strip, and a **real** featured-localities carousel.
  2. Daylight preview, with one button per linked town.
  3. "How Towne Square works", a heading with no content of its own.
  4. Three feature cards.
  5. Three numbered steps.
  6. An inline-styled resource nav.
- **What works:**
  - Nearly everything is public: town pages, classifieds, the business directory and Daylight briefings.
  - The carousel is live data.
  - Daylight is honestly labelled "Preview" with a limited-places caveat.
- **What doesn't work:**
  - The headline isn't place-first.
  - Classifieds have no CTA, and the business directory is absent although it is built and public.
  - "Explore without an account, then join" is said four times.
  - Daylight sits above the core proposition.
  - There is no disclaimer that the site is not affiliated with any government.
  - There is no cross-link to Optimistic Tanuki.
  - The SCSS hard-codes `#fff`, `rgba(...)` and `rgba(10,20,40,.8)` colours.

### Shared infrastructure

- **Theme:** both apps call `provideProductTheme(...)` and use the **same** default personality, `soft-touch`, so today they are twins, not siblings.
- **HAI:** both apps already render `hai-about-tag` inline in the chrome, which opens `hai-about-modal`. Its "Other HAI Apps" tab is the Level 2 ecosystem navigation, and it is reused as-is.
- **Cross-link URLs:** `HaiAppDirectoryService.getPublicAppUrl(appId)` resolves each sister app's URL per environment from the registry. The cross-links use it, with a fallback to the production domain.
- **Tests that will need updating when copy changes:**
  - The client-interface `landing.component.spec.ts` asserts the badge and the hero text.
  - The responsive e2e for each app asserts `.hero-section`, `h1.hero-title` and `.hero-visual`.
  - No e2e asserts headline text.

---

## Claim verification matrix

Status reflects static evidence from the audit. **Anything still marked VERIFY is confirmed in Slice 0 against a running stack before it reaches copy.**

| Claim (as it would appear)                                                                 | App  | Evidence                                                                 | Class                                                                                       |
| ------------------------------------------------------------------------------------------ | ---- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Your feed shows people and communities you chose, newest first, with no engagement ranking | OT   | `apps/social/src/app/app.controller.ts:1723` orders by `createdAt DESC`  | VERIFY at runtime, then use                                                                 |
| Discovery is a separate place you visit on purpose                                         | OT   | `/explore` is its own guarded route                                      | VERIFY                                                                                      |
| You choose who sees each post                                                              | OT   | `post.entity.ts:82` (`public` / `followers` / `community`)               | VERIFY                                                                                      |
| Private community posts never become public                                                | OT   | `community.isPrivate` exists; enforcement at the API is unproven         | **VERIFY at the API boundary (philosophy §2.2)**. If unproven, REWORD to the principle only |
| Block, mute, export and delete                                                             | OT   | Feed query filters blocks and mutes; export service; `/account-deletion` | VERIFY                                                                                      |
| The forum is readable without an account                                                   | OT   | `/forum` has no guard; e2e rr10 visits it                                | VERIFIED                                                                                    |
| Direct messages                                                                            | OT   | `/messages`                                                              | VERIFIED (account required)                                                                 |
| Same account in both apps                                                                  | both | Only `accountNotice` copy: "same credentials, sign in separately"        | VERIFY. Say "same account, sign in separately", never "seamless"                            |
| Browse towns, classifieds and the business directory without an account                    | TS   | Routes are unguarded; the server route guard mirrors this                | VERIFY at runtime                                                                           |
| Posting a classified needs community membership                                            | TS   | `MemberGuard`                                                            | VERIFIED. Say so plainly                                                                    |
| Contacting a seller needs an account                                                       | TS   | `[showContact]="isAuthenticated()"`                                      | VERIFIED. Say so                                                                            |
| Public meetings and local decisions (Daylight)                                             | TS   | `/city/:slug/briefing`, limited towns                                    | VERIFIED. Label "Preview", list only linked towns                                           |
| You can join communities where you work or visit, not only where you live                  | TS   | Membership rules unknown                                                 | VERIFY. Otherwise REWORD to "follow"                                                        |
| Local organisations                                                                        | TS   | Not found                                                                | DEFER                                                                                       |
| Business verification ("reviewed locations")                                               | TS   | City page copy only                                                      | VERIFY or keep off the landing                                                              |
| Business Pro tier: "featured in search, analytics, priority support"                       | TS   | Create-business modal (`city.component.html:760-775`)                    | **Outside the landing, but likely RETRACT.** Tracked as a follow-up                         |
| Donations                                                                                  | TS   | `city.component.*`                                                       | Keep off the landing (brief §20)                                                            |
| Free to participate                                                                        | both | No paywall found for participation; business tiers exist                 | VERIFY, then say "Free to join" for people only                                             |
| Federation, self-hosting, E2E encryption                                                   | —    | Not found                                                                | Never claim                                                                                 |

### Slice 0 results (2026-12-05) — these supersede the matrix above

The check was static: code traced from the gateway to the query. The `social` suite (659 tests) and the `gateway` suite (2,556 tests) both pass. Runtime confirmation comes in the Slice 4 e2e runs.

| Claim                               | Verdict                                  | Wording for the page                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Feed order                          | REWORD                                   | The feed has Public, Following and Communities tabs, all in time order (`createdAt DESC`). Nothing is engagement-ranked. Wording: "Your feed runs newest first. No algorithm decides what you see." Do **not** promise "everything from people you follow": the Following tab shows only followers-audience posts. |
| Explore is separate                 | VERIFIED                                 | "Discovery lives in Explore, and you go there when you want to." Trending in Explore _is_ engagement-ranked, and that's fine because you visit it on purpose.                                                                                                                                                      |
| Per-post audience                   | VERIFIED                                 | "Choose who sees each post: everyone, your followers, or a community."                                                                                                                                                                                                                                             |
| Private community posts             | VERIFIED, after a **fix on this branch** | `join()` used to auto-approve a private community whose join policy was public, and public is the default. It now always holds the join for approval. Wording: "Posts in private communities stay with their members." Don't claim the community itself is invisible: its name and description can still be read.  |
| Public posts in a public community  | VERIFIED                                 | Only posts the author marks public are shown to everyone.                                                                                                                                                                                                                                                          |
| Block and mute                      | REWORD                                   | "Block someone and neither of you sees the other. Mute keeps someone out of your feed."                                                                                                                                                                                                                            |
| Export and delete                   | REWORD                                   | Both live under `/settings`, not `/settings/privacy`. Wording: "Download your data or delete your account any time."                                                                                                                                                                                               |
| Free                                | VERIFIED for people                      | "Free to join and take part." No "no ads" or "free forever" claims.                                                                                                                                                                                                                                                |
| Towne Square public browsing        | VERIFIED at the gateway                  | "Browse towns, classifieds, businesses and briefings without an account."                                                                                                                                                                                                                                          |
| Join any town                       | REWORD                                   | There is no residence check, and joining is either open or by approval. Wording: "Join the towns that are part of your life." Don't say "where you live". "Live near. Visit often." is OK.                                                                                                                         |
| Post a classified, contact a seller | VERIFIED                                 | "Join a town to post. You'll need an account to message a seller."                                                                                                                                                                                                                                                 |
| Business "verified"                 | REWORD                                   | It means the address was reviewed for a map pin, nothing more. Don't say "verified businesses".                                                                                                                                                                                                                    |
| Business Pro tier                   | RETRACT                                  | Not implemented. The owner says to downplay business features for now, so nothing about business tiers or owner tools goes on the landing. The create-business modal claims are tracked as deferred.                                                                                                               |
| Town not listed                     | REWORD                                   | There is no request flow. Wording: "Don't see your town? Tell us" → `/contact`.                                                                                                                                                                                                                                    |
| Shared account                      | VERIFIED                                 | "One account for both. Sign in separately in each app." There is no single sign-on, and the page must not imply one.                                                                                                                                                                                               |

Deferred risks found during the check, none touching landing copy:

- A classified created without a `communityId` skips the membership check.
- Contacting a seller is gated only on login, not membership.

---

## Milestone 2 — Information architecture and copy (draft)

Each section has to answer at least one of: what is it, why use it, what can I do, why trust it, how do I start. The draft has six sections per page, down from 5–6 dense ones today, with fewer cards.

### Optimistic Tanuki — "You are the social network."

The emotional outcome is _I can find my people_. The page tells one story: a person, the people around them, their interests, and the slower conversations that follow.

**1. Hero**

- **H1:** You are the social network.
- **Body:** Connect with people, follow what you're curious about, and build relationships on your own terms. There's no audience to grow and nothing to keep up with — just the people and conversations you choose.
- **Primary CTA:** Join Optimistic Tanuki → `/register`
- **Secondary CTA:** See what it's like → scrolls to section 3
- **Quiet text link:** Already a member? Sign in
- **Visual:** keep the "You"-centred network illustration and drop the fake stats strip. Keep a small "Early access" note so the page doesn't overstate maturity.

**2. Built around you** — three short beats, no icons-as-decoration.

- **Your people.** Follow friends and people you meet along the way. Your feed is them.
- **Your interests.** Find others who care about the same things, wherever they are.
- **Your pace.** Drop in daily or once a month. Nothing here needs you to keep up.

**3. More than a feed** — the experience in four moments, each with a real UI glimpse or a quiet illustration, never a fake screenshot.

- **Catch up** — posts from people you follow, newest first.
- **Gather** — join communities around a shared interest. Some are open, some by invitation.
- **Talk it through** — the forum is for conversations that take longer than a scroll. CTA: **Read the forum** → `/forum`. This is the only thing a visitor can try right now, so it gets a real link.
- **Say it directly** — private messages with the people you know.

**4. Social on your terms** — trust, in plain language.

- You decide who sees each post.
- Private communities stay private.
- Your feed isn't ranked to keep you scrolling. Discovery lives in Explore, and you go there when you want to.
- Block or mute anyone. Take your data with you, or delete your account.
- Link: How we handle your data → `/privacy`
- Every line here is gated by the matrix.

**5. Connection beyond the screen** — the sister-app card.

- **Body:** The people you connect with aren't the only part of your world. When you want to know what's happening nearby, trade with neighbours, or get involved where you live, there's Towne Square.
- **CTA:** Visit Towne Square ↗
- **Account note** (if verified): Your Optimistic Tanuki account works there too.

**6. Closing**

- **H2:** Your interests. Your relationships. Your social space.
- **CTA:** Get started → `/register`

**Removed:**

- the stats strip
- How it works, which merged into §2
- the four use-case cards, including the "Neighborhoods" card that duplicated Towne Square
- the six feature cards
- the second "Sign in" button band

The resource links move into the themed footer.

### Towne Square — "A place for the places you call home."

The emotional outcome is _I can belong and participate here_. The page leads with practical errands and lets community grow out of them.

**1. Hero**

- **H1:** A place for the places you call home.
- **Body:** Find a used lawnmower, a good mechanic, or what happened at last week's council meeting — and meet the neighbours who were looking too.
- **Primary CTA:** Find your town → `/cities`, or the inline picker in §2
- **Secondary CTA:** Browse local classifieds → the town picker in "classifieds" mode, which links to `/city/:slug/classifieds`. There is no cross-town classifieds route, and the page does not invent one.
- **Visual:** the live localities carousel stays as the hero visual. It is real data and the strongest place signal.
- **Note:** no account prompt in the hero. Discovery comes before registration.

**2. Find your town** — the discovery block, moved up.

- **Picker:** a search box filters the already-loaded localities. Each result gives three quick links: **Classifieds**, **Local businesses**, and **Daylight briefing** (only where one is linked).
- **Empty state:** _We're not in your town yet._ followed by a link to Contact or a request path (whichever exists, confirmed in Slice 0). No fake activity.

**3. Start with what you need** — three practical doors.

- **Buy, sell, give away.** Lawnmowers, cribs, firewood — find it nearby, or give it a second life. Browse freely. Join a community to post.
- **Find local businesses.** Who's open, what they do, where they are.
- **Know what's happening.** Daylight turns public meeting records and local news into a short briefing.
  - Label it _Preview — a few towns for now._
  - Add the line: _Daylight is independent and isn't affiliated with any government._

**4. A more connected local life** — the payoff: errands turn into community.

- **Body:** The person selling the lawnmower lives two streets over. The business you found sponsors the Little League. Join a community to post, chat, and talk through what matters locally.
- **Live near. Visit often.** This line is used only if Slice 0 confirms people can join where they work or visit. Otherwise it is reworded to "follow".

**5. Your world is bigger than your neighbourhood** — the sister-app card.

- **Body:** Some connections come from sharing a place. Others come from sharing an interest. For those, there's Optimistic Tanuki.
- **CTA:** Visit Optimistic Tanuki ↗
- **Account note:** the same account note as on Optimistic Tanuki, if verified.

**6. Closing**

- **H2:** Good communities start with showing up.
- **CTA:** Find your Towne Square → `/cities`
- **Text link:** Create an account

**Removed:**

- the trust strip
- the empty story section
- the three feature cards
- the numbered steps
- the separate Daylight section, which folded into §3 and lets per-town buttons move into the picker

The resource links move into the themed footer.

---

## Milestone 3 — Visual direction

|                     | Optimistic Tanuki                                                       | Towne Square                                                                                                           |
| ------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Composition         | Organic and asymmetric; the network illustration bleeds across the hero | Grid-aligned and grounded, with bulletin-board-like blocks                                                             |
| Metaphor            | You at the centre of overlapping circles                                | A public square: storefronts and a notice board                                                                        |
| Default personality | `soft-touch` (warm, tactile, rounded): **keep**                         | Currently `soft-touch`. **Proposal: `classic`** (balanced, clean, established) so the apps read as siblings, not twins |
| Imagery             | Abstract, people-shaped, no stock photos                                | Real town imagery from `imageUrl` where present, otherwise a neutral texture                                           |

The theming constraints that bind both pages:

- **Colour comes only from theme tokens.** Personalities shape how colour is applied, never which colour (`docs: personality contract`).
- **Type, radii and shadows** use `var(--token, current)` or the `p.` mixins.
- **Audit:** `tools/personality-audit.mjs check` must pass with no new fixed values, and both rewritten SCSS files should improve.
  - TS `#fff`, `rgba(...)` and `rgba(10,20,40,.8)` move to tokens or `color-mix` with theme variables.
- **Motion:** respect `prefers-reduced-motion`. The OT network animation and particles stop under it.
- **Accessibility:**
  - One `h1`, then `h2` per section.
  - Visible focus.
  - 44px touch targets.
  - No horizontal scroll at 375px. The OT `.network-web` is a fixed 420px today and needs fixing.

### Shared components (kept minimal)

- **New: `hai-sister-app` in `libs/hai-ui`.**
  - It is a small card that takes `appId` plus product copy (heading, body, CTA label) and resolves the href via `getPublicAppUrl`, falling back to the production domain.
  - Both apps need it, and it is the one piece with real shared logic.
  - It carries no HAI branding beyond an optional footnote.
- **Everything else stays app-local.** That covers the hero, sections and picker; the two pages differ in structure by design.
- **Reused as-is:** `otui-button`, `otui-card`, `otui-icon`, `hai-about-tag`, `otui-public-info-footer` (TS already has it; check OT).

---

## Implementation slices

Each slice ends verified and committed on a feature branch. Nothing is pushed until the affected local e2e suites pass. Nothing is merged; that is the owner's call.

0. **Verification (Milestone 1 close-out).** Run both stacks and confirm every VERIFY row as a logged-out and a logged-in user. Check private-community post visibility at the API boundary. Record the results in this file's matrix. Copy is adjusted to whatever is true.
1. **Shared piece and theme defaults.**
   - Add `hai-sister-app` with a unit spec.
   - Update the `PRODUCT_DESCRIPTORS` taglines to match the brief.
   - Apply the `local-hub` personality default if approved.
2. **Optimistic Tanuki landing.**
   - Rewrite the template and SCSS with token-only styles.
   - Update `landing.component.spec.ts` and the responsive e2e.
3. **Towne Square landing.**
   - Rewrite with the town picker and quick links.
   - Update `landing.component.spec.ts` and `public-pages.spec.ts`.
4. **Integration and validation.**
   - Cross-links resolve in each environment.
   - The HAI modal still works, logged in and logged out.
   - Screenshots at 375, 768 and 1280 in light and dark for both apps.
   - Personality audit and lint pass.
   - A list of deferred items (local organisations, a cross-town classifieds route, the business Pro-tier claims) is appended here.

## Open decisions for the owner

- The Towne Square default personality: `classic`, or keep `soft-touch`.
- Whether to take the business Pro-tier claims in the create-business modal as a separate follow-up now, since they fall outside the landing pages.

## Validation log (Slice 4)

- Unit: client-interface landing 12/12, local-hub landing 14/14, social
  `community.service` private-join test (fails without the fix).
- Lint passes for both apps. The personality audit reports no new literals, and
  the baseline is re-locked for the two improved files.
- Screenshots at 375 and 1280, light and dark. The measured text contrast passes
  AA everywhere; the lowest is 4.78 for Towne Square dark links.
  `--accent` does not resolve in either app, so the landing styles use
  `--primary` mixed with `--foreground` (`--landing-ink`).
- E2E: all 22 suites pass locally on the final commits; local-hub ran 61 tests
  and client-interface ran 178. Two gaps in `scripts/run-ci-e2e-locally.sh`
  made local runs differ from CI, and both are fixed. It now passes
  authentication-e2e the same account-export database settings CI gives it.
  It also points direct-database fixtures at the published port, because Nx
  loads `.env`, whose `POSTGRES_HOST=db` doesn't resolve from the host.

### Still deferred

- A classified posted without `communityId` skips the membership check.
- Contacting a seller is gated only on login.
- The business Pro-tier claims in `city.component.html` are to be retracted or
  deferred, since business features are downplayed for now.
- The app-shell title is also an `h1`, so each landing page has two.
- The local-hub landing SCSS is about 10 kB, over the 8 kB component budget. The
  build only warns.
