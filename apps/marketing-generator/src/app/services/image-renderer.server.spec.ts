import { renderers, renderCampaignImage } from './image-renderer.server';
describe('Image provider selection', () => {
  const config = {
    fooocus: 'http://images.test',
    comfy: 'http://comfy.test',
    checkpoint: 'local.safetensors',
  };
  const original = globalThis.fetch;
  // The Angular test DOM lacks Node's timeout helper.
  const originalTimeout = AbortSignal.timeout;
  beforeAll(() => {
    AbortSignal.timeout = () => new AbortController().signal;
  });
  afterAll(() => {
    AbortSignal.timeout = originalTimeout;
  });
  afterEach(() => {
    globalThis.fetch = original;
  });
  it('requires operator configuration and prefers Fooocus', () => {
    expect(renderers({ fooocus: 'file:///tmp', comfy: config.comfy })).toEqual(
      []
    );
    expect(renderers(config)).toEqual(['Fooocus', 'ComfyUI']);
  });
  it('sends only the approved prompt and fixed image parameters', async () => {
    const bytes = Buffer.from('89504e470d0a1a0a', 'hex');
    const send = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ b64_json: bytes.toString('base64') }] }),
    });
    globalThis.fetch = send;
    expect(await renderCampaignImage(config, 'Fooocus', 'A bicycle')).toEqual(
      bytes
    );
    expect(send.mock.calls[0][0].href).toBe(
      'http://images.test/v1/images/generations'
    );
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
      prompt: 'A bicycle',
      size: '1344x768',
      n: 1,
      response_format: 'b64_json',
    });
  });
  it('rejects a bad response without forwarding the prompt to another host', async () => {
    const send = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ b64_json: 'dGVzdA==' }] }),
    });
    globalThis.fetch = send;
    await expect(
      renderCampaignImage(config, 'Fooocus', 'A bicycle')
    ).rejects.toThrow('Invalid PNG');
    expect(send).toHaveBeenCalledTimes(1);
  });
});
