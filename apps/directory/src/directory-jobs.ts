import { randomUUID } from 'node:crypto';
import { recordOperatorEvent } from './operator-audit';
import {
  renormalizeScan,
  scansNeedingNormalization,
  type RenormalizeOutcome,
} from './renormalize';

/**
 * Guarded maintenance jobs started from the owner console. They run in-process, but their state is durable in
 * `directory_job` so a restart does not erase it. A partial unique index allows one `running` row per kind, which is
 * what enforces the one-at-a-time rule (`job_running`). A row still `running` when the process starts was killed
 * mid-pass: `recoverInterrupted` marks it `interrupted` and never resumes it; the operator starts a new pass, which is
 * safe because the work is idempotent (a re-normalize pass skips a row already on the current version). The audit rows
 * (`directory_operator_event`, kind `job`) record who started what and how it ended.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const JOB_RETENTION = 25;
export const RENORMALIZE_SCAN_LIMIT = 1000;

export type JobStatus = 'running' | 'succeeded' | 'failed' | 'interrupted';
export interface DirectoryJob {
  id: string;
  kind: 'renormalize';
  status: JobStatus;
  dryRun: boolean;
  townId: string | null;
  startedAt: string;
  finishedAt: string | null;
  counts: {
    scansTotal: number;
    scansDone: number;
    scanned: number;
    updated: number;
    skipped: number;
  };
  /** A short, non-secret reason when `status` is `failed` or `interrupted`. */
  error: string | null;
}

export class JobRunningError extends Error {
  constructor() {
    super('A job is already running');
  }
}

interface Db {
  query(sql: string, params?: unknown[]): Promise<any[]>;
  transaction<T>(work: (manager: any) => Promise<T>): Promise<T>;
}

export interface JobRunner {
  scans(townId?: string): Promise<string[]>;
  run(
    scanId: string,
    options: { dryRun: boolean }
  ): Promise<Pick<RenormalizeOutcome, 'scanned' | 'updated' | 'skipped'>>;
}

export function productionRunner(db: Db): JobRunner {
  return {
    scans: (townId) =>
      scansNeedingNormalization(
        db as never,
        RENORMALIZE_SCAN_LIMIT,
        undefined,
        townId
      ),
    run: (scanId, options) => renormalizeScan(db as never, scanId, options),
  };
}

/** Where job state lives. */
export interface JobStore {
  /** Inserts a running job; throws `JobRunningError` when one of its kind already runs. */
  insert(job: DirectoryJob, actorId: string): Promise<void>;
  /** Writes progress or the final state; a job already `interrupted` is left as it is. */
  update(job: DirectoryJob): Promise<void>;
  remove(id: string): Promise<void>;
  get(id: string): Promise<DirectoryJob | null>;
  list(limit: number): Promise<DirectoryJob[]>;
  /** Marks every running job `interrupted`; returns the affected jobs with their actors. */
  interruptRunning(
    at: Date,
    error: string
  ): Promise<Array<{ job: DirectoryJob; actorId: string | null }>>;
  /** Drops the oldest finished jobs beyond `keep`. */
  trim(keep: number): Promise<void>;
}

const copy = (j: DirectoryJob): DirectoryJob => ({
  ...j,
  counts: { ...j.counts },
});

