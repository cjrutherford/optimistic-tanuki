# Directory

The Directory group looks after the business directory as a whole: where its data comes from, how listings are categorised, what the data sources allow you to show, and the switches that pause background work. These pages do not need a town. Where a page has a town field, it is optional and you type a town id yourself.

Most of these pages are about records and requests. Starting or resuming work from here often only records a request, and the page says so. The per-town review queues (addresses, identities, links, duplicates, reports and suppressions) are in [Towns](03-towns.md).

## Acquisition runs

![The acquisition runs page](images/directory--directory-runs.jpg)

The worker records progress per town and source. AllThePlaces can import towns with verified boundaries even when Overture is unavailable. Both use the approved roster and respect the acquisition pause. The sidebar badge counts failed runs.

The worker checks the Overture catalog on startup and hourly by default. It tries the newest release on up to three eligible towns before switching. A changed license declaration, empty trial or failed quality check holds the release for review. Check the candidate reason before retrying. If metadata is temporarily unreachable the next scheduled check tries again. Existing listings remain available while a replacement is being checked.

A later Overture import can overlap an earlier AllThePlaces listing. The duplicate review queue records which listing was hidden. Use **Keep separate** when the businesses are distinct.

**What you see.**

- "Provider budget": the budget period, what is reserved, the ceiling, what has been used and what remains, and whether "Acquisition is authorised" or "Acquisition is not authorised".
- "Overture release": the active release and its candidates, with rights check, held reason and last error.
- A list of runs with a status filter and an **Open** button on each row. With none it says "No runs yet".
- For a run you open: units finished, "Progress by unit", a "Quality scorecard", "Operator history", and a command you can copy and run locally.

**What you can do.**

- **Import history** adds past town scans and census progress as read-only history. It asks for a reason, and is safe to repeat.
- "Run a town now": enter the town id and a reason, choose **Run this town now**, then type RUN in the confirmation window.
- For a held Overture candidate: give a reason, choose **Retry canaries** or **Reject release**, then type RETRY or REJECT in the confirmation window.
- On a run: give a reason, then **Resume** or **Cancel run**. Each asks you to type RESUME or CANCEL in a confirmation window. **Close** and **Copy command** need no confirmation. On a unit: **Retry**, which asks you to type RETRY.

**Note.** **Resume** and **Retry** only record a request. They do not start work. The page shows the command to run on the server.

## Taxonomy cases

![Taxonomy cases](images/directory--directory-taxonomy.jpg)

A case corrects the category of one listing. An assignment is an override: it outranks the mapping and stays in place when the same business is rescanned. Every decision is audited and can be undone. The adult category cannot be assigned here.

**What you see.** A "Raise a case" form and a list with a status filter (Open, Deferred, Assigned, Rejected, Dismissed, All). Empty: "No cases in this status". A link, **Reclassification runs**, goes to the next page.

**What you can do.**

1. In "Raise a case", enter the town id, the listing id (a business id or listing id) and a reason, then choose **Raise case**.
2. On a case, choose a category (and an optional place type), give a reason, and choose **Assign category**.
3. Other buttons, shown only when allowed: **Reject**, **Defer**, **Dismiss** and **Reopen**. **Load more cases** shows more.

## Taxonomy runs

![Reclassification runs](images/directory--directory-taxonomy-runs.jpg)

The page title is "Taxonomy runs". A run applies a mapping version to stored listings. Always start with a dry run: it shows every category change and writes nothing. An apply names the plan of a completed dry run, needs a typed confirmation, and stops with no changes if the data has moved since the plan. A completed apply can be rolled back, and rows an operator has changed by hand since are left alone. The sidebar badge counts failed taxonomy runs.

**What you see.** "Mapping version" with the installed versions, "New dry run", and the list of runs, each marked Dry run or Apply, with status, plan hash and "Planned changes" (From, To, Listings, Examples). With none: "No runs yet".

**What you can do.**

