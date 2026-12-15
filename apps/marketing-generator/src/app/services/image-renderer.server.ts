import axios from 'axios';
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
  // Cold SDXL loads can exceed fetch's five-minute response header deadline.
  // Bound the whole call inside the private adapter's ten-minute deadline.
  const { data: payload } = await axios.post(
    new URL('/v1/images/generations', config.fooocus!).href,
    {
      prompt: description,
      n: 1,
      size: '1344x768',
      response_format: 'b64_json',
    },
    {
      proxy: false,
      maxRedirects: 0,
      maxContentLength: 13 * 1024 * 1024,
      timeout: 590000,
      signal: AbortSignal.timeout(590000),
    }
  );
  const encoded = payload?.data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || encoded.length > 12 * 1024 * 1024)
    throw new Error('Missing or oversized image');
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
    throw new Error('Invalid PNG');
  return bytes;
}
