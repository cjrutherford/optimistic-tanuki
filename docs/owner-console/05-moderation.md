# Moderation

Moderation gathers the reports people send about content and listings, and the tools to act on them. Start with the combined queue, then use the social and forum pages for the detailed work. None of these pages needs a town, though the queue can filter by one.

## Moderation queue

![The combined moderation queue](images/moderation--moderation.jpg)

Reports from social, forum, directory listings and Daylight takedown notices in one list. The oldest open report comes first. The sidebar badge adds up the reports waiting in all four sources.

**What you see.**

- Filters: a search ("Search reports"), Source (Social, Forum, Directory listing, Daylight takedown), Town ("All towns", "Follow the town switcher", or a town) and Status (Open, All).
- A table with Source, Town, Subject, Reason, Reported, Status and Actions.
- "No open reports. Switch to All to see handled ones." when the queue is clear.
- If one source could not be read: "Unavailable." with the reason and **Retry**, and a note that the list leaves out anything it could not read.
- If a source returned a full page, a warning that more reports may exist than are listed.

**What you can do.** Actions appear only while a report is open.

- Social and forum reports: **Dismiss**, with a plain confirmation. You can reopen a dismissed report from its own page.
- Directory listing reports: **Decline**, with a reason.
- Daylight takedown notices: **Decline**, with a reason, or **Uphold**, with a reason, which asks "Uphold this takedown notice" and has the button **Uphold notice**.

### Working through the queue

1. Open **Moderation queue** with Status set to Open.
2. Read the subject and reason on each row.
3. For a social or forum report, open **Social moderation** or **Forum moderation** to see the content and act on it. If it needs no action, choose **Dismiss** here.
4. For a listing report or a takedown notice, decide it here or on its own page.
5. Choose **Retry** if a source is marked Unavailable, so you are not working from a partial list.

## Daylight notices

![Daylight operations across all towns](images/moderation--daylight.jpg)

The same Daylight operations screen as the per-town Daylight page in [Towns](03-towns.md), across all towns. This is where you reach copyright notices for the Daylight feed.

**What you see.** Panels for pipeline health, officials named in agendas, contributor density, copyright notices and source health. A panel appears only if your account holds its permission. If you hold none, the page says "This page is for Daylight operators." While your access is checked it says "Checking your access…".

**What you can do.** In "Copyright notices", filter by Waiting for a decision, Upheld, Declined or All. For a notice, write a "Reason for the decision" and choose **Uphold and take down**, **Decline** or **Restore after a counter-notice**. The other Daylight tools are described in [Towns](03-towns.md).

## Social moderation

![Social governance, the review of reported content](images/moderation--social-governance.jpg)

The page title is "Social governance": review reported content and decide what stays visible. The sidebar badge counts social reports awaiting review.

**What you see.**

- Counters for Reports (pending review) and Actioned (dismissed).
- "Towne Square app reports", with **Show Towne Square reports** and **Show Optimistic Tanuki reports**. This queue is tied to the app and does not need a community workspace.
- A "Community Moderation Queue".
- A banner "Opened from a town page" when you arrived from a town page.
- The "Report triage queue". Each report shows its status, content type, reason, content id and the reporter's description, or "No reporter description provided." With nothing queued: "No content reports are currently queued."

**What you can do.**

- Set the status (Pending, Reviewed, Actioned or Dismissed), add "Operator notes", and choose **Save changes**.
- **Hide content** asks for a reason and then **Hide content**. **Restore content** asks for a plain confirmation.

**Safeguards.** Hiding needs a reason. Restoring needs a plain confirmation. Saving a status or notes does not hide anything by itself. Takedown is a separate action.

## Forum moderation

![Forum governance](images/moderation--forum-governance.jpg)

The page title is "Forum moderation": review forum topics, threads, posts and reports, and hide or restore content. The sidebar badge counts forum reports awaiting review.

**What you see.** Sections for Topics, Threads, Posts and Reports. Where there is nothing to show, each says so, for example "No forum moderation reports are currently queued."

**What you can do.**

- Topics: **Pin** or **Unpin**, **Lock** or **Unlock**.
- Threads: **Pin** or **Unpin**, **Lock** or **Unlock**, **Hide** and **Restore**.
- Posts: **Hide** and **Restore**.
- Reports: **Save**, **Hide thread** and **Hide post**.

**Safeguards.** Hiding a thread, post or reported item asks for a reason first, and the reason is saved as the moderator note when none exists. Restoring asks for a plain confirmation. Pin, lock and the other toggles act at once. A section that cannot be loaded shows an error with **Retry** instead of reading as empty.

---

[Back to the manual](README.md) · Previous: [Directory](04-directory.md) · Next: [Commerce](06-commerce.md)