export class MemoryJobStore implements JobStore {
  private readonly jobs = new Map<
    string,
    { job: DirectoryJob; actorId: string }
  >();
  async insert(job: DirectoryJob, actorId: string) {
    if ([...this.jobs.values()].some((r) => r.job.status === 'running'))
      throw new JobRunningError();
    this.jobs.set(job.id, { job: copy(job), actorId });
  }
  async update(job: DirectoryJob) {
    const row = this.jobs.get(job.id);
    if (row && row.job.status === 'running') row.job = copy(job);
  }
  async remove(id: string) {
    this.jobs.delete(id);
  }
  async get(id: string) {
    const row = this.jobs.get(id);
    return row ? copy(row.job) : null;
  }
  async list(limit: number) {
    return [...this.jobs.values()]
      .map((r) => copy(r.job))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  }
  async interruptRunning(at: Date, error: string) {
    const out: Array<{ job: DirectoryJob; actorId: string | null }> = [];
    for (const row of this.jobs.values())
      if (row.job.status === 'running') {
        row.job = {
          ...row.job,
          status: 'interrupted',
          finishedAt: at.toISOString(),
          error,
        };
        out.push({ job: copy(row.job), actorId: row.actorId });
      }
    return out;
  }
  async trim(keep: number) {
    const finished = [...this.jobs.values()]
      .filter((r) => r.job.status !== 'running')
      .sort((a, b) => a.job.startedAt.localeCompare(b.job.startedAt));
    while (this.jobs.size > keep && finished.length)
      this.jobs.delete((finished.shift() as { job: DirectoryJob }).job.id);
  }
}

const COLUMNS = `id, kind, status, "dryRun", "townId", "actorId", counts, error, "startedAt", "finishedAt"`;
const iso = (v: unknown) =>
  v ? new Date(v as string | Date).toISOString() : null;
const fromRow = (r: any): DirectoryJob => ({
  id: r.id,
  kind: r.kind,
  status: r.status,
  dryRun: r.dryRun,
  townId: r.townId ?? null,
  startedAt: iso(r.startedAt) as string,
  finishedAt: iso(r.finishedAt),
  counts: r.counts,
  error: r.error ?? null,
});

/** `directory_job`, over raw SQL so the same `db.query` the audit uses is enough. */
export class PgJobStore implements JobStore {
  constructor(private readonly db: Pick<Db, 'query'>) {}
  async insert(job: DirectoryJob, actorId: string) {
    try {
      await this.db.query(
        `INSERT INTO directory_job (id, kind, status, "dryRun", "townId", "actorId", counts, error, "startedAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)`,
        [
          job.id,
          job.kind,
          job.status,
          job.dryRun,
          job.townId,
          actorId,
          JSON.stringify(job.counts),
          job.error,
          job.startedAt,
        ]
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new JobRunningError();
      throw error;
    }
  }
  async update(job: DirectoryJob) {
    await this.db.query(
      `UPDATE directory_job SET status=$2, counts=$3::jsonb, error=$4, "finishedAt"=$5
       WHERE id=$1 AND status='running'`,
      [
        job.id,
        job.status,
        JSON.stringify(job.counts),
        job.error,
        job.finishedAt,
      ]
    );
  }
  async remove(id: string) {
    await this.db.query(`DELETE FROM directory_job WHERE id=$1`, [id]);
  }
  async get(id: string) {
    const rows = await this.db.query(
      `SELECT ${COLUMNS} FROM directory_job WHERE id=$1`,
      [id]
    );
    return rows[0] ? fromRow(rows[0]) : null;
  }
  async list(limit: number) {
    const rows = await this.db.query(
      `SELECT ${COLUMNS} FROM directory_job ORDER BY "startedAt" DESC LIMIT $1`,
      [limit]
    );
    return rows.map(fromRow);
  }
  async interruptRunning(at: Date, error: string) {
    const rows = await this.db.query(
      `WITH u AS (UPDATE directory_job SET status='interrupted', "finishedAt"=$1, error=$2
                  WHERE status='running' RETURNING ${COLUMNS})
       SELECT * FROM u`,
      [at.toISOString(), error]
    );
    return rows.map((r) => ({
      job: fromRow(r),
      actorId: r.actorId as string | null,
    }));
  }
  async trim(keep: number) {
    await this.db.query(
      `DELETE FROM directory_job WHERE status <> 'running' AND id NOT IN
         (SELECT id FROM directory_job ORDER BY "startedAt" DESC LIMIT $1)`,
      [keep]
    );
  }
}

export class DirectoryJobs {
  /** Settles when the job's background pass ends; tests await it, the server never does. */
  private readonly done = new Map<string, Promise<void>>();

  constructor(
    private readonly db: Pick<Db, 'query'>,
    private readonly runner: JobRunner,
    private readonly now: () => Date = () => new Date(),
    private readonly store: JobStore = new MemoryJobStore()
  ) {}

