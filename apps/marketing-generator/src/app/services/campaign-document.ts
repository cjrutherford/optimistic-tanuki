import { CampaignAsset, GenerationRequest, MaterialSurface } from '../types';
import { illustration, pigment, subjectFor } from './campaign-art';
import { imageSource, actionUrl } from './export-content';
import { findMaterialFormatPreset } from '../data/material-format-presets';

type Line = {
  value: string;
  x: number;
  y: number;
  size: number;
  bold: boolean;
  color: string;
  width: number;
  action: boolean;
};
type Sheet = {
  background: HTMLCanvasElement;
  lines: Line[];
  dpi: number;
  link: string;
};
function canvas(w: number, h: number) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el;
}
function literal(input: string) {
  const el = document.createElement('textarea');
  el.innerHTML = input.replace(/<[^>]+>/g, ' ').replace(/</g, '&lt;');
  return el.value.replace(/\s+/g, ' ').trim();
}

export function drawArtwork(
  request: GenerationRequest,
  surface: MaterialSurface
) {
  const seed = [
    request.customApp.name,
    request.customApp.category,
    request.customApp.summary,
    request.promotion,
    request.visualDirection,
    ...surface.textBlocks.map((b) => b.value),
  ].join(' ');
  const brand = request.brand;
  return illustration(
    surface.artSubject && surface.artSubject !== 'auto'
      ? surface.artSubject
      : subjectFor(seed),
    seed + ':' + (surface.artVersion || 0),
    pigment(brand.primaryColor, '#ed9745'),
    pigment(brand.accentColor, '#8acbb0'),
    pigment(brand.secondaryColor, '#14272d')
  );
}

export async function artwork(
  request: GenerationRequest,
  surface: MaterialSurface
) {
  const slot = surface.imageSlots[0];
  if (!slot || !(slot.imageBase64 || slot.imageUrl))
    return drawArtwork(request, surface);
  const src = imageSource(slot);
  if (!src)
    throw new Error(
      'Use a valid HTTPS image or clear it to generate an illustration.'
    );
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw new Error(
      'Image unavailable. Choose a file or clear the URL. Remote servers must allow cross-origin image use.'
    );
  }
  const ratio = Math.min(1, 2400 / Math.max(img.width, img.height));
  const result = canvas(
    Math.max(1, Math.round(img.width * ratio)),
    Math.max(1, Math.round(img.height * ratio))
  );
  result.getContext('2d')!.drawImage(img, 0, 0, result.width, result.height);
  return result;
}

