# Towns

The Towns group is where you look after each town on the platform: its boundary, its communities, its Daylight feed, and the review queues that keep its business directory accurate. Most pages here work on one town at a time, so choose a town first. See [Getting started](01-getting-started.md).

## All towns

![The list of towns, with the current choice marked](images/towns--towns.jpg)

Pick a town to review its boundary, directory queues and communities. The town you pick stays selected while you move between pages.

**What you see.** A search box, "Search towns" (name or region), and a list of towns. The current choice carries a "Selected" tag. While loading it says "Loading towns…". It says "No towns match." for an empty search, or "Towns are unavailable right now." with a **Retry** button if the list could not be read.

**What you can do.** Click a town. It becomes the selected town and opens its overview.

## Town overview

![The overview of one town](images/towns--towns-overview.jpg)

**Needs a town.** The overview shows the town's name and a workspace panel with its state ("Attention" or "Healthy"), a link to its governance route, direct actions, related entities, and links to Social Governance and Forum moderation for that town. If the town cannot be read it says "This town's details are unavailable right now."

**What you can do.** The panel also holds a small case journal:

- "Shared case": enter a "Case title", "Case summary" and "Case owner", then **Create Case**, **Resolve Case** or **Reopen Case**.
- "Operator notes": write a note and choose **Save Note**.
- "Escalation history": **Log Open Escalation** and **Log Resolution**.

**Important: the journal lives in your browser only.** Cases, notes and escalations are saved in the browser you use, not on the server. Other owners do not see them, and they do not follow you to another browser or computer. Use them as personal working notes, not as a shared record.

## Town communities

![The communities of one town, with a search and filters](images/towns--towns-communities.jpg)

Community governance and member records for the selected town, headed "Town communities".

**Needs a town.**

**What you see.** Summary figures, then an entity browser with a search ("Search communities and members") and filters "All entities", "Communities" and "Members". Each card shows its type and a "Needs attention" or "Healthy" badge. Empty results say "No communities or members match the current filters."

**What you can do.** Select a card to see the same panel and browser-only journal as the town overview.

## Communities

![Every community on the platform](images/towns--communities.jpg)

Every community on the platform, across all towns. Deleting one removes it for all of its members. This page does not need a town.

**What you see.** A search box ("Search communities"), a join-policy filter (All Policies, Public, Approval Required, Invite Only), and cards showing the name, description, member count and join policy. "No communities exist yet." or "No communities match." when empty.

**What you can do.**

- **Create community**, or click a card to edit it. The editor has Name, Slug, Description, a Private Community toggle, Join Policy, and the place details: Locality Type, Country Code, Admin Area, City, Population, Latitude, Longitude, Image URL and Timezone. Save with **Create** or **Update**, or **Cancel**.
- **Members** on a card opens the member list (below).
- **Delete** asks you to type the community's name or id, then **Delete community**.

### Managing community members

The "Community members" page has **Add member** (which opens "Invite Member", where you enter a User ID and choose **Invite**) and **Back to community**. It shows the "Current manager", with **Revoke manager**. The table lists User ID, Profile ID, Role, Lifecycle and Joined, and each row has these buttons: **Make Admin**, **Appoint Manager**, **Demote**, **Remove**, **Suspend**, **Reactivate** and **View audit**.

**Remove** asks for a plain confirmation in the console's own dialog ("Remove member"), with no reason field. If the member list cannot be loaded the page shows an error with **Retry**.

## Cities

![City records](images/towns--cities.jpg)

You need community permissions to add or change city records. This page does not need a town.

**What you see.** A search box ("Search cities"), a type filter (All Types, City, Town, Neighborhood, County, Region), and cards with the name, description, population and location.

**What you can do.** **Create city** opens an editor with City Name, Slug, Description, Country Code, Admin Area, City, Population, Latitude, Longitude, Image URL and Timezone. **Delete** on a card asks you to type the name or id, then **Delete city**.

