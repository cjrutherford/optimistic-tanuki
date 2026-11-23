# Owner Console operator manual

The Owner Console is the administration site for an Optimistic Tanuki installation. From one place an owner can decide who holds which role, review the towns and the business directory, handle reports, run the store, publish app and site configuration, and check that the platform is healthy.

This manual is for the people who own and run a server: capable operators, not developers of this codebase. Each chapter is organised around the jobs an owner does, and each page of the console is described by what you see on it and what you can do there.

## A note on the pictures

Every screenshot in this manual shows a fictional town, Maple Hollow, with made-up people, orders and figures. The numbers, names and dates are illustrative. Your own console will show your own data. Some pictures show empty or "Unavailable" states because the demonstration setup does not run every service.

## A tour of the layout

![The Owner Console home page, with the sidebar on the left and the app bar along the top](images/home--home.jpg)

**App bar.** The bar across the top is titled "Owner Console". It holds four controls:

- **Town** is a drop-down for choosing the town you are working on. Its first option is "No town selected". See [Towns](03-towns.md) and [Getting started](01-getting-started.md).
- **Search pages** with a `Ctrl K` hint. Press Ctrl+K (Cmd+K on a Mac) to open a "Go to page" box, type part of a page name, and press Enter to open the highlighted result. Press Esc to close it. Pages that need a town show "Pick a town" in the list while no town is chosen, and choosing one sends you to the towns list first.
- **Dark Mode** or **Light Mode**, which switches the colour scheme.
- **Sign out**, which ends your session and returns you to the sign-in page.

**Sidebar.** The sidebar has eight groups, in this order: Home, People & access, Towns, Directory, Moderation, Commerce, Apps & sites and System. Home is a single link. The other groups open and close when you click their heading. On a narrow window the sidebar becomes a drawer. Pages that need a town are greyed out with the hint "Pick a town" until you choose one.

**Badges.** A small badge beside a sidebar entry counts work waiting there. A number means that many items (shown as "99+" when there are more). A zero shows nothing. A **!** means the console could not load the count for that entry. It does not mean zero, so open the page to find out what is going on. The Moderation queue badge adds together social reports, forum reports, directory listing reports and Daylight takedown notices, and shows **!** if any one of those could not be read.

**Breadcrumbs and town tabs.** The path of the current page is shown above its content. On a page that belongs to one town, a "Town pages" strip of tabs lets you move between that town's pages without going back to the list.

**Bug-report button.** The round button with a bug icon at the bottom right opens a "Report a bug" box. Describe what went wrong and choose **Send report**. A screenshot and recent browser logs are attached automatically. See [Troubleshooting](09-troubleshooting.md).

## Conventions used across the console

**Confirmations.** Changes that are hard to undo ask you to confirm. There are three levels, and the dialog always offers **Cancel** (Esc or a click outside also cancels):

1. A plain confirmation is one click on the confirm button.
2. A reason confirmation has a "Reason (required)" box. The confirm button stays unavailable until you write something.
3. A typed confirmation asks you to type an exact phrase first, such as the name of the thing you are deleting. This is used for the most serious actions.

**Inline forms.** Many directory pages do not use a dialog. They show a form with a required reason or evidence field and a checkbox that says you reviewed the item. Nothing is recorded until the box is ticked and the reason filled in.

**Browser confirmations.** A few older pages use the browser's own confirmation box, which looks different from the console's dialogs and has no reason field. The chapters point these out.

**Errors are shown on screen.** When something fails, the console says so beside the thing you tried, in the form "<what you tried>: <why it failed>", for example the server's own message or "the server could not be reached". Lists and panels that fail to load show "Unavailable" with a **Retry** button instead of an empty table.

**Pages that need a town.** The Towns group and some directory reviews work on one town at a time. If you have not chosen one, they are disabled in the sidebar. Your choice is remembered in this browser.

**Read-only pages.** Service health, Security and Performance mostly show information. Where a page can change something, the chapter lists the buttons.

## Chapters

1. [Getting started](01-getting-started.md): signing in, who counts as an owner, choosing a town, and a daily routine.
2. [People and access](02-people-and-access.md): users, roles, permissions, app access and the access checker.
3. [Towns](03-towns.md): towns, communities, cities, Daylight and the town reviews.
4. [Directory](04-directory.md): acquisition runs, taxonomy, jobs, rights, withdrawals, exports and controls.
5. [Moderation](05-moderation.md): the combined queue, Daylight notices, social and forum moderation.
6. [Commerce](06-commerce.md): the store, orders, bookings, leads and hardware quotes.
7. [Apps and sites](07-apps-and-sites.md): the registry, app configurations, the designer, themes and tenants.
8. [System](08-system.md): service health, deployments, security, performance and video processing.
9. [Troubleshooting](09-troubleshooting.md): what the error messages and badges mean, and how to report a bug.

## Keeping the screenshots current

The pictures in `docs/owner-console/images/` are generated, not drawn by hand. To refresh them after the console changes:

1. Build the console:

   ```
   NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm exec nx build owner-console
   ```

2. Run the screenshot suite:

   ```
   OWNER_CONSOLE_MOCKED=true OWNER_CONSOLE_MANUAL=true pnpm exec playwright test --config=apps/owner-console-e2e/playwright.config.ts src/mocked/manual
   ```

The data in the pictures is the fictional town defined in `apps/owner-console-e2e/src/mocked/manual/demo-data.ts`. Every page in the sidebar is photographed automatically, and `images/index.json` lists every shot. Regenerate the images rather than editing them, and change the demonstration data in that file if a picture needs to show something different.
