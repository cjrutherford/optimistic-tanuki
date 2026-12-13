import { randomInt } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// Clients supply a description only. Hosts, checkpoint, graph and resource limits belong to the operator.
export function imageGraph(model: string, prompt: string) {
  return {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: model } },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: {
        clip: ['1', 1],
        text:
          prompt +
          ', editorial illustration, colorful, simple composition, no typography',
      },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: {
        clip: ['1', 1],
        text: 'words, text, letters, watermark, logo, low quality, blurry',
      },
    },
    '4': {
      class_type: 'EmptyLatentImage',
      inputs: { width: 640, height: 384, batch_size: 1 },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
        seed: randomInt(2147483647),
        steps: 16,
        cfg: 7,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
      },
    },
    '6': {
      class_type: 'VAEDecode',
      inputs: { samples: ['5', 0], vae: ['1', 2] },
    },
    '7': { class_type: 'PreviewImage', inputs: { images: ['6', 0] } },
  };
}

export async function renderImage(base: string, model: string, prompt: string) {
  const signal = AbortSignal.timeout(180000);
  const call = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(new URL(path, base), {
      ...init,
      redirect: 'error',
      signal,
    });
    if (!response.ok) throw new Error('Renderer unavailable');
    return response;
  };
  const job = await (
    await call('/prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: imageGraph(model, prompt) }),
    })
  ).json();
  const id = job.prompt_id;
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id))
    throw new Error('Invalid job');
  for (;;) {
    await delay(1250, undefined, { signal });
    const entry = (await (await call('/history/' + id)).json())[id];
    if (!entry) continue;
    const image = entry.outputs?.['7']?.images?.[0];
    if (
      !image ||
      image.type !== 'temp' ||
      !/^[\w .-]+\.png$/i.test(image.filename)
    )
      throw new Error('Missing image');
    const file = await call(
      '/view?' +
        new URLSearchParams({
          filename: image.filename,
          type: 'temp',
          subfolder: '',
        })
    );
    const bytes = Buffer.from(await file.arrayBuffer());
    if (
      bytes.length > 4 * 1024 * 1024 ||
      bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
    )
      throw new Error('Invalid PNG');
    return bytes;
  }
}
