# Full setup dry run and real operator creation — 2026-12-11

Follow-up: the two installer gaps are now [closed locally with a fresh automatic core run](../2026-12-11-installer-gap-closure/README.md). The failed dry-run observations below are retained as historical evidence.

## Outcome

**Not a clean full-installer pass.** A real disposable operator account was created and authenticated successfully, including session restoration through the Owner Console proxy, after manually running the canonical initial permission seed and reapplying owner bootstrap. Two first-install blockers were demonstrated: the wizard's default provider is rejected during artifact generation, and initial owner permissions are unavailable without the seed step.

No application code was changed for this dry run. The current checkout already includes the P01 repairs. Existing cached service images were used, with [image IDs recorded](image-ids.json); this is evidence about those artifacts, not a new production image build or public deployment.

## Environment and isolation

A uniquely named Compose project ran seven core services: fresh Postgres 17, Redis, Authentication, Profile, Permissions, Gateway and Owner Console. Admin API and Setup Console ran as isolated host processes on random test ports. All published service ports were bound to loopback. The project had a new private database volume, generated fixture credentials and its own registry/composition/configuration files. No operational secrets or existing users/databases were copied.

This exercised the core platform bootstrap path, not all optional product applications. The stack was prepared independently to exercise account creation even though the wizard's build phase was blocked. It must not be represented as a successful automatic `deploy-all` installation. No shared/public stack was stopped or restarted.

## Results

| Check                                                                                                    | Result                                                                                                              |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Fresh Authentication migrations                                                                          | 15 migration records; real schema created                                                                           |
| Fresh Profile migrations                                                                                 | 5 migration records; real schema created                                                                            |
| Fresh Permissions migrations                                                                             | 3 migration records; real schema created                                                                            |
| Save configuration and generated fixture secrets through Setup Console                                   | Passed                                                                                                              |
| Installer validation with the wizard's default `provider: local`                                         | Passed                                                                                                              |
| Deployment artifact generation with that same configuration                                              | Failed: compiler rejects `local`                                                                                    |
| Save operator and explicit activation through real Setup/Admin APIs                                      | Created one real email-verified user and global profile; activation marker written; temporary password file removed |
| First Owner Console login without initial permission seeds                                               | Failed with HTTP 403 / owner access required                                                                        |
| Run canonical compiled TypeScript permissions seed against the isolated DB, then reapply owner bootstrap | Passed; real `owner` and `owner_console_owner` assignments present                                                  |
| Login after that manual recovery                                                                         | Passed; session cookie issued                                                                                       |
| Authenticated session restore through Gateway and through Owner Console's proxy                          | Both HTTP 200 with real user/profile identity                                                                       |
| Anonymous session access and anonymous administrative access                                             | Both HTTP 401                                                                                                       |
| Owner Console public shell                                                                               | HTTP 200; this alone is not proof that every administrative module works                                            |

[Initial results](initial-results.json), [manual recovery results](after-manual-seed.json), [database readback](database-readback.json), [access checks](access-results.json).

## Blocker 1 — Default provider passes validation but cannot generate artifacts

The wizard initializes `environment.provider` to `local` in [the onboarding component](../../../../apps/setup-console/src/app/components/bootstrap-onboarding.component.ts). The real `/api/setup/validate` accepted it, but `/api/setup/build` failed with:

> generation failed: invalid provider: must be 'akamai', 'vultr', 'oci', or 'aws'

The supported-provider check is in [the compiler environment model](../../../../tools/admin-env-wizard/internal/domain/environment.go). The configuration remained unchanged for the test; it was not switched to a cloud provider to hide the mismatch. Infrastructure/database/service deployment through the wizard was not accepted beyond this failed build step.

**Required repair:** make local Compose an explicit supported end-to-end option or make the UI require a valid supported provider, with consistent validation and generation behavior. Add a default-config → validate → generate regression using the actual compiler.

## Blocker 2 — Fresh operator bootstrap needs the initial permissions seed

Fresh databases contained no initial owner-role definitions. The first bootstrap returned success and created the account/profile, but only an AssetUser role assignment existed; Owner Console login correctly denied access. Running the repository's canonical compiled `dist/apps/permissions/seed-permissions.js` against only the temporary DB, then calling owner bootstrap again with the same account, produced the expected owner roles and a valid session. No direct SQL role insertion, password reset, or arbitrary permission grant was used.

[SetupService.initDatabases](../../../../apps/setup-console/src/server/setup.service.ts) currently labels and completes its `seed-data` substep without running a seed command. This source observation is consistent with the missing first-install role definitions, but the wizard did not reach that phase in this run because the provider blocker stopped artifact generation. The independently prepared stack intentionally had migrations but no seed before the first operator attempt.

**Required repair:** invoke and verify the required canonical permission seeds before owner bootstrap, and fail bootstrap/activation if required owner-role assignment cannot be established. Add a fresh-database acceptance case that creates an operator and logs in without manual recovery. A success response or completion marker is insufficient if the operator cannot sign in.

## What was not proved

No clean automated deployment through all wizard phases, full wizard-button browser walkthrough, all optional apps, SMTP/provider setup, broad data-owner lifecycle, production permissions review, or production readiness. The post-seed login/API checks are genuine, but manual recovery remains an installer failure for acceptance purposes.

## Cleanup

The disposable Compose project and private volume are removed after evidence capture; its account and role data disappear with the volume. Temporary process/configuration/session files and generated credentials are deleted. Sanitized results and image IDs are retained here. Cleanup confirmation is recorded below.

Cleanup confirmed: [zero remaining test containers/volumes and removed credential state](cleanup.json). Exploratory runtime files and logs were removed after sanitized evidence capture.
