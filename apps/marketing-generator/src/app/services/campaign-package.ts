import { emailDraft } from './email-draft';
import { CampaignAsset, GenerationRequest, MaterialSurface } from '../types';
import { artwork, png, printDocument } from './campaign-document';

export async function campaignPackage(
  request: GenerationRequest,
  designs: CampaignAsset[],
  channels: {
    type: string;
    html: string;
    text: string;
    email?: { subject: string; body: string };
  }[],
  sharedSurface?: MaterialSurface
) {
  const { ZipWriter, BlobWriter, BlobReader, TextReader } = await import(
    '@zip.js/zip.js'
  );
  const zip = new ZipWriter(new BlobWriter('application/zip'), {
    level: 0,
    useWebWorkers: false,
  });
  const shared = sharedSurface
    ? await artwork(request, sharedSurface)
    : undefined;
  if (shared) await zip.add('artwork.png', new BlobReader(await png(shared)));
  const name = (i: number, type: string) =>
    String(i + 1).padStart(2, '0') + '-' + type.replace(/[^a-z0-9-]/gi, '-');
  for (const [i, channel] of channels.entries()) {
    const path = 'copy/' + name(i, channel.type);
    const html = shared
      ? channel.html.replace(
          '<article>',
          '<article><img src="../artwork.png" alt="" style="width:100%;height:auto">'
        )
      : channel.html;
    await zip.add(path + '.html', new TextReader(html));
    await zip.add(path + '.txt', new TextReader(channel.text));
    if (channel.email) {
      const image = shared?.toDataURL('image/jpeg', 0.84).split(',')[1];
      await zip.add(
        path + '.eml',
        new TextReader(
          emailDraft(channel.email.subject, channel.email.body, html, image)
        )
      );
    }
  }
  for (const [i, design] of designs.entries()) {
    const path = 'designs/' + name(i, design.type);
    try {
      const pdf = await printDocument(
        design,
        request,
        shared,
        async (page, blob) => {
          await zip.add(path + '-page-' + page + '.png', new BlobReader(blob));
        }
      );
      await zip.add(path + '.pdf', new BlobReader(pdf));
    } catch (error) {
      throw new Error(
        design.label +
          ' — ' +
          (error instanceof Error
            ? error.message
            : 'Check this design before downloading.')
      );
    }
  }
  return zip.close();
}
