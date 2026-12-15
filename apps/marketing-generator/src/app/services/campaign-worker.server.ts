import type { CampaignInput, JobReport } from './campaign-job';
import type { CampaignIntelligence } from './campaign-intelligence.server';
import { copyExcerpt, passes } from './campaign-intelligence.server';
import type { MarketingEnrichmentServer } from './marketing-enrichment.server';

export interface StoredJob {
  input: CampaignInput;
  report: JobReport;
  cursor: number;
  created: number;
}
export interface Services {
  intelligence?: Pick<CampaignIntelligence, 'direct' | 'edit' | 'inspect'>;
  writer?: Pick<MarketingEnrichmentServer, 'writeCampaign'>;
  provider?: string;
  visionEnabled?: boolean;
  render: (prompt: string) => Promise<Buffer>;
}
export type Step = { label: string; run: () => Promise<void> };
export function stages(
  job: StoredJob,
  services: Services,
  saveImage: (index: number, image: Buffer) => void,
  readImage: (index: number) => Buffer,
  active: () => boolean = () => true
) {
  const { input, report } = job;
  const steps: Step[] = [];
  const add = (label: string, run: Step['run']) => steps.push({ label, run });
  const writers = input.pieces.filter((p) => p.copy);
  const ai = services.intelligence;
  if (writers.length && ai) {
    add('Planning the campaign', async () => {
      report.direction = await ai.direct(input);
    });
  }
  const write = async (piece: (typeof writers)[number], revision = '') => {
    const { request, concept } = piece.copy!;
    const guidance = [
      report.direction?.concept,
      report.direction?.message,
      revision,
    ]
      .filter(Boolean)
      .join(' ');
    const result = await services.writer!.writeCampaign(
      request,
      [concept],
      guidance
    );
    if (!result.applied) {
      report.notes.push(
        piece.format +
          ' · ' +
          (result.copyIssue || 'Writer unavailable') +
          (revision ? '. Original draft kept.' : '. Retry copy.')
      );
      return;
    }
    const previous = report.results.find(
      (r) => r.format === piece.format && r.task === 'copy'
    );
    if (previous) previous.copy = result.concepts[0];
    else
      report.results.push({
        format: piece.format,
        task: 'copy',
        copy: result.concepts[0],
      });
  };
  for (const p of writers) add('Writing · ' + p.format, () => write(p));
  if (writers.length && ai) {
    add('Checking claims and repetition', async () => {
      const drafts = Object.fromEntries(
        report.results
          .filter((r) => r.copy)
          .map((r) => [r.format, copyExcerpt(r.copy!)])
      );
      if (!Object.keys(drafts).length) return;
      const issues = new Map<string, string>();
      try {
        for (const issue of (await ai.edit(input, report.direction, drafts))
          .issues)
          issues.set(issue.format, issue.revision);
      } catch {
        report.notes.push(
          'Editorial model unavailable. Check the draft manually.'
        );
      }
      const used = new Set<string>();
      for (const p of writers) {
        const draft = drafts[p.format];
        if (!draft) continue;
        const key = draft.headline.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        if (used.has(key))
          issues.set(
            p.format,
            'Use a different opening from ' + draft.headline
          );
        used.add(key);
        if (
          /\b(streamline|seamless|boost|elevate|unlock|empower)\b/i.test(
            JSON.stringify(draft)
          )
        )
          issues.set(
            p.format,
            'Replace generic promises with the specific customer task. ' +
              (issues.get(p.format) || '')
          );
        const revision = issues.get(p.format);
        if (revision && active()) {
          report.notes.push(
            p.format + ' · Editor requested a revision. ' + revision
          );
          try {
            await write(p, revision);
          } catch {
            report.notes.push(p.format + ' · Revision failed. Original kept.');
          }
        }
      }
    });
  }
  const images = input.pieces.flatMap((p) =>
    p.images.map((image) => ({ ...image, format: p.format }))
  );
  for (const image of images) {
    const { format, slot } = image;
    add('Drawing · ' + format + ' · ' + slot, async () => {
      const visual = report.direction?.visual;
      const prompt =
        visual && !image.literal
          ? (image.prompt.slice(0, 465) + ' ' + visual.slice(0, 134)).trim()
          : image.prompt;
      const bytes = await services.render(prompt);
      saveImage(report.results.length, bytes);
      report.results.push({
        format,
        task: slot,
        provider: services.provider,
        prompt,
      });
    });
  }
  if (input.reviewImages && ai) {
    for (const image of images) {
      const { format, slot } = image;
      const label = format + ' · ' + slot;
      add('Inspecting · ' + label, async () => {
        const i = report.results.findIndex(
          (r) => r.task === slot && r.format === format
        );
        if (i < 0) return;
        const result = report.results[i];
        const original = readImage(i);
        const check = await ai.inspect(
          result.prompt!,
          slot,
          report.direction,
          original
        );
        if (!active()) return;
        if (passes(check)) {
          report.notes.push(
            label + ' · Image review passed. ' + check.observation
          );
          return;
        }
        report.notes.push(
          label + ' · First image flagged. ' + check.observation
        );
        const prompt = image.literal
          ? image.prompt
          : (check.revision + ' ' + image.prompt).slice(0, 600);
        const candidate = await services.render(prompt);
        if (!active()) return;
        const second = await ai.inspect(
          prompt,
          slot,
          report.direction,
          candidate
        );
        if (passes(second)) {
          saveImage(i, candidate);
          result.prompt = prompt;
          report.notes.push(
            label + ' · Replacement passed image review. ' + second.observation
          );
        } else
          report.notes.push(
            label +
              ' · Both images flagged. Original kept for your review. ' +
              second.observation
          );
      });
    }
  }
  return steps;
}
