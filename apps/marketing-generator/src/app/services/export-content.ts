import type { MaterialImageSlot } from '../types';

// Keep user-authored text literal in Markdown renderers that also accept HTML.
export function markdownText(value: string): string {
  return value.replace(/[&<>\[\]\\`]/g, (c) => '&#' + c.charCodeAt(0) + ';');
}

export function imageSource(
  slot: Pick<MaterialImageSlot, 'imageBase64' | 'imageUrl'>
): string | null {
  if (slot.imageBase64) {
    const data = slot.imageBase64.startsWith('data:')
      ? slot.imageBase64
      : 'data:image/png;base64,' + slot.imageBase64;
    return /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
      data
    )
      ? data
      : null;
  }
  if (!slot.imageUrl || !/^https:\/\//i.test(slot.imageUrl)) return null;
  try {
    const url = new URL(slot.imageUrl);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