function cover(
  c: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.max(w / image.width, h / image.height);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.drawImage(
    image,
    x + (w - image.width * scale) / 2,
    y + (h - image.height * scale) / 2,
    image.width * scale,
    image.height * scale
  );
  c.restore();
}
function font(size: number, bold: boolean) {
  return (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
}

export function compose(
  asset: CampaignAsset,
  surface: MaterialSurface,
  request: GenerationRequest,
  art: HTMLCanvasElement,
  sharedPicture = false
): Sheet {
  const spec = findMaterialFormatPreset(asset.type, asset.formatId);
  if (!spec) throw new Error('Choose a supported print or ad size.');
  const w = spec.width,
    h = spec.height;
  const background = canvas(w, h);
  const c = background.getContext('2d')!;
  const accent = pigment(request.brand.primaryColor, '#ed9745');
  const bar = pigment(request.brand.secondaryColor, '#14272d');
  const [red, green, blue] = [1, 3, 5].map((i) => {
    const channel = parseInt(bar.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const barText =
    0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.179
      ? '#000000'
      : '#ffffff';
  const paper = '#fffaf0',
    ink = '#14272d';
  c.fillStyle = paper;
  c.fillRect(0, 0, w, h);
  const strip = w / h > 4,
    side = w / h > 1.25;
  const margin = Math.round(Math.min(w, h) * 0.055);
  const hasPhoto =
    sharedPicture ||
    !!(surface.imageSlots[0]?.imageBase64 || surface.imageSlots[0]?.imageUrl);
  const picture = side
    ? Math.round(w * (strip ? 0.22 : 0.36))
    : Math.round(
        h *
          (asset.type === 'brochure'
            ? 0.31
            : hasPhoto && w === h
            ? Math.min(0.58, Math.max(0.435, art.height / art.width))
            : 0.435)
      );
  if (side && !strip) {
    c.fillStyle = pigment(request.brand.primaryColor, '#ed9745');
    c.fillRect(w - picture, 0, picture, h / 2);
    c.fillStyle = pigment(request.brand.secondaryColor, '#14272d');
    c.fillRect(w - picture, h / 2, picture, h / 2);
    const framedHeight = hasPhoto
      ? Math.min(h, (picture * art.height) / art.width)
      : picture * 0.8;
    cover(c, art, w - picture, (h - framedHeight) / 2, picture, framedHeight);
  } else if (side) cover(c, art, w - picture, 0, picture, h);
  else if (
    asset.type === 'brochure' &&
    !hasPhoto &&
    !surface.artVersion &&
    surface.type !== 'front'
  ) {
    // Detail panels use distinct crops of the art. Explicit user selections always take precedence.
    const left = surface.type === 'inside-left';
    c.drawImage(
      art,
      left ? 200 : 1200,
      surface.type === 'back' ? 50 : 330,
      1050,
      760,
      0,
      0,
      w,
      picture
    );
  } else if (
    sharedPicture &&
    asset.type === 'brochure' &&
    surface.type.startsWith('inside-')
  ) {
    // Treat the two interior photo windows as opposite ends of a panorama.
    const windowWidth = Math.min(art.width, (art.height * w) / picture);
    c.drawImage(
      art,
      surface.type === 'inside-left' ? 0 : art.width - windowWidth,
      0,
      windowWidth,
      art.height,
      0,
      0,
      w,
      picture
    );
  } else cover(c, art, 0, 0, w, picture);
  c.fillStyle = accent;
  if (side)
    c.fillRect(
      w - picture - Math.ceil(margin * 0.2),
      0,
      Math.ceil(margin * 0.2),
      h
    );
  else c.fillRect(0, picture, w, Math.ceil(margin * 0.15));
  const width = (side ? w - picture : w) - 2 * margin;
  const top = side ? margin : picture + margin * 0.75;
  const bottom = h - margin;
  const blocks = surface.textBlocks
    .map((b) => ({ ...b, value: literal(b.value) }))
    .filter((b) => b.value);
  if (!blocks.length) throw new Error('Add some text to this design first.');
  const contact = blocks.find((b) => b.role === 'contact')?.value;
  const rows = blocks.filter((b) => b.role !== 'contact' && b.role !== 'cta');
  const action = blocks.find((b) => b.role === 'cta');
  if (
    contact &&
    !rows.some((row) => row.role === 'headline' && row.value === contact)
  ) {
    const main = rows.find((b) => b.role === 'headline');
    if (main?.value.startsWith(contact + ' — '))
      main.value = main.value.slice(contact.length + 3);
    rows.unshift({ id: 'brand', role: 'contact', label: '', value: contact });
  }
  if (action) rows.push(action);
  const link = actionUrl(request.destination);
  const lines: Line[] = [];
  const unit = Math.min(w, h) * (asset.type === 'brochure' ? 1.54 : 1);
  for (let factor = 1; factor >= 0.32; factor -= 0.025) {
    lines.length = 0;
    let y = top;
    for (const row of rows) {
      const headline = row.role === 'headline',
        cta = row.role === 'cta',
        brand = row.role === 'contact';
      const size = Math.round(
        unit *
          factor *
          (strip
            ? headline
              ? 0.22
              : 0.124
            : headline
            ? 0.078
            : brand
            ? 0.027
            : cta
            ? 0.039
            : 0.034)
      );
      const bold = headline || cta || brand;
      c.font = font(size, bold);
      const pad = cta ? size * 0.55 : 0;
      y += pad;
      const max = width - pad * 2;
      let line = '';
      const push = () => {
        if (!line) return;
        y += size;
        lines.push({
          value: line,
          x: margin + pad,
          y,
          size,
          bold,
          color: cta ? barText : ink,
          width: c.measureText(line).width,
          action: cta,
        });
        y += size * 0.19;
        line = '';
      };
      for (const word of row.value.split(' ')) {
        if (line && c.measureText(line + ' ' + word).width > max) push();
        if (c.measureText(word).width > max) {
          for (const char of word) {
            if (c.measureText(line + char).width > max) push();
            line += char;
          }
        } else line += (line ? ' ' : '') + word;
      }
      push();
      y += pad + size * (strip ? 0.18 : 0.48);
    }
    const end = lines[lines.length - 1];
    if (end.y + end.size * (end.action ? 0.75 : 0.2) <= bottom) {
      if (end.action) {
        const group = lines.filter((l) => l.action);
        const delta = bottom - end.size * 0.75 - end.y;
        group.forEach((line) => (line.y += delta));
        c.fillStyle = bar;
        const start = group[0].y - end.size * 1.5;
        c.fillRect(margin, start, width, bottom - start);
      }
      return { background, lines, dpi: spec.dpi || 96, link };
    }
  }
  throw new Error(
    'This copy is too long for the selected size. Shorten the headline or body to export it without clipping.'
  );
}

export function paint(sheet: Sheet) {
  const bg = sheet.background;
  const out = canvas(bg.width, bg.height);
  const c = out.getContext('2d')!;
  c.drawImage(bg, 0, 0);
  for (const l of sheet.lines) {
    c.font = font(l.size, l.bold);
    c.fillStyle = l.color;
    c.fillText(l.value, l.x, l.y);
  }
  return out;
}

export function png(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG creation failed.'))),
      'image/png'
    )
  );
}

// Four editable panels and two full-art panels, imposed on US Letter landscape.
async function* spreads(
  asset: CampaignAsset,
  request: GenerationRequest,
  shared?: HTMLCanvasElement
) {
  if (asset.type !== 'brochure') {
    for (const surface of asset.surfaces)
      yield compose(
        asset,
        surface,
        request,
        shared ?? (await artwork(request, surface)),
        !!shared
      );
    return;
  }
  for (const order of [
    [null, 'back', 'front'],
    ['inside-left', null, 'inside-right'],
  ]) {
    const background = canvas(3300, 2550),
      c = background.getContext('2d')!;
    const lines: Line[] = [];
    for (const [index, type] of order.entries()) {
      const panel = asset.surfaces.find((s) => s.type === (type || order[2]));
      if (!panel) throw new Error('The brochure is missing a panel.');
      const offset = index * 1100;
      if (!type) {
        // Extend the campaign palette across the folds without repeating the hero picture.
        c.save();
        c.beginPath();
        c.rect(offset, 0, 1100, 2550);
        c.clip();
        c.translate(offset, 0);
        const colors = [
          pigment(request.brand.primaryColor, '#ed9745'),
          pigment(request.brand.secondaryColor, '#14272d'),
          pigment(request.brand.accentColor, '#8acbb0'),
          '#fffaf0',
        ];
        c.fillStyle = colors[index];
        c.fillRect(0, 0, 1100, 2550);
        for (let ring = 0; ring < 13; ring++) {
          c.beginPath();
          c.arc(index ? 0 : 1100, 1275, 1450 - ring * 110, 0, Math.PI * 2);
          c.fillStyle = colors[(ring + index + 1) % 4];
          c.fill();
        }
        c.restore();
        continue;
      }
      const sheet = compose(
        asset,
        panel,
        request,
        shared ?? (await artwork(request, panel)),
        !!shared
      );
      c.drawImage(sheet.background, offset, 0);
      lines.push(
        ...sheet.lines.map((line) => ({ ...line, x: line.x + offset }))
      );
    }
    yield { background, lines, dpi: 300, link: actionUrl(request.destination) };
  }
}

export async function printDocument(
  asset: CampaignAsset,
  request: GenerationRequest,
  shared?: HTMLCanvasElement,
  onPage?: (page: number, blob: Blob) => Promise<void>
) {
  const { PDFDocument, StandardFonts, rgb, PDFName, PDFString } = await import(
    'pdf-lib'
  );
  const pdf = await PDFDocument.create();
  pdf.setTitle(asset.label);
  pdf.setCreator('Signal Foundry');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const strong = await pdf.embedFont(StandardFonts.HelveticaBold);
  for await (const sheet of spreads(asset, request, shared)) {
    if (onPage) await onPage(pdf.getPageCount() + 1, await png(paint(sheet)));
    const scale = 72 / sheet.dpi;
    const width = sheet.background.width * scale,
      height = sheet.background.height * scale;
    const page = pdf.addPage([width, height]);
    const supported = sheet.lines.every((l) => {
      try {
        regular.encodeText(l.value);
        return true;
      } catch {
        return false;
      }
    });
    const bytes = await (
      await png(supported ? sheet.background : paint(sheet))
    ).arrayBuffer();
    page.drawImage(await pdf.embedPng(bytes), { x: 0, y: 0, width, height });
    for (const l of sheet.lines) {
      const f = l.bold ? strong : regular;
      const x = l.x * scale,
        y = height - l.y * scale;
      if (supported) {
        const size =
          scale * Math.min(l.size, l.width / f.widthOfTextAtSize(l.value, 1));
        const [r, g, b] = [1, 3, 5].map(
          (i) => parseInt(l.color.slice(i, i + 2), 16) / 255
        );
        page.drawText(l.value, { font: f, x, y, size, color: rgb(r, g, b) });
      }
      if (l.action && sheet.link) {
        const annotation = pdf.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [
            x,
            y - l.size * scale * 0.25,
            x + l.width * scale,
            y + l.size * scale,
          ],
          Border: [0, 0, 0],
          A: {
            Type: 'Action',
            S: 'URI',
            URI: PDFString.of(
              sheet.link.replace(/\(/g, '%28').replace(/\)/g, '%29')
            ),
          },
        });
        page.node.addAnnot(pdf.context.register(annotation));
      }
    }
  }
  return new Blob([new Uint8Array(await pdf.save())], {
    type: 'application/pdf',
  });
}
