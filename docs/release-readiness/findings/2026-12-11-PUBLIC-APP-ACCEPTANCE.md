# 2026-12-11 public application reconciliation and Daylight repair

Scope: R02 Optimistic Tanuki (`client-interface`), R03 Towne Square (`local-hub`) and the operator-requested Nashville/Tifton Daylight investigation. R01 Forge of Will is recorded in the same batch evidence but is outside the OT/TS release denominator.

[Evidence, commands, screenshots, deployed observations and limits](../../audits/evidence/2026-12-11-public-app-acceptance/README.md).

## Findings and dispositions

- **COMPLETE locally:** shared SSR revalidation policy for stable HTML/assets/manifests, `no-store` dynamic documents/session redirects, with immutable caching retained for hashed assets. Three production builds and fourteen built HTTP checks pass. Production is unchanged.
- **VERIFY — X02 subset observed:** read-only tanuki-central image IDs and OCI revision labels identify `c221c72c88c60edbff48bb25f484245d7794f7d2`. The OT probe matches 87 same-origin files, with two external critical resources unchecked. TS matches 97 files with no unchecked critical resources. This is partial deployment evidence, not full X02 acceptance or signed source attestation.
- **COMPLETE locally — RR-07 bounded repair:** mentions-only news may not bypass geographic matching solely because its source belongs to the edition. Production item 25610 concerned Albany, did not mention Tifton, but was admitted for source ownership. The matching regression passes. Published historical briefings and existing inclusion decisions remain unchanged.
- **COMPLETE locally — RR-07 discovery UI:** homepage badges/links use actual publication data, including exact-slug nonpilot towns. Town and publication lists use distance when browser location is granted or explicitly requested. Denial and directory failure preserve manual town search. Eight desktop/mobile light/dark fixture-backed browser checks pass; this is client acceptance, not real source ingestion/generation acceptance.
- **VERIFY — Nashville sourcing remains open:** the deployed locality has no adopted sources or briefing. Its last search adopted zero candidates and mostly rejected sites that could not be established as Nashville, GA. The deployed search interval is thirty days. Appropriate sources must be verified; no discovery, override, interval change or content rewrite was performed.

## Acceptance boundary

The full RR-07 locality/source-quality gate remains conditional. X01–X04 remain open; only the image/browser identity portion of X02 gained current observations. No new authenticated production journey, provider/email delivery, load/AV qualification, backup restore, purge/copy custody or support-delivery rehearsal is asserted. Existing accepted R6/account-rights receipts are unchanged historical evidence.

Next operator action, when a rollout is wanted: review the local patch; qualify a built image; deploy through the normal approved process; validate uncached documents/manifests; perform controlled reclassification/regeneration for affected stored civic content; verify Nashville sources before running discovery. The current operator instruction is to leave tanuki-central unchanged.
