# Configurable Client workspace routing

Use the published configuration ID when sharing an experience. The client resolves the configuration in the browser after the app shell loads. The web server must serve the shell on direct requests to nested routes and forward API requests to Gateway.

| Route                                              | Purpose                                                                                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `/config/:configId`                                | Opens a published experience by ID through `GET /api/app-config/apps/:configId`. A valid membership is required for restricted releases. |
| `/app/:appName?workspaceSlug=:slug`                | Loads a protected configuration by name for a signed-in user with workspace access.                                                      |
| `/owner/workspace/:workspaceSlug`                  | Shows the owner desk, release history, publication and restore actions.                                                                  |
| `/owner/workspace/:workspaceSlug/config/:configId` | Edits a draft. Saving a draft leaves the published release unchanged.                                                                    |
| `/`                                                | Resolves the published domain on a nonlocal host. Otherwise opens discovery.                                                             |

## Domains and missing configurations

Configure DNS, TLS and Gateway routing for the published domain. Publish the domain change before expecting it to resolve publicly. The previous public snapshot remains in effect while the owner edits a draft. A rollback publishes a new version using an earlier snapshot.

The client skips domain lookup for localhost, 127.0.0.1 and hosts ending in `.localhost`. On these hosts, or after a domain lookup returns 404, `?appName=example&workspaceSlug=example` requests the protected workspace configuration. Without a name, an unassigned domain leads to discovery. A missing explicit configuration ID displays an unavailable experience. There is no automatic demo tenant.

## Media and tenant changes

Use public image URLs for landing sections. Managed asset references lack a verified workspace binding. Replace them before publishing or restoring a release. A legacy release containing blocked references is unavailable to visitors until corrected and republished.

Navigating between configurations clears the previous configuration and tenant overrides. Protected content is cleared when the client observes session expiry or sign-out.

## Local acceptance

With Docker, system Chrome and workspace dependencies installed, run the following from the repository root.

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true pnpm nx run configurable-client-e2e:workspace-trial
```

The trial builds the client, starts a disposable PostgreSQL instance and runs the Workspace and App Configurator migrations in separate databases. Chrome uses a test session and intercepted HTTP requests backed by the real services. See the [S01 evidence](../../docs/audits/2026-12-14-configurable-client.md) for coverage and limits.
