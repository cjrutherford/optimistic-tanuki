# Commerce

The Commerce group runs the store and the work that comes through it: products and catalogs, orders, bookings, resources, leads and hardware quotes. None of these pages needs a town.

The Commerce heading in the sidebar opens and closes the group.

![The Commerce group opened in the sidebar](images/interaction--sidebar-group-expanded.jpg)

Several pages share a strip of tabs for moving between Overview, Products, Catalog, Orders, Appointments, Availability and Resources. Every page shows the same plain-language header, a search box where there is a list, and a message with a **Retry** button if a list fails to load. A failed load is never shown as an empty list or a zero. Deleting and cancelling ask for a confirmation in a dialog on the page, described below.

## Store overview

![The store overview](images/commerce--store-overview.jpg)

The page title is "Store overview". Check appointments, orders to fulfil, subscriptions and catalog readiness here, then open a detail page to act on any of them.

**What you see.**

- Links to Appointments, Orders and Catalog.
- A "Commerce work queue" of orders, appointments and subscriptions that need action.
- Cards: "Pending appointments", "Fulfillment backlog" (with the dollar value waiting), "Catalog readiness" and "Recurring revenue".
- "Work to do first" and an "Exception board". With nothing open it says "No cross-lane commerce exceptions are currently open."
- "Recent donations" and "Subscriptions", each with its own table and an empty message.
- "Commerce backlog": a Lane filter (All backlog, Appointments, Orders, Subscriptions, Catalog) and presets **All work**, **Approval desk**, **Fulfillment focus** and **Catalog blockers**. Each row has a checkbox, its lane and status, and an **Open** link.

**What you can do.**

- Tick backlog rows and use "Bulk appointment action" to Approve or Cancel them, or "Bulk fulfillment status" to set orders to Processing, Completed, Cancelled or Pending. The buttons read "Apply to N selected appointment(s)" and "Apply to N selected order(s)". Cancelling appointments in bulk asks you to type a phrase such as `CANCEL 2 APPOINTMENTS` before it goes ahead. Setting orders to Cancelled asks for a plain confirmation. The other choices apply straight away. Use the search box above the backlog to find a row by title or detail.
- On a subscription, choose **Cancel**. A "Cancel subscription" confirmation asks whether to cancel the subscription and stop billing the customer. Choose **Cancel subscription** to go ahead or close the dialog to keep it.

## Products

![Product management](images/commerce--store-products.jpg)

Create service products here to make them available for business-site catalog curation and storefront publishing.

**What you see.** Counters for Total products, Service products and Active services. Filter buttons **All**, **Service**, **Active Services** and **Inactive**. A table with Name, Type, Price, Stock, Status and Actions. If the filter matches nothing it says so.

**What you can do.**

1. Choose **Add New Product**.
2. Fill in Name, Description, Price, Stock and Type (Service, Physical, Digital, Subscription or Donation). Set the Status (Active or Inactive), the "Workspace catalog" and an Image URL if you have one.
3. Choose **Create**, or **Cancel**.

On a row, **Edit** changes a product and **Delete** removes it. **Delete** opens a "Delete product" confirmation that says customers can no longer buy it and that this cannot be undone. Use the search box and the filter chips to narrow the list.

## Catalog

![The business-site catalog source](images/commerce--store-business-site.jpg)

The page title is "Catalog". Control whether the public business site uses manual offers or the store service catalog, and check the service products before you switch.

**What you see.**

- A "Catalog work queue" of catalog work that is ready to start.
- Counters: "Service products", "Ready for publish" and "Catalog status", with any "Readiness issues".
- "Store service products", each tagged Ready or Attention.

**What you can do.**

- Choose a "Catalog mode": **Manual** (offers come from the business-site configuration) or **Store** (public offers come from active store products of type service). Store mode needs active service products with publish-ready pricing and descriptions.
- In Store mode, pick the "Published Store catalog". This needs a `slug` in the page address, and the page tells you "Open this workspace with a slug query parameter to select a Store catalog." if it is missing.
- Set the "Storefront feature".
- **Refresh**, **Save Catalog Mode**, and a link, **Manage Store Service Products**.

There is no confirmation on this page. **Save Catalog Mode** changes what the public business site shows, so check the readiness counters first.

## Orders

![Order management](images/commerce--store-orders.jpg)

The page title is "Orders". The sidebar badge counts orders awaiting action.

**What you see.** A "Filter by Status" drop-down (All Orders, Pending, Processing, Completed, Cancelled), and a table with Order ID, Date, User ID, Items, Total, Status and Actions.

**What you can do.**

- **View** opens "Order Details": order id, user, date, status, an items table (product, quantity, price, subtotal) and the total. Close it with the **×** button.
- Beside **View**, each row has a status drop-down (pending, processing, completed or cancelled). Choosing a new value updates the order straight away. There is no confirmation or reason, so choose carefully. If the update fails, the page says "Failed to update order status" with the reason.

