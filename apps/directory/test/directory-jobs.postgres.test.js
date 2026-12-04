require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { DirectoryJobs, PgJobStore } = require('../src/directory-jobs');

const url = process.env.DIRECTORY_TEST_DATABASE_URL;
const ACTOR = '11111111-1111-4111-8111-111111111111';

async function withDb(fn) {
  const ds = new DataSource({ type: 'postgres', url });
  await ds.initialize();
  try {
    await ds.query(`TRUNCATE directory_job, directory_operator_event`);
    await fn(ds);
  } finally {
    await ds.destroy();
  }
}

const service = (ds, runner) =>
  new DirectoryJobs(ds, runner, undefined, new PgJobStore(ds));

test(
  'directory jobs: one running job is enforced by the database, and its state is durable',
  { skip: !url },
  async () => {
    await withDb(async (ds) => {
      let release;
      const gate = new Promise((r) => (release = r));
      const runner = {
        scans: async () => ['s1', 's2'],
        run: async () => (await gate, { scanned: 5, updated: 2, skipped: 3 }),
      };
      const jobs = service(ds, runner);
      const first = await jobs.startRenormalize({ actorId: ACTOR });
      // A second service shares nothing in memory with the first; only the index can refuse it.
      await assert.rejects(
        () => service(ds, runner).startRenormalize({ actorId: ACTOR }),
        /already running/
      );
      const [{ n }] = await ds.query(
        `SELECT count(*)::int AS n FROM directory_job WHERE status='running'`
      );
      assert.equal(n, 1);
      release();
      await jobs.settled(first.id);
      const done = await service(ds, runner).get(first.id);
      assert.equal(done.status, 'succeeded');
      assert.equal(done.counts.scanned, 10);
      assert.ok(done.finishedAt);
      const next = await service(ds, runner).startRenormalize({
        actorId: ACTOR,
      });
      await jobs.settled(next.id);
      assert.equal((await jobs.list(10)).length, 2);
      assert.equal(await jobs.get(randomUUID()), null);
    });
  }
);

test(
  'directory jobs: a job running when the process died is marked interrupted on startup, not resumed',
  { skip: !url },
  async () => {
    await withDb(async (ds) => {
      const id = randomUUID();
      await ds.query(
        `INSERT INTO directory_job (id,kind,status,"dryRun","actorId",counts,"startedAt")
         VALUES ($1,'renormalize','running',false,$2,'{"scansTotal":3,"scansDone":1,"scanned":4,"updated":1,"skipped":3}'::jsonb,now())`,
        [id, ACTOR]
      );
      const ran = [];
      const restarted = service(ds, {
        scans: async () => (ran.push('scans'), []),
        run: async () => (ran.push('run'), {}),
      });
      // Until recovery runs the dead job still blocks a new one.
      await assert.rejects(
        () => restarted.startRenormalize({ actorId: ACTOR }),
        /already running/
      );
      const recovered = await restarted.recoverInterrupted();
      assert.deepEqual(
        recovered.map((j) => [j.id, j.status]),
        [[id, 'interrupted']]
      );
      const got = await restarted.get(id);
      assert.equal(got.status, 'interrupted');
      assert.equal(got.counts.scansDone, 1);
      assert.ok(got.finishedAt);
      assert.match(got.error, /restarted/);
      assert.deepEqual(ran, []);
      const events = await ds.query(
        `SELECT action FROM directory_operator_event WHERE kind='job' AND "subjectId"=$1`,
        [id]
      );
      assert.deepEqual(
        events.map((e) => e.action),
        ['interrupt']
      );
      // The slot is free again and nothing is resumed.
      const fresh = await restarted.startRenormalize({ actorId: ACTOR });
      await restarted.settled(fresh.id);
      assert.equal((await restarted.get(fresh.id)).status, 'succeeded');
      assert.equal((await restarted.get(id)).status, 'interrupted');
    });
  }
);
