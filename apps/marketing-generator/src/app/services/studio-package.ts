import { Piece, formats } from './studio';
import { render, output } from './studio-render';
export async function campaignArchive(pieces: Piece[], selected: number[]) {
  const { ZipWriter, BlobWriter, BlobReader } = await import('@zip.js/zip.js');
  const archive = new ZipWriter(new BlobWriter('application/zip'), {
    level: 0,
    useWebWorkers: false,
  });
  const art = new Set<string>();
  for (const index of new Set(selected)) {
    const p = pieces[index];
    const proof = await render(p);
    if (p.pending || proof.errors.length)
      throw Error(
        formats[p.format].label + ' — ' + (p.pending || proof.errors.join(' '))
      );
    const folder =
      p.format === 'social'
        ? 'Social'
        : p.format === 'email'
        ? 'Email'
        : p.format === 'ad'
        ? 'Ads'
        : 'Print';
    const prefix = folder + '/' + (index + 1) + '-' + p.format;
    const add = async (
      ext: Parameters<typeof output>[2],
      side?: 'front' | 'back'
    ) =>
      archive.add(
        prefix + (side ? '-' + side : '') + '.' + ext,
        new BlobReader(await output(p, proof, ext, side))
      );
    switch (p.format) {
      case 'email':
        await add('html');
        await add('eml');
        break;
      case 'social':
        await add('png');
        await add('txt');
        break;
      case 'ad':
        await add('png');
        break;
      case 'card':
        await add('pdf', 'front');
        await add('pdf', 'back');
        break;
      default:
        await add('pdf');
    }
    for (const [key, src] of Object.entries({
      hero: p.photo,
      logo: p.logo,
      ...(p.format === 'brochure' ? p.panelPhotos : {}),
    })) {
      if (!src || art.has(src) || !/^data:image\/jpeg;base64,/.test(src))
        continue;
      art.add(src);
      const bytes = Uint8Array.from(atob(src.split(',')[1]), (v) =>
        v.charCodeAt(0)
      );
      await archive.add(
        'Artwork/' + (index + 1) + '-' + key + '.jpg',
        new BlobReader(new Blob([bytes], { type: 'image/jpeg' }))
      );
    }
  }
  return archive.close();
}