## Daylight

![The Daylight operations page for one town](images/towns--towns-daylight.jpg)

The page title is "Daylight: <town>". Daylight is the civic briefing feed. This page shows pipeline health, officials named in agendas, contributor density and copyright notices for the town. The same screen is available for all towns at Moderation > Daylight notices; see [Moderation](05-moderation.md).

**Needs a town** (on this entry).

**What you see.** Panels appear only if your account holds the matching permission. Owner accounts hold them all. Without any, the page says "This page is for Daylight operators."

- **Pipeline health and backfill**: a table of towns with Last run, Started and Sources needing attention.
- **Officials named in agendas**: candidates with **Accept** and **Reject**.
- **Contributor density**: how many active contributors and reports each town has, and "Where to recruit".
- **Copyright notices**: filtered by Waiting for a decision, Upheld, Declined or All.
- **Source health**: each source's status, last fetch, failures in a row and items and errors in the past seven days.

**What you can do.**

- Pull fresh data and backfill: enter a number of Days and choose **Pull and backfill <town>**, or the every-town version.
- Add an official: **Accept** opens a form with Office, "Source (https page that lists them)", "Government email domains" and "Callback number source (https)". Submit with **Add to the roster**. **Reject** asks "Reject <name>? They will not be suggested again." and has **Yes, reject**.
- Decide a copyright notice with **Uphold and take down**, **Decline** or **Restore after a counter-notice**, giving a "Reason for the decision".
- "Confirm an official's callback": enter Account id, Town slug and "What was said, and the number called", then **Record the callback**.
- "Run now": **Re-review held contributions**, **Compare reports with new records** and **Write quotable material**.
- Source health: **Block** a source or "Block a source by its key" with **Block…**; remove an override; approve or reject source requests. Each of these opens a form with "Reason (kept with the decision)", **Confirm** and **Cancel**.

## Boundary review

![The boundary candidate review for one town](images/towns--towns-boundary-review.jpg)

Compare the proposed Census boundary with an official government source before using it for a town.

**Needs a town.**

**What you see.** A "Not verified" badge, and the town, community type, Census layer, Census identifier, boundary vintage and a source archive checksum. Other states are "Checking the current candidate…", "Candidate unavailable" and "No current candidate".

**What you can do.**

1. Open the official government source and compare the boundary and its identifier.
2. Enter the "Official government source URL".
3. Tick "I checked both the boundary and identifier against this official source and found no ambiguity."
4. Choose **Record verification**. **Refresh candidate** reloads the candidate.

Recording a review does not install a boundary or authorise public release.

The "Boundary lock" controls come next. When the boundary is "Not locked" and verified, write a reason and choose **Lock boundary**. When it is "Locked", **Unlock boundary** removes the lock.

**Safeguards.** Locking asks you to type the town name. Unlocking asks for a reason.

## Directory reviews for a town

The next five pages are queues of business-directory records that automation could not settle. Each one needs a town and shows a count badge in the sidebar. None uses a dialog: each decision is made on an inline form with a required reason or evidence and a checkbox saying you reviewed the item.

### Address review

![The address review queue](images/towns--towns-directory-address-review.jpg)

Review address candidates that automation could not approve safely. Approving records the human decision; publishing is a separate step that still checks the evidence.

**What you see.** Status filter buttons (Needs review, Auto-approved, Approved, Published, Rejected, Revoked, Archived), then candidate cards with the source address and phone, verification results (rights, geocode, evidence), risk flags and the automated reasons. When empty: "No candidates in this status".

**What you can do.** Fill in "Evidence URL" and an optional "Review note", tick "I compared the source record, geocode and evidence.", and choose **Approve**, **Reject** or **Needs info**. **Revoke** appears where it is allowed. **History** shows past decisions and **Load more candidates** shows more.

### Identity review

![The business identity review](images/towns--towns-directory-identity-review.jpg)

