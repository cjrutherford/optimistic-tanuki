#!/usr/bin/env node
// Run from a trusted operator environment with standard libpq credentials.
// Never print connection strings, report descriptions, or user identifiers in health output.
const { Client } = require('pg');
const { randomUUID } = require('node:crypto');
const [command, id, ticket] = process.argv.slice(2);
const videos = new Client({
  database: 'ot_videos',
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
});
const social = new Client({
  database: 'ot_social',
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
});
const scope = `"appScope"='video-client' AND "contentType"='video' AND "workspaceId" IS NULL`;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}
async function health() {
  const {
    rows: [jobs],
  } = await videos.query(`SELECT
 count(*) FILTER (WHERE "processingStatus" IN ('pending','processing'))::int AS outstanding,
 count(*) FILTER (WHERE "processingStatus"='processing' AND "updatedAt"<now()-interval '12 minutes')::int AS stalled,
 count(*) FILTER (WHERE "processingStatus"='failed' AND "updatedAt">now()-interval '1 hour')::int AS failures,
 count(*) FILTER (WHERE visibility='held')::int AS held FROM video`);
  const {
    rows: [reports],
  } = await social.query(`SELECT count(*)::int AS pending,
 count(*) FILTER(WHERE "createdAt"<now()-interval '24 hours')::int AS overdue FROM content_report WHERE ${scope} AND status='pending'`);
  const capacity = Number(process.env.VIDEO_PROCESSING_CAPACITY || 32);
  requireCondition(
    Number.isInteger(capacity) && capacity > 0 && capacity <= 32,
    'Invalid queue capacity'
  );
  const alert = !!(
    jobs.stalled ||
    jobs.failures ||
    jobs.outstanding >= capacity ||
    reports.overdue
  );
  console.log(JSON.stringify({ ...jobs, ...reports, capacity, alert }));
  if (alert) process.exitCode = 2;
}

async function decide() {
  requireCondition(
    ['hold', 'release', 'dismiss'].includes(command) &&
      uuid.test(id) &&
      /^[A-Za-z0-9_-]{3,64}$/.test(ticket || ''),
    'Expected hold, release or dismiss with a report UUID and ticket reference'
  );
  const {
    rows: [report],
  } = await social.query(
    `SELECT "contentId" FROM content_report WHERE ${scope} AND id=$1`,
    [id]
  );
  const target = report?.contentId;
  requireCondition(target && uuid.test(target), 'Video report unavailable');
  // Serialize decisions for this video. The dedicated session ends after one command.
  await social.query('SELECT pg_advisory_lock(hashtextextended($1,0))', [
    'signal-house-review:' + target,
  ]);
  const {
    rows: [current],
  } = await social.query(
    `SELECT status FROM content_report WHERE ${scope} AND id=$1 AND "contentId"=$2`,
    [id, target]
  );
  requireCondition(
    current &&
      (command === 'release'
        ? current.status === 'actioned'
        : ['pending', 'reviewed'].includes(current.status)),
    'Report state does not permit this decision'
  );
  const {
    rows: [last],
  } = await social.query(
    `SELECT "reportId",details FROM content_moderation_action WHERE "appScope"='video-client' AND "subjectType"='video' AND "subjectId"=$1 AND details->>'decision' IN ('hold','release') ORDER BY "createdAt" DESC LIMIT 1`,
    [target]
  );
  const incomplete = last?.details.phase === 'requested';
  const resume =
    incomplete &&
    last.reportId === id &&
    last.details.decision === command &&
    last.details.ticket === ticket;
  requireCondition(
    !incomplete || resume,
    'Reconcile the previous request before another decision'
  );
  if (command === 'release')
    requireCondition(
      resume || (last?.reportId === id && last.details.decision === 'hold'),
      'Release requires the original hold report'
    );
  const audit = async (phase) =>
    social.query(
      `INSERT INTO content_moderation_action(id,"appScope",action,"subjectType","subjectId","reportId",details)
 VALUES ($1,'video-client','content_moderation','video',$2,$3,jsonb_build_object('decision',$4::text,'ticket',$5::text,'phase',$6::text,'operator',session_user))`,
      [randomUUID(), target, id, command, ticket, phase]
    );
  if (command !== 'dismiss') {
    await videos.query('BEGIN');
    const {
      rows: [row],
    } = await videos.query(
      'SELECT visibility FROM video WHERE id=$1 FOR UPDATE',
      [target]
    );
    const next = command === 'hold' ? 'held' : 'private';
    requireCondition(
      row &&
        ((resume && row.visibility === next) ||
          (command === 'hold'
            ? ['public', 'unlisted', 'private'].includes(row.visibility)
            : row.visibility === 'held')),
      'Video state does not permit this decision'
    );
    // Persist intent before touching the other database. Repeat the same command after interruption.
    if (!resume) await audit('requested');
    await videos.query(
      'UPDATE video SET visibility=$2,"updatedAt"=now() WHERE id=$1',
      [target, next]
    );
    await videos.query('COMMIT');
  }
  await social.query('BEGIN');
  const result = await social.query(
    `UPDATE content_report SET status=$2 WHERE ${scope} AND id=$1 AND status=$3`,
    [id, command === 'hold' ? 'actioned' : 'dismissed', current.status]
  );
  requireCondition(result.rowCount === 1, 'Report changed during review');
  await audit('applied');
  await social.query('COMMIT');
  console.log(JSON.stringify({ decision: command, report: id, ticket }));
}
async function main() {
  try {
    await social.connect();
    if (command === 'queue') {
      const { rows } = await social.query(
        `SELECT id,"contentId",reason,status,"createdAt" FROM content_report WHERE ${scope} AND status IN ('pending','reviewed') ORDER BY "createdAt" LIMIT 100`
      );
      console.log(JSON.stringify(rows));
      return;
    }
    await videos.connect();
    if (command === 'health') return await health();
    await decide();
  } finally {
    await Promise.allSettled([videos.end(), social.end()]);
  }
}
main().catch((error) => {
  console.error(
    error.code ? 'Operator database error ' + error.code : error.message
  );
  process.exitCode = 1;
});
