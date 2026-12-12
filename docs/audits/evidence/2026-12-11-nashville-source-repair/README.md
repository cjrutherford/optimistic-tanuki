# Nashville production municipal source repair — 2026-12-11

The operator authorized production **source data repair without deploying code or restarting services**. One municipal source row and one source-decision audit row were added to `ot_civic_briefing`. No image was replaced. The existing image ID remained `sha256:41400076c9c1d40dd474f8a383176b4df303b784c5b1fc5c0cdefbd914632081`; the main service still had its December 10 start time and zero restarts.

## Applied repair

Restored `nashville-documents`, owned by `nashville-ga`, as an enabled government/document source with `coverage=all`, `accessMode=full` and `origin=override`. It uses the original curated pilot document adapter and URL pattern. The stored operator-curated origin prevents ordinary discovery from replacing its address with a newly discovered duplicate. Existing operator blocks and source/address collisions were checked before insert; none existed. The repair was one guarded transaction with a source-decision audit entry identifying operator authorization and verification evidence.

The [official agenda index](https://www.nashvillega.com/agendacenter) returned 200, identified Nashville, Georgia, and contained current agenda/minutes document links. Its robots rules allowed the agenda/document paths; the old blocked RSS/Google News sources were not restored. The November 23 document returned 200, `application/pdf`, a `%PDF-` signature and 266,023 bytes. This validated current access, rather than trusting September's fixture comments.

- [Before state](before.log), [guarded repair SQL](apply.sql), [committed result](apply.log)
- [Site/robots/index checks](validation.log), [PDF check](pdf-check.log)
- [Rollback/deactivation SQL](rollback.sql): not executed; preserves source history and parsed-data lineage
- [Unchanged running image/start metadata](image-after.log)

No Berrien County ancestry was edited: the current community sync would overwrite that change with the state parent. The county fixture remains useful restoration input, but durable county inheritance requires a logic/data-contract repair. The school-board source was not restored without a successful current adapter validation.

## Real ingestion and remaining runtime limits

Used the existing deployed image's one-shot command, scoped to Nashville:

`docker exec ot_civic_briefing timeout 1200 node main.js run nashville-ga`

This uses the normal scanning blob store and parsing path. It created **23 Nashville civic items** and 42 source fetch-attempt records. The run then failed at publication with `publication lock busy`, because the running main process held the global publication lock. The owner was live PID 8 with a current heartbeat; it was not removed or bypassed. No edition publication is claimed. The one-shot process ended; it did not restart the main service. Its operating-system exit status was 0 despite the logged failed run, which is recorded as an automation defect in the discovery assessment.

The one-shot context loaded the restored source from the database and proved ingestion. The separate long-running service initially retained its old in-memory registry; it normally refreshes hourly. At this closeout its next normal refresh is still pending. This is a cache-visibility limit, not a claim that the public no-sources notice has already disappeared. No unsupported in-memory modification, forced source crawl, lock deletion, configuration change or service restart was used to accelerate it.

- [Scoped ingestion result](ingestion-result.log), [database readback after ingestion](progress-after.log), [lock ownership/heartbeat observation](lock-read.log)

## Discovery evaluation

The [discovery assessment](discovery-assessment.md) records the tested strengths, concrete blockers and acceptance checks for the next fixes. Discovery is **not yet qualified as solid**. This data repair does not close those code, operational or corpus-validation gaps.