Decide the businesses a data refresh could not settle by itself. Merge and split are refused while an owner link is attached.

**What you see.** "Identity health" counters (Unresolved, Absent, Awaiting owner, Carry incomplete, Carried, unbound), then the sections "Carried, unbound", "Unresolved" and "Awaiting owner" (read-only), and "Decide" with the businesses to review. When there is nothing to do it says "Nothing to review".

**What you can do.** For each business, choose **Confirm**, **Retire**, **Merge** or **Split**. Each opens a form with "Reason (required)" and the checkbox "I reviewed this business and its source rows." Merge asks "Merge with" and Split asks "Rows to split out". Submit with the button labelled "Record <action>", or **Cancel**.

### Link review

![The business page link review](images/towns--towns-directory-link-review.jpg)

Compare a directory listing with a business page and independent evidence. Approval makes the connection visible while both remain eligible and public.

**What you see.** An option "Include adult-oriented listings in comparisons", and, after **Compare listing and business page**, the listing and page side by side with an "Evidence URL" field. "No pending link requests for this town." when empty.

**What you can do.** Tick "I compared the listing, business page and evidence." and choose **Approve link** or **Reject link**. **Show more requests** loads more.

### Duplicate review

![The duplicate listing review](images/towns--towns-directory-duplicates.jpg)

The importer hides the weaker listing of a pair it cannot settle. Confirm the duplicate to keep it hidden, or keep the pair separate to bring the listing back. Every decision is audited and can be undone.

**What you see.** Two tabs: "Review queue" and "Merge error sample". The queue has filters for State, Status and Reason, and each pair opens to show the kept listing and the weaker one side by side.

**What you can do.**

- **Confirm duplicate (merge)** keeps the weaker listing hidden.
- **Not a duplicate** brings it back, and needs a "Reason (required)".
- **Swap kept listing** changes which one is kept, then **Confirm swap** or **Cancel**, with a reason.
- **Load more** shows more pairs.
- In "Merge error sample", fill in "Review round", "Sample size (1 to 1000)" and an optional seed, and choose **Draw sample**. Judge each pair with **Same business** or **Different businesses**. The sample reports the wrong-merge rate against its limit.

### Listing reports

![Public reports about listings](images/towns--towns-directory-listing-reports.jpg)

Reports from the public about a listing. Nothing is hidden automatically. Safety and rights requests are listed first. Reporters are anonymous and their contact details are never shown.

**What you see.** Status filters (Open, Received, Under review, Resolved, Declined), and each report with a priority tag, the listing, the reason and any notes. "No reports" when empty.

**What you can do.** **Mark under review** on a received report. **Open suppression** takes you to Listing suppressions for that listing. **Decline** opens a required "Decline note (required)" with **Decline report** and **Cancel**.

### Listing suppressions

![Suppressing and lifting suppression of listings](images/towns--towns-directory-listing-suppressions.jpg)

Hide one listing from every public view. The source record is never changed, and a suppression can be lifted. To correct a listing, suppress it as incorrect details: it is hidden and sent back to address review. Corrected values are not entered here.

**What you see.** A search for the town's listings, an option to suppress by listing id, and a "Suppressions" list with each entry marked "Suppressed" or "Lifted".

**What you can do.**

1. Search for the listing and choose **Suppress** on its row, or use "Suppress by listing id".
2. Choose a reason (rights-request, incorrect-details, closed-business, safety, duplicate or other) and add an optional internal note.
3. Tick "I reviewed this listing and want it hidden from every public view."
4. Choose **Suppress listing**.

To lift one, choose **Lift suppression** on its row, pick a lift reason (resolved, mistaken-suppression or other), tick "I want this listing public again if nothing else hides it.", and confirm. If the listing already has an open suppression you see "Refused: this listing already has an open suppression, or the request conflicts with one already recorded."

---

[Back to the manual](README.md) · Previous: [People and access](02-people-and-access.md) · Next: [Directory](04-directory.md)
