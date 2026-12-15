import { imageGraph } from './comfy-art.server';
import { subjectFor } from './campaign-art';

describe('Campaign artwork', () => {
  it('keeps the description as text in an operator-defined, single-image workflow', () => {
    const prompt = 'A bicycle with a "SaveImage" sign';
    const graph = imageGraph('local.safetensors', prompt);
    expect(graph['1'].inputs.ckpt_name).toEqual('local.safetensors');
    expect(graph['2'].inputs.text).toContain(prompt);
    expect(graph['4'].inputs).toEqual({
      width: 640,
      height: 384,
      batch_size: 1,
    });
    expect(graph['7'].class_type).toBe('PreviewImage');
  });

  it.each([
    ['Pine Street Bikes', 'cycling'],
    ['Park cleanup', 'park'],
    ['A field journal', 'journal'],
    ['Espresso bar', 'coffee'],
    ['Untitled', 'abstract'],
  ])('picks a local illustration for %s', (brief, subject) => {
    expect(subjectFor(brief)).toBe(subject);
  });
});
