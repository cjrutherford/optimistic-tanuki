import axios from 'axios';
import { renderers, renderCampaignImage } from './image-renderer.server';
describe('Image provider selection', () => {
  const config = {
    fooocus: 'http://images.test',
    comfy: 'http://comfy.test',
    checkpoint: 'local.safetensors',
  };

  // The Angular test DOM lacks Node's timeout helper.
  const originalTimeout = AbortSignal.timeout;
  beforeAll(() => {
    AbortSignal.timeout = () => new AbortController().signal;
  });
  afterAll(() => {
    AbortSignal.timeout = originalTimeout;
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  it('requires operator configuration and prefers Fooocus', () => {
    expect(renderers({ fooocus: 'file:///tmp', comfy: config.comfy })).toEqual(
      []
    );
    expect(renderers(config)).toEqual(['Fooocus', 'ComfyUI']);
  });
  it('sends only the approved prompt and fixed image parameters', async () => {
    const bytes = Buffer.from('89504e470d0a1a0a', 'hex');
    const send = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { data: [{ b64_json: bytes.toString('base64') }] },
    });

    expect(await renderCampaignImage(config, 'Fooocus', 'A bicycle')).toEqual(
      bytes
    );
    expect(send.mock.calls[0][0]).toBe(
      'http://images.test/v1/images/generations'
    );
    expect(send.mock.calls[0][2]).toMatchObject({
      proxy: false,
      maxRedirects: 0,
      timeout: 590000,
    });
    expect(send.mock.calls[0][1]).toEqual({
      prompt: 'A bicycle',
      size: '1344x768',
      n: 1,
      response_format: 'b64_json',
    });
  });
  it('rejects a bad response without forwarding the prompt to another host', async () => {
    const send = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { data: [{ b64_json: 'dGVzdA==' }] },
    });

    await expect(
      renderCampaignImage(config, 'Fooocus', 'A bicycle')
    ).rejects.toThrow('Invalid PNG');
    expect(send).toHaveBeenCalledTimes(1);
  });
});
