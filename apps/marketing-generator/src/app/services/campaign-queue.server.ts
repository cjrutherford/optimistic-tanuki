import { createHash } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Express, Request } from 'express';
import { z } from 'zod/v3';
import { requestSchema, conceptsSchema } from './project-file';
import { stages, Services, StoredJob } from './campaign-worker.server';
import { jobsEndpoint } from './campaign-job';
import type { ModelLimit } from './model-limit';

const unique = (items: string[]) => new Set(items).size === items.length;
const format = requestSchema.shape.studioFormat.unwrap();
const submission = z
  .object({
    consent: z.literal(true),
    reviewImages: z.boolean(),
    pieces: z
      .array(
        z
          .object({
            format,
            copy: z
              .object({
                request: requestSchema,
                concept: conceptsSchema.element,
              })
              .optional(),
            images: z
              .array(
                z.object({
                  slot: z.enum([
                    'picture',
                    'body',
                    'insideLeft',
                    'insideCenter',
                    'insideRight',
                  ]),
                  prompt: z.string().trim().min(1).max(600),
                  literal: z.boolean(),
                })
              )
              .max(5),
          })
          .refine(
            (p) =>
              (!!p.copy || !!p.images.length) &&
              (!p.copy ||
                (p.copy.request.includeAiPolish &&
                  p.copy.request.studioFormat === p.format)) &&
              unique(p.images.map((i) => i.slot)) &&
              p.images.every(
                (i) => i.slot === 'picture' || p.format === 'brochure'
              )
          )
      )
      .min(1)
      .max(7),
  })
  .refine((j) => unique(j.pieces.map((p) => p.format)));
const lifetime = 86400000;
const keyOf = (req: Request) => {
  const token = req.get('X-Campaign-Key');
  return token && /^[a-f0-9]{64}$/.test(token)
    ? createHash('sha256').update(token).digest('hex')
    : undefined;
};
function atomic(file: string, bytes: Buffer | string) {
  writeFileSync(file + '.part', bytes, { mode: 0o600 });
  renameSync(file + '.part', file);
}
// Single server process. Only the random browser capability can retrieve results.
// A crash can replay the current step, never previously checkpointed steps.
export function installQueue(
  app: Express,
  root: string,
  services: Services,
  limit: ModelLimit
) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const jobs = new Map<string, StoredJob>();
  const file = (key: string, name = 'state.json') => join(root, key, name);
  const store = (key: string, job: StoredJob) =>
    atomic(file(key), JSON.stringify(job));
  const discard = (key: string) => {
    jobs.delete(key);
    rmSync(join(root, key), { recursive: true, force: true });
  };
  for (const key of readdirSync(root).filter((k) => /^[a-f0-9]{64}$/.test(k))) {
    if (!existsSync(file(key))) continue;
    try {
      jobs.set(key, JSON.parse(readFileSync(file(key), 'utf8')));
    } catch {
      console.warn('Could not resume a campaign checkpoint.');
    }
  }
  const expire = () => {
    for (const [key, job] of jobs)
      if (job.created + lifetime <= Date.now()) discard(key);
  };
  expire();
  const cleanup = setInterval(expire, 600000);
  cleanup.unref();
  let running = false;
  let stopped = false;
  async function drain() {
    if (running || stopped) return;
    running = true;
    try {
      while (!stopped) {
        const next = [...jobs.entries()].find(([, j]) => !j.report.finished);
        if (!next) return;
        const [key, job] = next;
        const steps = stages(
          job,
          services,
          (i, image) => {
            if (jobs.get(key) === job) atomic(file(key, i + '.png'), image);
          },
          (i) => readFileSync(file(key, i + '.png')),
          () => jobs.get(key) === job && !stopped
        );
        const step = steps[job.cursor];
        if (!step) {
          job.report.status = 'Finished';
          job.report.finished = true;
          store(key, job);
          continue;
        }
        const release = limit.acquire();
        if (!release) {
          job.report.status = 'Waiting for the model';
          await new Promise((resolve) => setTimeout(resolve, 2000));
          continue;
        }
        job.report.status =
          step.label + ' (' + (job.cursor + 1) + ' of ' + steps.length + ')';
        try {
          await step.run();
        } catch {
          job.report.notes.push(
            step.label + ' failed. Check this piece manually.'
          );
        } finally {
          release();
        }
        if (jobs.get(key) !== job) continue;
        job.cursor++;
        store(key, job);
      }
    } catch {
      console.error('Campaign checkpoint unavailable. Queue paused.');
      stopped = true;
    } finally {
      running = false;
    }
  }
  app.post(jobsEndpoint, (req, res) => {
    const key = keyOf(req);
    const input = submission.safeParse(req.body);
    if (
      !key ||
      !input.success ||
      input.data.pieces.some(
        (p) =>
          (p.copy && !services.writer) ||
          (p.images.length && !services.provider)
      ) ||
      (input.data.reviewImages &&
        (!services.intelligence || services.visionEnabled === false))
    ) {
      res.sendStatus(400);
      return;
    }
    if (stopped) {
      res.sendStatus(503);
      return;
    }
    if (!jobs.has(key)) {
      if (
        jobs.size >= 32 ||
        [...jobs.values()].filter((j) => !j.report.finished).length >= 4
      ) {
        res.sendStatus(429);
        return;
      }
      const job: StoredJob = {
        input: input.data,
        created: Date.now(),
        cursor: 0,
        report: { status: 'Queued', finished: false, notes: [], results: [] },
      };
      try {
        mkdirSync(join(root, key), { mode: 0o700 });
        store(key, job);
      } catch {
        res.sendStatus(503);
        return;
      }
      jobs.set(key, job);
    }
    res.sendStatus(202);
    void drain();
  });
  app.get(jobsEndpoint, (req, res) => {
    const key = keyOf(req);
    const job = key && jobs.get(key);
    if (!job) {
      res.sendStatus(404);
      return;
    }
    if (stopped && !job.report.finished) {
      res.sendStatus(503);
      return;
    }
    if (req.query['image'] !== undefined) {
      const i = Number(req.query['image']);
      if (
        !job.report.finished ||
        !Number.isInteger(i) ||
        !job.report.results[i]?.provider
      ) {
        res.sendStatus(404);
        return;
      }
      res.sendFile(file(key, i + '.png'), {
        dotfiles: 'allow',
        cacheControl: false,
      });
      return;
    }
    const { status, finished, direction, notes } = job.report;
    res.json(
      finished
        ? job.report
        : { status, finished, direction, notes, results: [] }
    );
  });
  app.delete(jobsEndpoint, (req, res) => {
    const key = keyOf(req);
    if (key && jobs.has(key)) discard(key);
    res.sendStatus(204);
  });
  void drain();
  return () => {
    stopped = true;
    clearInterval(cleanup);
  };
}