To move many orders at once, use the bulk fulfilment control on [Store overview](#store-overview).

## Appointments

![Appointment management](images/commerce--store-appointments.jpg)

The page title is "Appointments". The sidebar badge counts appointments pending approval.

**What you see.** A "Filter by Status" drop-down (All, Pending, Approved, Denied, Cancelled, Completed), **Refresh**, and a table with Title, User ID, Start, End, Duration, Status, Total Cost and Actions.

**What you can do.** The buttons on a row depend on its status.

- Pending: **Approve** and **Deny**.
- Approved: **Complete**.
- Pending or approved: **Cancel**.
- Completed (and not a free consultation): **Invoice**.

**Approve** opens "Approve Appointment" with Title, User, "Free Consultation", "Hourly Rate (USD)" and Notes, and the buttons **Approve** and **Cancel**. **Deny** opens "Deny Appointment" with a "Denial Reason". **Invoice** opens "Invoice Generated" showing the invoice number, amount and currency. **Complete** opens a "Complete appointment" confirmation and **Cancel** opens a "Cancel appointment" confirmation. Neither takes a reason, because the appointment cancel call has no reason field.

### Approving a booking

1. Open **Appointments** and filter by Pending.
2. Choose **Approve** on the booking.
3. Tick "Free Consultation" or set the "Hourly Rate (USD)", add notes, and choose **Approve**.
4. If you cannot take it, choose **Deny** instead and write the "Denial Reason".

## Availability

![Availability slots](images/commerce--store-availability.jpg)

The page title is "Availability". These are the weekly slots when bookings can be made.

**What you see.** A table with Day of Week, Start Time, End Time, Hourly Rate, Service Type, Status and Actions.

**What you can do.**

- **Add Availability Slot** opens a form with Day of Week, Start Time, End Time, "Hourly Rate (USD)", Service Type and an Active checkbox. Choose **Create** or **Cancel**.
- **Edit** opens the same form with **Update** and **Cancel**.
- **Delete** opens a "Delete availability slot" confirmation.
- **Refresh** reloads the list.

## Resources

![Resource management](images/commerce--store-resources.jpg)

The page title is "Resources": rooms, equipment and vehicles that can be booked.

**What you see.** Counters for Total resources, Active resources and Inactive resources. Filter buttons **All**, **Room**, **Equipment**, **Vehicle** and **Inactive**. A table with Name, Type, Location, Capacity, Rate, Status and Actions.

**What you can do.**

1. Choose **Add New Resource**.
2. Fill in Name, Type (Room, Equipment, Vehicle or Other), Description, Location, Capacity, "Hourly Rate", Status, Amenities and an Image URL.
3. Choose **Create**, or **Cancel**.

**Edit** changes a resource. **Delete** opens a "Delete resource" confirmation.

## Contacts and leads

![Contacts, the lead inbox](images/commerce--contacts.jpg)

The sidebar calls this page "Leads" and the page title is "Contacts": respond to contact leads, assign owners and track follow-up. The sidebar badge counts new leads.

**What you see.**

- Counters: "Open leads", "Overdue follow-up", "Assigned queue" and "Qualified pipeline".
- A search ("Search leads") and filters for App, Status and Queue (All leads, Unassigned, Assigned, Overdue), plus **Refresh** and **Clear**.
- Presets **All work**, **Assigned queue**, **Stale follow-up** and **Qualified pipeline**.
- A "Lead work queue" of leads that need a reply or follow-up, "Assignment queues" and "Source analytics".
- The "Inbox" table. Select a lead to see its details (email, phone, company, source, subject and message), its follow-up and response times, and an "Interaction timeline". With none selected: "Select a lead to review submission details, apply templates, and manage follow-up."

**What you can do.**

- In "Lead management", set the Status, "Assigned to", "Next follow up" and "Operator notes", then choose **Save changes**. A plain confirmation, "Save lead changes", follows.
- In "Reply", choose a response template, edit the "Email subject" and "Message", choose a "Post-send status", and choose **Send reply**. A plain confirmation, "Send reply", follows.

### Replying to a lead

1. Open **Leads** and select the lead from the inbox.
2. Choose a response template, or write your own message.
3. Check the subject and message, and set "Post-send status", for example Contacted.
4. Choose **Send reply** and confirm.
5. Use **Save changes** to assign the lead and set the next follow-up.

## Business sites

![Business sites](images/commerce--business-sites.jpg)

The page title is "Business sites": the business sites and communities you run, the list the business configurator opens with.

**What you see.** A table with name, type, address name and status (Draft, Live, Suspended or Archived), and a search box. Choose a row to see its shortcuts.

**What you can do.** For a business site, choose **Open catalog** (opens Catalog for that site), Products or Orders. Communities are managed from Towns and People & access. Changing a site's look and first-time site setup are still done in the business configurator.

## Hardware quotes

![Hardware quotes](images/commerce--store-hardware-quotes.jpg)

The page title is "Hardware quotes": issue a 30-day quote from current, verified distributor offers, accept it, then save the proposal as a lead.

**What you see.** The "Live sourcing requirement": only current USD offers that are in stock and come from a live distributor API can be quoted. Structured feed imports are fallback data and cannot be used for firm quotes. Below it are "Search Amazon Business", "Supplier offers" and "Issue firm quote". An ineligible offer shows why. If there are no usable offers it says "No eligible live API offers are available. Configure a distributor API connection and refresh the list."

**What you can do.**

1. Under "Search Amazon Business", enter "Search keywords" and an optional shipping ZIP code, then choose **Search and sync offers**. Matching offers are saved for review.
2. Use **Refresh offers** to reload the supplier offers, and set a quantity on each offer you want.
3. Under "Issue firm quote", choose a tier (Tier 1, 2 or 3) and enter freight, tax, setup hours, support hours and the cloud, SMS and network costs. Offers must be in stock, priced in USD and seen within the last seven days.
4. Choose **Issue 30-day quote**. The quote shows its status, the hardware at cost, the up-front total and "Valid until".
5. When the customer agrees, choose **Accept quote**. This asks "Accept this quote?" and needs a reason.
6. Enter the customer's name, email and phone and choose **Save proposal as a lead**. This asks "Save this proposal as a lead?" and needs a reason.
7. To hand over the system, fill in the deployment details (organisation, contact, image tag and the gateway and socket addresses) and choose **Download customer deployment package**. A plain confirmation, "Generate deployment package?", follows.

The deployment package contains generated credentials, so store it securely.

---

[Back to the manual](README.md) · Previous: [Moderation](05-moderation.md) · Next: [Apps and sites](07-apps-and-sites.md)
