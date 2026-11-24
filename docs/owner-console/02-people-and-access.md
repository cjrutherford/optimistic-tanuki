# People and access

The People & access group decides who can do what. All five pages are global: none of them needs a town. Changes here reach every user who holds the role, permission or app scope you edit, so the console asks for a reason or a typed confirmation on the serious ones.

How the pieces fit together:

- A **permission** is one thing that can be done, such as managing users.
- A **role** is a named bundle of permissions.
- A **user** holds roles.
- An **app scope** partitions roles and permissions by application, so a role can apply to one app only.

## Users

![The Users page listing profiles with a Manage roles button on each row](images/people--users.jpg)

Find profiles and manage the roles they hold.

**What you see.**

- A search box, "Search users", that matches name, user ID or bio.
- A table with a checkbox, Name, User ID, Bio and Roles. Each row has a **Manage roles** button.
- "No users match." when a search finds nothing.

**What you can do.**

- Open **Manage roles** for one person to assign or remove a role. See the walkthrough below.
- Change roles for several people at once using the "Change roles for several users" section. Tick the people, choose the operation ("Assign role" or "Remove role"), choose the role, optionally enter a Target ID (for a role scoped to one target, such as a community), then use the buttons:
  - **Trace access** opens the access checker for exactly one selected person.
  - **Preview impact** shows who would gain or lose the role, who is unchanged, and the permission impact, before anything is written.
  - The execute button, labelled for the operation you chose, applies the change.
- After a bulk change, "Last change" shows what was done, and there is a button to revert it plus a "Role change history".

**Safeguards.** Assigning or removing a single role asks for a reason. A bulk change and its rollback each ask you to type the role name. Note that the reason for removing a role is asked for but is not recorded, because the role service does not take one.

### Managing one person's roles

![The Manage roles dialog showing assigned and available roles](images/interaction--users-manage-roles.jpg)

The dialog lists "Assigned roles", each with a **Remove** button, and "Available roles", each with an **Assign** button. If there is nothing to show it says "No role assignments found for this user." or "No additional roles are available to assign."

![The confirmation shown when assigning a role](images/interaction--users-assign-role-confirm.jpg)

Choosing **Assign** opens a confirmation titled "Assign <role>" with a required reason and the button **Assign role**. Choosing **Remove** opens a similar confirmation with **Remove role**.

### Granting someone owner access

Use this once at least one owner exists. If you are setting up the first owner, see [Getting started](01-getting-started.md).