1. Under "Mapping version", **Install** or **Install and activate** a version, or **Activate** or **Deactivate** an installed one.
2. In "New dry run", choose "One town" or "Every town", give a reason, and choose **Start dry run**.
3. Review the planned changes.
4. Choose **Apply this plan** and confirm with a reason.
5. If needed later, **Roll back** (you type a word to confirm, with a reason) or **Cancel run**.

## Suspended bindings

![Reviewed bindings that were suspended](images/directory--directory-suspended-bindings.jpg)

Reviewed bindings are suspended when their source stops matching. Revalidate one to check it against its source again.

**What you see.** A "Filter by town" form (a town id, or "All towns") and rows, each with a "Town boundary" link. The sidebar badge counts suspended bindings.

**What you can do.** Choose **Revalidate** on a row. **Load more** shows more rows.

## Directory jobs

![Directory jobs](images/directory--directory-jobs.jpg)

Re-normalise stored listings against the current rules. A dry run reports what would change and writes nothing.

**What you see.** A form with an optional town id, a "Dry run (writes nothing)" checkbox and a reason, then the status of the last job: scans, rows scanned, rows that would update or did update, and any error.

**What you can do.** Choose **Start dry run**, or untick the box and choose **Start real run**. A real run needs a reason ("A real run needs a reason." appears if you leave it out) and asks you to type RENORMALIZE, then **Start re-normalize**.

**Note.** Job state survives a restart of the directory service. A pass that was running when the service restarted shows **Interrupted by a restart** and is never resumed; start a new pass. Every start and finish is audited.

## Rights

![Rights cases](images/directory--directory-rights.jpg)

The page title is "Rights". Each case is one thing a data source's terms may or may not allow the platform to show. A decision here never grants public display. It excludes a field, records that the terms were read, or notes that the case needs more information. Every decision is audited and can be undone, except a withdrawal, which is permanent.

**What you see.** A "Release id" field, **Sync cases from release**, and a status filter (Needs review, Excluded, Resolved, Withdrawn, All). Each case opens to show its details. A link, **Withdrawals**, goes to that page.

**What you can do.** On a case, give a "Reason (required)" and choose **Exclude field**, **Confirm terms read** (which also asks for the terms URL and a checksum of the terms text), **Defer** or **Reopen**. **Load more cases** shows more. For a case that covers a whole record, the page explains that the terms cannot be confirmed field by field, so defer it or exclude the fields it covers.

## Withdrawals

![Withdrawals](images/directory--directory-withdrawals.jpg)

Withdrawal removes data from public display and then deletes it. It is permanent: withdrawn data is not restored and there is no undo. A request is recorded at once, and a background worker does the removal and carries on if interrupted.

**What you can do.** Under "New withdrawal":

1. Choose what to withdraw: **One row**, **A whole scan** or **A policy**, and enter the target in the form the page shows.
2. Write the reason ("Who asked, and how was it verified?"). You can link a rights case.
3. Type WITHDRAW to confirm this cannot be undone.
4. Choose **Withdraw permanently**.

## Exports

![Exports](images/directory--directory-exports.jpg)

An export carries only the rows and fields the source licences allow to leave. Public display approval does not allow export, and a release needs its own export grant. Files are prepared in the background and expire after about a day.

**What you can do.** Under "Request an export", enter a release id and, optionally, a community id, then choose **Request export**. In the list of jobs, use **Refresh**, **Download** when a file is ready, or **Retry**. The back link on this page is labelled "Dashboard".

## Controls and metrics

![Directory health and the switches that pause background work](images/directory--directory-operations.jpg)

The page title is "Controls & metrics": the health of the directory and the switches that pause its background work. Withdrawals cannot be paused, because a withdrawal always runs to completion.

**What you see.** "Operating controls", each with a reason and when it was last updated, and panels for infrastructure (database, migrations, export storage), towns, queues, freshness, publication, policies, spend and the Overture release. A panel whose source failed shows "Unavailable". If nothing loads: "Operations data could not be loaded. Try refreshing."

**What you can do.** **Refresh** reloads. **Pause** on a control asks for a reason (up to 500 characters), and **Resume** turns it back on.

---

[Back to the manual](README.md) · Previous: [Towns](03-towns.md) · Next: [Moderation](05-moderation.md)
