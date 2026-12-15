import { stages, StoredJob, Services } from './campaign-worker.server';
import type { CampaignConcept, GenerationRequest } from '../types';
import { passes } from './campaign-intelligence.server';

const direction = {
  concept: 'One order',
  message: 'Avoid retyping',
  visual: 'Connected screens',
};
const good = {
  relevant: true,
  consistent: true,
  intact: true,
  observation: 'App visible',
  revision: 'Show an order',
};
const job = (): StoredJob => ({
  input: {
    consent: true,
    reviewImages: true,
    pieces: [
      {
        format: 'flyer',
        images: [{ slot: 'picture', literal: false, prompt: 'App' }],
      },
    ],
  },
  cursor: 0,
  created: 0,
  report: { status: 'Queued', finished: false, notes: [], results: [] },
});
const run = async (j: StoredJob, services: Services) => {
  let image = Buffer.from('');
  for (const step of stages(
    j,
    services,
    (_, v) => (image = v),
    () => image
  ))
    await step.run();
  return image.toString();
};
const ai = () => ({
  direct: jest.fn().mockResolvedValue(direction),
  edit: jest.fn().mockResolvedValue({ issues: [] }),
  inspect: jest.fn().mockResolvedValue(good),
});
it.each(['consistent', 'intact', 'relevant'])(
  'rechecks a replacement for a failed %s check',
  async (key) => {
    const j = job();
    const intelligence = ai();
    intelligence.inspect.mockResolvedValueOnce({ ...good, [key]: false });
    const render = jest
      .fn()
      .mockResolvedValueOnce(Buffer.from('first'))
      .mockResolvedValueOnce(Buffer.from('second'));
    expect(await run(j, { intelligence, render })).toBe('second');
    expect(intelligence.inspect.mock.calls[0][3].toString()).toBe('first');
    expect(intelligence.inspect.mock.calls[1][3].toString()).toBe('second');
    expect(render.mock.calls[1][0]).toContain('Show an order');
    expect(intelligence.direct).not.toHaveBeenCalled();
  }
);
it('preserves literal prompts and keeps the original when both fail', async () => {
  const j = job();
  j.input.pieces[0].images[0].literal = true;
  const intelligence = ai();
  intelligence.inspect.mockResolvedValue({ ...good, intact: false });
  const render = jest
    .fn()
    .mockResolvedValueOnce(Buffer.from('first'))
    .mockResolvedValueOnce(Buffer.from('second'));
  expect(await run(j, { intelligence, render })).toBe('first');
  expect(render.mock.calls).toEqual([['App'], ['App']]);
  expect(j.report.notes.join(' ')).toContain('Both images flagged');
});
it('applies direction to copy and art, revises only repeated hooks and honors image opt-out', async () => {
  const j = job();
  j.input.reviewImages = false;
  const concept = {
    headline: 'One order',
    channelOutputs: [],
    materialOutputs: [],
  } as unknown as CampaignConcept;
  const copy = { request: {} as GenerationRequest, concept };
  j.input.pieces[0].copy = copy;
  j.input.pieces.push({ format: 'social', images: [], copy });
  const intelligence = ai();
  const writeCampaign = jest
    .fn()
    .mockResolvedValue({ applied: true, concepts: [concept] });
  const render = jest.fn().mockResolvedValue(Buffer.from('image'));
  await run(j, { intelligence, writer: { writeCampaign }, render });
  expect(intelligence.direct).toHaveBeenCalledTimes(1);
  expect(writeCampaign.mock.calls[0][2]).toContain(direction.message);
  expect(writeCampaign).toHaveBeenCalledTimes(3);
  expect(writeCampaign.mock.calls[2][2]).toContain('different opening');
  expect(render.mock.calls[0][0]).toContain(direction.visual);
  expect(intelligence.inspect).not.toHaveBeenCalled();
  expect(passes(good)).toBe(true);
});
it('does not start a replacement after cancellation during review', async () => {
  const j = job(),
    intelligence = ai();
  let active = true;
  intelligence.inspect.mockImplementation(async () => {
    active = false;
    return { ...good, relevant: false };
  });
  const render = jest.fn().mockResolvedValue(Buffer.from('image'));
  for (const step of stages(
    j,
    { intelligence, render, provider: 'Fooocus' },
    () => {},
    () => Buffer.from('image'),
    () => active
  ))
    await step.run();
  expect(render).toHaveBeenCalledTimes(1);
});
