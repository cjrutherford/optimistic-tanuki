# T04 · Project Nexus

**Local trial passed. Customer deployment remains on hold.** I used the existing Chatham Commercial Builders sample with a fictional Harbor workshop, Warehouse and Private site. No customer records, external notifications, legally binding signatures or live deployment were involved.

## Findings and acceptance

| Area                   | Evidence and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discovery and access   | The portal lists assigned projects by name. The trial created project records directly in PostgreSQL through TypeORM, using the existing Project owner and members fields and the scope `nexus:chatham-builders-nexus`. A member saw only Harbor workshop. An unrelated profile, another tenant and a removed member were denied. A second project owned by the same profile could not be used to patch the first project's milestone, approve its order or fetch its PDF.               |
| Schedule and conflicts | A member updated progress to 25% while the owner's Chrome tab was offline with a 50% draft. The stale save returned 409. The owner reloaded the latest value and deliberately completed the milestone. The current tab keeps an unsaved edit. Closing or refreshing it loses the draft. The screens no longer read project-only IndexedDB snapshots across accounts. There is no background synchronization promise.                                                                     |
| Drawing revisions      | Chrome submitted two generated PDFs under one title with revisions A and B. The service scanned, hashed and encrypted both, preserved both manifest entries and rejected a duplicate. The trial verified the restored bytes of each revision. No subcontractor distribution, insurance override, RFI workflow or sheet viewer was demonstrated.                                                                                                                                          |
| Inspection             | The synthetic PNG passed ClamAV and reappeared on reload. Reposting the same bytes under a new name returned 409. The UI warns that embedded location data can be visible to project participants. No physical GPS or camera was tested.                                                                                                                                                                                                                                                 |
| Change orders          | Chrome drew two signatures on a $120.50 change order. Editing terms clears the pads. The server rejected an identical submission and reuse of the same signature images with a different title. List responses omit signature images. A member could not approve. The owner approved once, downloaded the PDF through Chrome and received the same bytes as the API. Repeat approval failed. Both pads used one test session. Signer identity and independent consent remain unverified. |
| Custody and history    | Eight actor-attributed project journal entries survived recovery. A separate PostgreSQL database and a copy of the encrypted files reproduced both drawings, the photo and the approved PDF. File hashes and storage references matched. Modified encrypted drawing and photo bytes failed authentication. The journal is ordinary project data, without independent tamper evidence.                                                                                                    |
| Interface and claims   | Shared cards, buttons, badges, states, text fields, document drop zones and signature canvases are in use. Schedule, drawing, inspection and order pages passed horizontal overflow checks at 390 × 844. The HAI solutions matrix describes the tested workflow. Local AI is unqualified. No AI service ran or was required.                                                                                                                                                             |

## Verification and reproduction

The [Chatham trial](../../apps/whitebox-project-nexus-e2e/trial/run.ts) serves the production browser build on loopback. The Nest gateway uses the tenant guard with a loopback Chatham mapping, the normal exception filter and a local Nest TCP connection to the Project Planning controller. A test guard supplies random profile identities. The database role is privileged. The trial exercises application-level checks and does not prove production session handling, DNS mapping or least-privilege database isolation.

- The existing Project Planning migration target applied 13 migrations on an empty PostgreSQL 16 database. No new schema changes.
- Production builds passed for Nexus, Gateway and Project Planning. Compose configuration and trial TypeScript checks passed.
- Focused tests passed for Project Planning (17), Gateway (8), Nexus (11) and the HAI solutions matrix (11). Five additional browser checks passed with the API unavailable. The full integrated trial passed separately.
- Shared styles exceeded the old 8 kB component limit. Nexus now follows Field Flow's 8 kB warning and 16 kB error limits. The 665.40 kB initial bundle exceeds its 500 kB warning and remains below the unchanged 1 MB limit. Shared stylesheet warnings remain.

Use a disposable local environment with system Chrome, Docker, repository dependencies, unused container names and no deployment credentials. Run from the repository root. This scanner uses bundled definitions for a synthetic trial only.

```bash
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
docker run --rm -d --name t04-db -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=t04_nexus -p 127.0.0.1::5432 postgres:16-alpine
docker run --rm -d --name t04-scan -e CLAMAV_NO_FRESHCLAMD=true -p 127.0.0.1::3310 clamav/clamav:stable
export POSTGRES_HOST=127.0.0.1 POSTGRES_DB=t04_nexus CLAMAV_HOST=127.0.0.1
export POSTGRES_PORT=$(docker port t04-db 5432 | cut -d: -f2)
export CLAMAV_PORT=$(docker port t04-scan 3310 | cut -d: -f2)
# Wait for PostgreSQL and clamd readiness.
pnpm nx run project-planning:typeorm:migration:run
pnpm nx run whitebox-project-nexus-e2e:chatham-trial
docker stop t04-scan t04-db
```

## Before customer deployment

1. Confirm a real operator and work through authenticated project provisioning, profile enrollment, revocation and tenant host resolution with production-equivalent roles. Review any existing project mappings before assigning Nexus scope. The trial assumes owners make approval decisions and members can submit work. New projects and initial milestones currently need operator setup.
2. Establish who can sign and approve, how to verify both parties independently, and what audit retention is required. Test long and multilingual orders with the target customer. Exact image replay checks cannot establish identity. Protect database signature data and journal records in addition to encrypted files.
3. Provision and back up the storage key separately. Review previously stored PDFs before rollout. PDFs lacking authenticated document context fail closed. Rehearse key recovery, scanner updates, orphan reconciliation, backup restore and access-denied cases on the selected appliance. Verify file sizes against actual proxy and gateway limits.
4. Validate mobile accessibility, touch signing and field connectivity with the operator. Purge any earlier unscoped browser snapshots under an approved device policy. Decide whether field work requires durable, account-bound offline drafts.
5. Keep AI, drawing distribution, sheet-linked photos and automated regulatory review out of release claims until separately demonstrated.
