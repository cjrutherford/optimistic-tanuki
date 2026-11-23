# Getting started

This chapter covers signing in, what makes an account an owner, choosing the town you work on, and a routine for checking the platform each day.

## Signing in

![The sign-in page of the Owner Console](images/auth--login.jpg)

The sign-in page is headed "Platform-wide authority starts here." and describes the console as the place to "Sign in to manage users, roles, and permissions."

**What you see.** An email and password form, and buttons for any single sign-on providers your installation has set up. If the providers cannot be read you see "OAuth provider configuration is unavailable right now. Use email/password sign-in until providers are configured." Email and password sign-in still works.

**What you can do.** Sign in with your email and password, or choose a provider. After signing in you land on the page you were trying to reach, or on Home.

**There is no sign-up.** The register address sends you back to the sign-in page with the note "Owner accounts must be provisioned by an existing operator." An owner account is an ordinary account that has been given the owner role by someone who already has access.

Messages you may meet:

- A failed sign-in shows the server's reason, or "Login failed. Please try again."
- "Sign-in succeeded, but the session could not be restored. Please try again." means the sign-in worked but the console could not read your session. Try again.
- "This OAuth account is not authorized for the Owner Console. Ask an existing operator to have this account provisioned for access." means the provider account signed in but holds no owner role.

## Who counts as an owner

An account is an owner of the console if it holds one of these roles for the `owner-console` application: `owner_console_owner`, `owner`, `global_admin` or `system_admin`. Owner roles carry every permission in the console, so an owner sees every page.

If your account has none of these roles, you reach the no-access page instead.

### How access is granted

There are two situations.

**You are the first owner.** Nobody can grant access through the console yet, so access is set up on the server. The repository includes a SQL script, `scripts/promote-owner-console.sql`. It looks up an existing account by email address, finds its profile, and records an `owner` role assignment for it in the permissions database. It runs in a transaction and is safe to repeat. Someone with database access runs it with the account's email address set. Read the comments at the top of the script before using it. The role it assigns is the seeded `owner` role in the global scope. Roles in the global scope count for every application, the Owner Console included, so the account can sign in straight away. Once you are in, grant further owners from the console instead (see [People and access](02-people-and-access.md)).

**An owner already exists.** An existing owner grants access from the console itself. See "Granting someone owner access" in [People and access](02-people-and-access.md).

## The no-access page

![The page shown to a signed-in account with no owner role](images/auth--no-access.jpg)

This page is titled "You don't have access to the owner console". It says: "You're signed in, but this account has no owner role. Ask an existing owner to grant access, or sign in with a different account."

**What you can do.** Choose **Sign out**, then sign in with a different account, or ask an owner to grant yours the owner role. After the role is granted, sign out and in again.

You are also sent here if the server answers a request with a message that the account is not authorised for the Owner Console. If you believe the account should have access, see [Troubleshooting](09-troubleshooting.md).

## First steps

### Choose a town

Many pages work on one town at a time. Use the **Town** drop-down in the app bar.

![The town drop-down before any town is chosen](images/interaction--town-switcher-no-town.jpg)

With no choice made, it reads "No town selected", and the town pages in the sidebar are greyed out with "Pick a town".

![The app bar with Maple Hollow chosen in the Town drop-down](images/interaction--town-switcher-selected.jpg)

Once you pick a town, the town pages become available and the console remembers your choice in this browser. The drop-down keeps showing the chosen town while you move between pages.

To choose a town:

1. Open the **Town** drop-down in the app bar.
2. Pick the town by name. The list holds your city records and your communities that are towns or cities.
3. If you were on a town page, the console moves to the same page for the new town.

You can also choose from the [Towns](03-towns.md) list. If the drop-down shows "Towns unavailable, retry" or "Some towns could not be loaded, retry", choose that button to try again.

### Read the Home page

Home answers "what needs attention across the platform". Reading it top to bottom:

1. **Needs your attention** lists work waiting for you, grouped by source, with how many items are waiting and the age of the oldest. Each row is a link to the page where you can deal with it. The **Refresh** button reloads the list. A source that could not be read shows "Unavailable" with a **Retry** button. When nothing is waiting it says "Nothing is waiting on you right now."
2. **Service health** shows a chip for each platform service with Up, Degraded or Down and how long it took to answer. Use **Refresh** to check again.
3. **Metric cards** show Governed Profiles, Published Experiences, Commerce Surfaces, Communities and Service Appointments. A card that cannot be read shows "Unavailable" and "unknown, not zero".
4. **Operator Queue** is a cross-domain list of work with severity and domain, with chips for Governance, Experience, Commerce, CRM and Community Ops.
5. **Needs operator attention** has shortcuts such as "Experience changes waiting on publish review", "Commerce exceptions" and "Booking follow-up", plus an **Open Operations** link.

## A daily routine

A short routine that fits most installations:

1. Open Home and read **Needs your attention**. Follow each row to its page.
2. Look at **Service health**. If any chip is Down or Degraded, see [Troubleshooting](09-troubleshooting.md) and [System](08-system.md).
3. Open **Moderation queue** and clear what is open. See [Moderation](05-moderation.md).
4. Check **Orders**, **Appointments** and **Leads** in [Commerce](06-commerce.md) for new work.
5. If you publish app or site changes, check **App configs** for drafts. See [Apps and sites](07-apps-and-sites.md).
6. For each town you look after, choose it and open its review pages from [Towns](03-towns.md).

---

[Back to the manual](README.md) · Next: [People and access](02-people-and-access.md)