1. Ask the person to create an account and sign in once, so a profile exists for them.
2. Open **Users** and search for them by name, user ID or bio.
3. Choose **Manage roles** on their row.
4. Under "Available roles", find the owner role and choose **Assign**.
5. Write the reason, for example who asked and why, and choose **Assign role**.
6. Ask the person to sign out and sign in again. If they land on the no-access page, check that the role you assigned is one of the owner roles listed in [Getting started](01-getting-started.md), and that it applies to the `owner-console` application.
7. Optionally, open the [access checker](#access-checker) for that person to confirm the role appears under "Assigned Roles".

To take access away, repeat steps 2 to 3 and choose **Remove** beside the role.

### What each owner permission shows

An owner role lists the permissions it holds, and the console hides pages the role does not cover. The server checks the same permissions on every request, so hiding a page never replaces that check. A role sent without a permission list is treated as holding everything.

| Pages                                                                                                                                                                                                                                                                  | Permission needed                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Home, Towns overview and communities, Communities, Cities, Registry, App configs, Config designer, Themes, Tenants, Store overview, Products, Catalog, Availability, Resources, Leads, Social and Forum moderation, Service health, Deployments, Security, Performance | None beyond an owner role                            |
| Users                                                                                                                                                                                                                                                                  | `users.read`                                         |
| Roles, Permissions, Access checker                                                                                                                                                                                                                                     | `roles.read`, `permissions.read`, `permissions.read` |
| App access                                                                                                                                                                                                                                                             | `appscopes.read`                                     |
| Daylight (town)                                                                                                                                                                                                                                                        | `town.configure`                                     |
| Boundary, address, identity, link, duplicate, listing report and suppression reviews                                                                                                                                                                                   | `directory.review`                                   |
| Acquisition runs, Taxonomy cases and runs, Suspended bindings, Directory jobs, Controls and metrics                                                                                                                                                                    | `directory.operate`                                  |
| Rights, Withdrawals                                                                                                                                                                                                                                                    | `directory.rights`                                   |
| Exports                                                                                                                                                                                                                                                                | `directory.export`                                   |
| Moderation queue, Daylight notices                                                                                                                                                                                                                                     | `takedown.manage`                                    |
| Orders                                                                                                                                                                                                                                                                 | `store.order.view`                                   |
| Appointments                                                                                                                                                                                                                                                           | `store.appointment.view`                             |
| Hardware quotes                                                                                                                                                                                                                                                        | `hardware.operate`                                   |
| Video processing                                                                                                                                                                                                                                                       | `videos.video.update`                                |

A group with no visible pages disappears from the sidebar and the search palette. Opening a hidden page by its address shows a "You don't have access to ..." page that names the missing permission.

## Roles

![The Roles page with a table of roles](images/people--roles.jpg)

Define roles and the permissions they grant. Changes reach every user who holds the role.

**What you see.** A search box, "Search roles", and a table with Name, Description, App scope ("N/A" if none) and Actions. "No roles match." appears when nothing fits.

**What you can do.**

- **Create role** opens an editor with "Role Name", "Description" and "App Scope ID" (you can choose from the app scopes).
- **Edit** and **Delete** are on each row.
- In the editor, "Who this affects" shows how many profiles hold the role. **See who holds this role** opens the access checker.
- "Role Permissions" lists "Assigned" permissions (each with **Remove**) and "Available" ones (each with **Add**). A new role must be saved first. The editor says "Save the role first, then reopen it in edit mode to manage permissions."

**Safeguards.** Adding or removing a permission and saving changes each ask for a reason. Creating a role asks for a plain confirmation. Deleting a role asks you to type its name.

## Permissions

![The Permissions page](images/people--permissions.jpg)

Permissions are what roles grant. Changing or deleting one changes access for every role and user that holds it.

**What you see.** A table with Name, Description, Resource, Action, App Scope, Target ID and Actions. If none exist it says "No permissions exist yet."

**What you can do.** **Create permission**, and **Edit** or **Delete** on a row. The dialog asks for "Permission Name", "Description", "Resource", "Action" and an optional "Target ID", and shows a preview before you save.

**Safeguards.** Creating asks for a plain confirmation, saving changes asks for a reason, and deleting asks you to type the permission name.

## App access

![The App access page, titled App scopes](images/people--app-scopes.jpg)

The sidebar calls this page "App access" and the page itself is titled "App scopes". App scopes partition roles and permissions by application. Changing one can affect every permission, role and user that depends on it.

**What you see.** A table with Name, Description, Status (an Active or Inactive badge), Permissions and Actions.

**What you can do.** **Create app scope**, and **Edit** or **Delete** on a row. The dialog has "App Scope Name", "Description", an "Active" checkbox and a preview of related permissions.

**Safeguards.** Creating asks for a plain confirmation, saving changes asks for a reason, and deleting asks you to type the app scope name.

## Access checker

![The Permissions Inspector, also called the access checker](images/people--permissions-inspector.jpg)

The sidebar calls this page "Access checker". The page heading reads "Permissions Inspector". It shows what a person can actually do, and why. It is read-only and asks for no confirmation.

**What you see.** A "Select User Profile" drop-down, and two buttons: **Inspect All Profiles** and **Find Unused Permissions & Roles**. For a chosen profile it shows "Profile Information", "Assigned Roles", "Effective Permissions" and "Allowed Routes". The overview grid lists every profile with its roles, permission count and route count. The unused grid lists permissions and roles that nothing uses.

If you arrived from Users or Roles, a "Trace Context" box shows where you came from.

**What you can do.** Pick a profile to see its detail, or run either of the two reports. Use it before and after a role change to confirm the result.

---

[Back to the manual](README.md) · Previous: [Getting started](01-getting-started.md) · Next: [Towns](03-towns.md)
