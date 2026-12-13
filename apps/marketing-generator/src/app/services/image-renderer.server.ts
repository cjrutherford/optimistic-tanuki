import { URL } from 'node:url';
import { renderImage } from './comfy-art.server';

export type Renderer = 'Fooocus' | 'ComfyUI';
export interface ImageConfig {
  fooocus?: string;
  comfy?: string;
  checkpoint?: string;
}

export function renderers(config: ImageConfig): Renderer[] {
  const valid = (s?: string) =>
    !!s && URL.canParse(s) && /^https?:$/.test(new URL(s).protocol);
  const names: Renderer[] = [];
  if (valid(config.fooocus)) names.push('Fooocus');
  if (valid(config.comfy) && config.checkpoint?.trim()) names.push('ComfyUI');
  return names;
}

export async function renderCampaignImage(
  config: ImageConfig,
  provider: Renderer,
  description: string
) {
  if (!renderers(config).includes(provider))
    throw new Error('Renderer unavailable');
  if (provider === 'ComfyUI')
    return renderImage(config.comfy!, config.checkpoint!, description);
  const response = await fetch(
    new URL('/v1/images/generations', config.fooocus!),
    {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(175000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: description,
        n: 1,
        size: '1344x768',
        response_format: 'b64_json',
      }),
    }
  );
  if (!response.ok) throw new Error('Fooocus unavailable');
  const payload = await response.json();
  const encoded = payload?.data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || encoded.length > 12 * 1024 * 1024)
    throw new Error('Missing or oversized image');
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
    throw new Error('Invalid PNG');
  return bytes;
}
