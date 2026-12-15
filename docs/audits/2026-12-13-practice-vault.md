# T03 · Practice Vault

**Coastal Title & Escrow Group passed the synthetic local escrow trial. Production use remains blocked.** No real customer, document, authenticator enrollment, bank account, payment, notification or deployment was involved. The workflow shows instructions only. It never initiates a transfer.

## What passed

| Step         | Observed result                                                                                                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invitation   | Staff issued a signed invitation for one account and document. Another customer, an expired invitation, a revoked link and a consumed link failed. Another practice could not revoke it.                                                                                                                                                                    |
| Intake       | Real ClamAV refused the standard EICAR test file. The assigned customer then uploaded clean synthetic text in Chrome at 390 × 844. The receipt followed storage and ledger confirmation. A clean scan no longer sets the compliance flag.                                                                                                                   |
| Preservation | Staff recorded a hold against the authenticated document through the API. The customer and other practice could not record it. A second invitation could not overwrite the same document ID. Every archive is insert-only through the service, including those without a hold.                                                                              |
| Retrieval    | The customer and another practice were denied. Staff downloaded the original from the ledger in Chrome. Both the browser file and API response matched the uploaded bytes. The ledger reports the actual event type.                                                                                                                                        |
| Escrow       | Staff registered synthetic instructions. Replacing the account under the same reference returned 409. The wrong account and a wrong code failed. The customer revealed the original account with an authenticator code and manually relocked it. Reusing the link or the same code with another link failed. Caller-selected SMS destinations are disabled. |
| Audit        | Staff exported JSON with upload, download, hold, registration and reveal events. Chain verification passed. The trial checked that the invitation, enrollment secret and original text were absent from the export.                                                                                                                                         |
| Recovery     | A PostgreSQL dump was restored into a separate database. The chain verified and the hold ID survived. The restored original matched byte for byte and a wrong archive key failed. A second synthetic escrow enrollment verified against the restored database and returned both original numbers.                                                           |

The [trial](../../apps/whitebox-practice-vault-e2e/trial/run.ts) runs the built web app and Nest gateway on loopback. It uses real Finance and Compliance Audit services, PostgreSQL 16 and ClamAV. Random test identities and permission guards simulate sessions. In-process adapters replace service transport and tenant directory lookup. Both services share one disposable database and a privileged test database role. These checks do not establish production authentication, row-level isolation, broker behavior or cross-database recovery.

## Verification

- Finance and Compliance Audit applied 12 and 2 migrations respectively to the disposable database. No schema change was required.
- Builds passed for Practice Vault, Gateway, Finance and Compliance Audit. Trial TypeScript and Compose configuration checks passed.
- Focused tests passed for Gateway vault (43), Finance token and escrow (26), archive (22), audit ledger (45) and web app (46).
- Six browser checks passed without a backend. Three live credential tests were skipped. The separate Coastal trial passed with synthetic data.
- PostgreSQL client emitted a concurrent-query deprecation warning during the trial. Trace and remove that usage before upgrading the client.

## Local reproduction

Use a disposable host with Docker, system Chrome and repository dependencies installed. Use unused container names. Run from the repository root in a clean shell without deployment credentials. The scanner uses its bundled definitions for this isolated fixture only.

```bash
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
docker run --rm -d --name t03-local -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=t03_vault -p 127.0.0.1::5432 postgres:16-alpine
docker run --rm -d --name t03-scanner -e CLAMAV_NO_FRESHCLAMD=true -p 127.0.0.1::3310 clamav/clamav:stable
export POSTGRES_HOST=127.0.0.1 POSTGRES_DB=t03_vault POSTGRES_USER=postgres CLAMAV_HOST=127.0.0.1
export POSTGRES_PORT=$(docker port t03-local 5432 | cut -d: -f2)
export CLAMAV_PORT=$(docker port t03-scanner 3310 | cut -d: -f2)
# Wait for PostgreSQL and clamd to be ready.
pnpm nx run finance:typeorm:migration:run
pnpm nx run compliance-audit:typeorm:migration:run
pnpm nx run whitebox-practice-vault-e2e:coastal-trial
docker stop t03-scanner t03-local
```

## Before a customer launch

1. Prove real customer sign-in, staff permissions, practice host mapping, cross-tenant denial and restricted database roles through separate deployed services. Staff issuance and enrollment still use the API. Protect invitation URLs from logs, history and referrers. Replace old unbound links.
2. Provision independent Finance signing and escrow secrets and a separate 64-hex-character VAULT_DOCUMENT_KEY for Compliance Audit. Back up keys separately and rehearse rotation and recovery. New archive envelopes protect original bytes and extracted text. File metadata, bank names, beneficiaries and audit records can remain visible. Protect the entire backup and exports. Inventory legacy text-only rows before upgrading. They fail closed and missing originals require recollection.
3. Define operator recovery for partial failures. Consumption precedes storage and audit. A failed write can require reissue and a failed audit append can leave a stored document without its receipt. Reconcile before retrying. Exercise production file sizes, formats, scanner updates and outages.
4. Approve retention, hold authority, release, deletion and backup procedures. The hold event records a preservation request. There is no release or purge workflow, independent immutable storage or administrator-proof enforcement.
5. Rehearse identity-checked authenticator delivery, recovery, independent callback, dual approval of changed instructions and retirement of superseded references. Verify automatic relocking and background transitions on actual devices. Keep live escrow closed pending separate operational and compliance review.
