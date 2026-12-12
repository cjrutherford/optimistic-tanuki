# R06C — Open for Business modules and recovery

**Hold public release.** On December 12, 2026, nine distinct Chrome scenarios passed across focused runs against the isolated R06 stack. Both business-site and Business Site Builder produced production builds. This was local qualification with synthetic data.

## What passed

| Area         | Evidence                                                                                                                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact      | A visitor on Steady Hand's 375 px page used accessible field names, Tab from Name to Email and Enter to submit. There was no horizontal overflow. The owner saw one matching inquiry with the message in its notes. North Star's owner saw none. Success requires a lead ID. Delivery means the owner lead inbox. No email was sent or promised.        |
| Blog         | The owner created a real draft. The anonymous catalog excluded it. A publish attempt using another workspace was denied. The correct workspace published it and a separate visitor saw the title and plain text. A second scenario exercised hosted placement, direct entry and editor preview. The browser suite no longer intercepts the catalog API. |
| Store        | Emberline's active print set opened from a product card. No add-to-cart action appeared. Substituting North Star's slug showed the unavailable page. A disabled storefront with a configured catalog skips both landing and detail catalog requests. This covers browsing only.                                                                         |
| Site content | Two tenants rendered distinct SSR and browser content. At 375 and 1440 px the hero heading and body did not overlap. Hiding testimonials removed the quotation. Restoring the saved configuration and reloading as a visitor brought it back and removed the temporary heading.                                                                         |
| Portal       | The existing owner/client scenario passed across bookings, routines and check-ins. See also [R06A](../2026-12-12-open-for-business-lifecycle/README.md) and [R06B](../2026-12-12-open-for-business-integrity/README.md).                                                                                                                                |
| Builder      | Focused tests covered wizard state including invalid browser storage, authentication guard and product authoring. There was no standalone Builder browser run.                                                                                                                                                                                          |

## Recovery drill

With writes paused, streamed a custom-format pg_dump of ot_store into pg_restore with --exit-on-error against a newly created database in the disposable cluster. Compared all columns of all ten trainer_site_configs rows. Both results were 10 and `3b4128d8877c5cb7d970f74f54df74fc7232131b7b082287bd0f0b7297696c26`. No dump was retained.

```sql
SELECT count(*),
       encode(sha256(convert_to(string_agg(to_jsonb(t)::text, '' ORDER BY id), 'UTF8')), 'hex')
FROM trainer_site_configs t;
```

This verifies database recovery of site configuration. Rehearse coordinated recovery of media, identity, workspace, lead and blog records on staging before launch.

## Verification and rollout

Use a disposable, migrated, seeded stack with the business-site gateway composition. Apply the updated permissions seed before publishing. Both seed formats add business-site blog.post.publish to business_site_owner. The browser stack received the permission via local SQL. A separate PostgreSQL run against temporary tables with the shell seed's partial index applied the business permission and role statements twice. The second pass inserted zero rows and the publish grant belonged only to the owner.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx build business-site --configuration=production
pnpm nx build business-configurator --configuration=production
SKIP_SETUP=true pnpm nx run business-site-e2e:e2e --grep='keeps the public hero|keeps public storefront|mobile contact|configured blog|Blog preview|serves seeded sample|reflects owner site-config|supports client and owner' --reporter=list
```

Nx tests passed for data access (106), permissions (155 with seven skipped), Builder (47), rights contracts (17), landing page (48) and product detail (5). Lint passed with warnings for permissions, data access, public UI and browser tests before the last storefront edits. Builds emitted existing warnings.

## Open release criteria

- **Account rights are unsupported.** The [export test](../../../../libs/models/src/lib/libs/account-export/account-export-release-coverage.spec.ts) explicitly rejects business-site and the [deletion contract](../../../../libs/models/src/lib/libs/account-deletion/account-deletion.contract.ts) excludes it. No deletion was attempted. Before expanding either scope, define transfer or closure for a sole owner and retention rules for bookings and client notes. Register handlers for identity, workspace, configuration, media, posts, leads, appointments and tasks. Prove owner and client exports exclude unrelated records, revoke sessions on closure, repeat deletion safely and verify surviving tenants and retained records independently.
- Keep invoices and paid checkout outside the qualified release. Require C01 settlement and refund evidence before enabling payments. Verify a full Builder-to-site publish on staging.
- Keyboard and layout checks cover selected paths. Screen-reader review, contrast and keyboard coverage of the complete setup and booking journeys remain open.
