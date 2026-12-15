// Store compact images in the post so draft access, publication and recovery
// also govern the bytes. Never create a separately public asset for a draft.
export class PostImage {
  async uploadFile(file: File): Promise<string> {
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    )
      throw new Error('Choose a PNG, JPEG or WebP under 8 MB.');
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing unavailable.');
      for (const width of [1080, 800, 560, 360]) {
        const scale = Math.min(
          1,
          width / Math.max(bitmap.width, bitmap.height)
        );
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const result = canvas.toDataURL('image/webp', 0.78);
        if (result.startsWith('data:image/webp;') && result.length <= 48000)
          return result;
      }
      throw new Error('Try a smaller image.');
    } finally {
      bitmap.close();
    }
  }
}