  /**
   * Call once at startup, before serving. Anything still `running` belongs to a process that died, so it is marked
   * `interrupted` (and audited), never resumed. Returns the interrupted jobs.
   */
  async recoverInterrupted(): Promise<DirectoryJob[]> {
    const rows = await this.store.interruptRunning(
      this.now(),
      'The service restarted before this pass finished; start a new pass.'
    );
    for (const { job, actorId } of rows)
      try {
        await recordOperatorEvent(this.db, {
          kind: 'job',
          subjectId: job.id,
          action: 'interrupt',
          actorId,
          detail: { ...job.counts, dryRun: job.dryRun },
        });
      } catch {
        /* The job row already says `interrupted`. */
      }
    return rows.map((r) => r.job);
  }

  async startRenormalize(input: {
    actorId: string;
    townId?: string;
    dryRun?: boolean;
    reason?: string;
  }): Promise<DirectoryJob> {
    const dryRun = input.dryRun ?? true;
    if (
      !UUID.test(input.actorId || '') ||
      (input.townId !== undefined && !UUID.test(input.townId)) ||
      typeof dryRun !== 'boolean' ||
      (!dryRun && !(typeof input.reason === 'string' && input.reason.trim())) ||
      (input.reason !== undefined &&
        (typeof input.reason !== 'string' || input.reason.length > 1024))
    )
      throw Error('Invalid job');
    const job: DirectoryJob = {
      id: randomUUID(),
      kind: 'renormalize',
      status: 'running',
      dryRun,
      townId: input.townId ?? null,
      startedAt: this.now().toISOString(),
      finishedAt: null,
      counts: {
        scansTotal: 0,
        scansDone: 0,
        scanned: 0,
        updated: 0,
        skipped: 0,
      },
      error: null,
    };
    await this.store.insert(job, input.actorId);
    try {
      await recordOperatorEvent(this.db, {
        kind: 'job',
        subjectId: job.id,
        action: 'start',
        actorId: input.actorId,
        reason: input.reason?.trim() || null,
        detail: { job: job.kind, dryRun, townId: job.townId },
      });
    } catch (error) {
      await this.store.remove(job.id).catch(() => undefined);
      throw error;
    }
    await this.store.trim(JOB_RETENTION).catch(() => undefined);
    this.done.set(job.id, this.execute(job, input.actorId));
    return copy(job);
  }

  private async execute(job: DirectoryJob, actorId: string): Promise<void> {
    try {
      const scans = await this.runner.scans(job.townId ?? undefined);
      job.counts.scansTotal = scans.length;
      await this.store.update(job).catch(() => undefined);
      for (const scanId of scans) {
        const out = await this.runner.run(scanId, { dryRun: job.dryRun });
        job.counts.scansDone++;
        job.counts.scanned += out.scanned;
        job.counts.updated += out.updated;
        job.counts.skipped += out.skipped;
        await this.store.update(job).catch(() => undefined);
      }
      job.status = 'succeeded';
    } catch {
      job.status = 'failed';
      job.error =
        'The pass stopped before it finished; run it again to resume.';
    }
    job.finishedAt = this.now().toISOString();
    try {
      await this.store.update(job);
    } catch {
      /* The row stays `running` and is marked `interrupted` on the next start. */
    }
    try {
      await recordOperatorEvent(this.db, {
        kind: 'job',
        subjectId: job.id,
        action: job.status === 'succeeded' ? 'finish' : 'fail',
        actorId,
        detail: { ...job.counts, dryRun: job.dryRun },
      });
    } catch {
      /* The job row is already final; the start row stands. */
    }
    this.done.delete(job.id);
  }

  get(id: string): Promise<DirectoryJob | null> {
    return this.store.get(id);
  }

  list(limit = 10): Promise<DirectoryJob[]> {
    return this.store.list(limit);
  }

  /** Test hook: resolves when the job's background pass has ended. */
  settled(id: string): Promise<void> {
    return this.done.get(id) ?? Promise.resolve();
  }
}
