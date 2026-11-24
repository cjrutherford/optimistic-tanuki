# Apps and sites

The Apps & sites group controls which apps exist, how each site is configured, how it looks, and which tenants use the platform. Changes here can reach the public, so most of them are published as a release with notes, and can be rolled back. None of these pages needs a town.

## Registry

![The application registry](images/apps--registry.jpg)

The page title is "Application registry": apps, navigation links and published releases.

**What you see.**

- A line comparing the database with the deployed registry file, for example "YAML and database are in sync (published v3)". When they differ it lists what is different in the database, only in the database, only in the YAML, and whether there are saved draft changes not yet published.
- "Releases": the status, and cards for Validation ("Ready" or "Attention needed"), Public apps and Links. Validation errors are listed. Published versions appear with their notes and **Roll back**.
- "Apps", one card per app, each with a **Remove** button, and the navigation links.

**What you can do.**

- **Refresh** reloads. **Export YAML** shows a "YAML export" with **Download diff**.
- **Add App** adds an app card.
- Write "Release notes" and a "Change summary", then **Save apps draft** and **Save links draft** to keep work in progress without publishing it.
- **Publish registry** makes the draft live.
- **Roll back** returns to an earlier published version.

**Safeguards.**

- Remove app: type the app id (or its name if it has no id), then **Remove app**.
- Remove link: a plain confirmation, **Remove link**.
- Save apps draft and Save links draft: a plain confirmation, **Save draft**.
- Publish registry: a reason, then **Publish**.
- Roll back to version N: a reason, then **Roll back**.

### Publishing a registry change

1. Make your edits to the apps and links.
2. Choose **Save apps draft** and **Save links draft**.
3. Check that Validation reads "Ready" and read any errors it lists.
4. Write the "Release notes" and "Change summary".
5. Choose **Publish registry** and give a reason.
6. If it goes wrong, choose **Roll back** on the previous version.

## App configs

![The list of application configurations](images/apps--app-config.jpg)

The page title is "App configs". Each card is one site or app configuration. The sidebar badge counts configurations that are not active ("Draft app configurations").

**What you see.** Cards showing the name, a release status such as Published, Changes Pending or Draft, a description, the domain, the number of sections and routes, and the published version. A "Preview site" link appears where a preview exists, with feature chips such as Social and Blogging. If there are none, the page says "No Configurations Yet".

**What you can do.** **Create config** starts a new one. Each card has three icon buttons, titled Edit, Duplicate and Delete. Delete asks for a confirmation in the console's own dialog before it removes the configuration. If the list cannot be loaded the page shows an error with **Retry**, not an empty list.

## Config designer

![The application configuration designer in guided mode](images/apps--app-config-designer.jpg)

The page title is "Config designer". It has two modes, chosen with the toggle at the top: **Guided Setup**, which walks you through one group of decisions at a time, and **Studio**, a free-form workspace.

**What you see.**

- **Cancel**, **Save Draft** and **Publish** buttons.
- "Release Management": the release status, "Release notes" and "Change summary", and "Release History" with a **Rollback** button on each revision.
- Tabs: General, Sections, Features and Design. In guided mode a stepper moves through them with **Back** and **Next**.
- An "Unsaved changes" flag when you have edits not saved. If someone else has saved a newer version, a **Reload latest** button appears.

**What you can do.**

- General: "Configuration Name", Description, Domain and an "Active Configuration" checkbox.
- Sections: **Add Section**, and on each section hide or show, edit and delete.
- Features: switch features on and off, such as Social, Tasks and Blogging.
- Write release notes and a change summary, then **Publish**, or keep a draft with **Save Draft**.

**Safeguards.** Deleting a section, and leaving the page with unsaved changes, each ask for a confirmation in the console's own dialog ("Delete section" and "Leave without saving"). Leaving stays blocked until you answer.

The Design tab's fields and the section editors are not described in this manual. Open the tab in your console to see them.

## Themes

![Theme management](images/apps--theme.jpg)

The page title is "Themes": persist theme settings for platform-controlled applications through the app configuration service.

**What you see.** A "Configuration target" drop-down with the chosen configuration's name, domain and status. "Release Management" with release notes, a change summary and release history with **Roll back**. The persisted theme fields: theme mode, personality, primary, secondary, background and text colours, font family and custom CSS, with a "Live preview" showing sample buttons. If there are no configurations, the page says "No app configurations found".

**What you can do.** Choose the target, edit the fields, and use **Save draft** or **Publish theme**. **Reset** discards your edits. If someone else has saved a newer version, **Reload latest theme configuration** appears. **Roll back** returns to a previous theme revision.

**Publish theme** and **Roll back** each ask for a plain confirmation first. Saving a draft does not. If the configurations cannot be loaded the page shows an error with **Retry**. Colours come from the theme values you enter here. A personality changes how the theme is applied, not which colours it uses.

## Tenants

![Tenant management](images/apps--tenants.jpg)

The page title is "Tenants". Set up client tenants, hardware tiers and trade service catalogs. Your changes reach the live sites right away.

**What you see.** A filter by vertical (All verticals, Trade and field, CPA and tax, Legal and title, Commercial builders), and "Registered tenants" with each tenant's trade category, hardware tier, business name, deposit and number of services.

**What you can do.**

- **Activate brand** on a tenant.
- Select a tenant to open "Configure <business name>", then edit:
  - Business identity: business name, trade category, phone, email and service area.
  - Commercial terms and hardware: booking deposit, local tax rate, appliance tier (Tier 1 Mini-PC, Tier 2 Tower or Tier 3 Rackmount) and appliance name.
  - Trade service offerings: **Add service**, and per service a name, base price, duration and description, with a **Delete** button.
- **Save tenant configuration**.

There is no confirmation on this page, and saving changes live site configuration. In the picture the form fields appear dark and their text is hard to read.

---

[Back to the manual](README.md) · Previous: [Commerce](06-commerce.md) · Next: [System](08-system.md)
