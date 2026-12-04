# Troubleshooting

This chapter explains what the console tells you when something goes wrong, and what to try. Where the cause of a problem lies in the servers rather than the console, the console can only report it. Your developer or host then needs the details.

## An error shown on screen

When an action fails, the console writes the failure next to what you did, in the form "<what you tried>: <why it failed>". For example, a failed order update reads "Failed to update order status" followed by the reason.

The reason comes from the first of these that exists:

1. The server's own message. If it sent several, they are joined with semicolons.
2. "the server could not be reached", when the browser got no answer at all.
3. The HTTP status and its text, or "status" and a number.
4. The browser's own message.

What to try:

- "the server could not be reached": check your own connection, then check **Service health** on Home and on the System pages. The gateway or the service may be down.
- A message naming a permission or "not authorised": your account may lack the role for that action. See [People and access](02-people-and-access.md).
- A message about a conflict or a newer version: someone else changed the same thing. Reload it, for example with **Reload latest** on the designer or **Reload latest theme configuration** on Themes, and try again.
- A message that does not explain itself: copy it into a bug report (see below).

Lists and panels that fail to load show "Unavailable" and a **Retry** button instead of showing as empty. Choose **Retry** once. If it fails again, note the message.

## A "!" badge or an Unavailable row

A **!** on a sidebar entry means the console could not load the count of waiting work for that entry. It does not mean the count is zero. Open the page and check it directly. The attention list on Home shows the same failure as a row marked "Unavailable" with the error and a **Retry** button.

The sidebar counts and the attention list come from the same check, which asks several services under a time limit. A slow or stopped service shows up as **!** while the rest still count. Choose **Refresh** on Home to ask again.

Metric cards on Home that cannot be read say "Unavailable" and "unknown, not zero". Treat them as unknown.

## Service health shows Down or Degraded

The **Service health** strip on Home has one chip per service. It shows Up, Degraded or Down, and the time the check took. Hover over a chip for more detail.

- **Degraded** means the service answered, but not as it should, or slowly.
- **Down** means the check failed.

What to try:

1. Choose **Refresh** and check again, in case it was a short blip.
2. Open **Service health** under System to see the domain status and deployment health.
3. If a service stays Down, tell the person who hosts the platform, with the name of the service and the time you saw it.
4. If the strip itself says "Unavailable. Service health could not be checked.", choose **Retry**. If it still fails, the gateway may be unreachable.

## "Towns unavailable, retry"

If the **Town** drop-down shows "Towns unavailable, retry", the list of towns could not be loaded and the town pages stay greyed out. Choose the button to try again. If it says "Some towns could not be loaded, retry", part of the list is missing. Retry before you rely on it, because a town you are looking for may not appear yet. The same failure shows on the Towns page as "Towns are unavailable right now." with **Retry**.

## Signed in but sent to the no-access page

You see "You don't have access to the owner console" when you are signed in but the console cannot confirm that your account holds an owner role. This can happen if:

- the account has never been given an owner role,
- the role was given after you signed in, so your session has not noticed,
- the server rejected a request with a message that the account is not authorised for Owner Console access.

What to try:

1. Ask an existing owner to check your roles under **Users** (see "Granting someone owner access" in [People and access](02-people-and-access.md)).
2. Choose **Sign out**, then sign in again.
3. If you were granted the role through the database script and it still fails, tell your developer. The console looks for an owner role in the `owner-console` application.

## A page is missing from my sidebar

The sidebar and search only list pages your owner role has permission for. If a colleague sees a page you do not:

1. Open the page's address directly. A page you lack permission for shows "You don't have access to ..." and names the permission, for example `store.order.view`.
2. Look the page up in "What each owner permission shows" in [People and access](02-people-and-access.md), or check your role under **Roles**.
3. Ask an existing owner to add the permission to your role, then sign out and sign in again.

Town pages are not hidden by this. Without a selected town they show greyed with "Pick a town".

## Your session has expired

If you are signed out while working, you are sent to the sign-in page. After you sign in the console returns you to the page you were on. Any form you were filling in is lost, so copy long reasons before you submit them.

## Reporting a bug

Use the round bug button at the bottom right of any page.

1. Choose the button. A "Report a bug" box opens.
2. In "What went wrong?", describe what you did and what you expected. The **Send report** button stays unavailable until you write something.
3. Choose **Send report**. A screenshot and recent browser logs are attached automatically.
4. A message such as "Thanks — report ab12cd34 received." confirms it was sent. If it adds "Tracked on GitHub.", an issue was created for it.

Quote the short report code when you speak to your developer. You can use the bug button even when you are signed out or the page is misbehaving, because it does not need a session.

---

[Back to the manual](README.md) · Previous: [System](08-system.md)
