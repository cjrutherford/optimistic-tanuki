import type { MaterialSurface } from '../types';
export type GeneratedPicture = {
  provider: 'Fooocus' | 'ComfyUI';
  description: string;
  src: string;
};
export async function requestPicture(
  description: string,
  selected: string,
  waitForSlot?: (seconds: number) => Promise<boolean>
): Promise<GeneratedPicture> {
  const response = await fetch('/api/marketing-generator/artwork', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      consent: true,
      description,
      provider: selected,
    }),
    signal: AbortSignal.timeout(selected === 'Fooocus' ? 610000 : 190000),
  });
  if (response.status === 429 && waitForSlot) {
    const seconds = Number(response.headers.get('Retry-After') || 60);
    if (
      Number.isInteger(seconds) &&
      seconds > 0 &&
      seconds <= 60 &&
      (await waitForSlot(seconds))
    ) {
      return requestPicture(description, selected);
    }
  }
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? 'The renderer is busy. Try again in a minute.'
        : 'That renderer could not finish. Choose another generator or a built-in illustration. Your existing picture is unchanged.'
    );
  const provider = response.headers.get('X-Image-Provider');
  if (provider !== 'Fooocus' && provider !== 'ComfyUI')
    throw new Error('Unexpected renderer response.');
  return {
    provider,
    description,
    src: await pictureData(await response.blob()),
  };
}
export async function pictureData(blob: Blob) {
  if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || blob.size > 12000000)
    throw new Error('Choose a PNG, JPEG or WebP under 12 MB.');
  const image = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const c = canvas.getContext('2d')!;
    c.fillStyle = 'white';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    image.close();
  }
}
export function withPicture(
  surface: MaterialSurface,
  src: string,
  provider: GeneratedPicture['provider'] | 'Upload',
  description: string,
  alt: string
): MaterialSurface {
  const slot = surface.imageSlots[0] || {
    id: surface.id + '-art',
    prompt: '',
  };
  return {
    ...surface,
    artProvider: provider,
    imageSlots: [
      {
        ...slot,
        imageUrl: null,
        imageBase64: src,
        alt: provider === 'Upload' ? '' : alt,
        prompt: provider === 'Upload' ? '' : description,
        status: 'complete',
      },
      ...surface.imageSlots.slice(1),
    ],
  };
}
