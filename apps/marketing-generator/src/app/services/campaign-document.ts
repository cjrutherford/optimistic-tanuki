import { campaignColors, contrast } from './campaign-palette';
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
  serif: boolean;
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
function font(size: number, bold: boolean, serif = false) {
  if (serif) return 'bold ' + size + 'px "Times New Roman", serif';
  return (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
}

export function compose(
  asset: CampaignAsset,
  surface: MaterialSurface,
  request: GenerationRequest,
  art: HTMLCanvasElement,
  panorama?: 'inside-left' | 'middle' | 'inside-right'
): Sheet {
  const spec = findMaterialFormatPreset(asset.type, asset.formatId);
  if (!spec) throw new Error('Choose a supported print or ad size.');
  const w = spec.width,
    h = spec.height;
  const background = canvas(w, h);
  const c = background.getContext('2d')!;
  const { primary, dark, detail } = campaignColors(request.brand);
  const paper = '#fffaf0',
    ink = '#14272d';
  const lines: Line[] = [];
  const blocks = surface.textBlocks
    .map((b) => ({ ...b, value: literal(b.value) }))
    .filter((b) => b.value);
  if (!blocks.length) throw new Error('Add some text to this design first.');
  type Role = MaterialSurface['textBlocks'][number]['role'];
  const copy = (role: Role) =>
    blocks
      .filter((b) => b.role === role)
      .map((b) => b.value)
      .join(' ');
  const name = copy('contact');
  const title = copy('headline');
  const headline =
    name && title.startsWith(name + ' — ')
      ? title.slice(name.length + 3)
      : title;
  const brand = name === headline ? '' : name;
  const supporting = copy('subheadline'),
    body = copy('body'),
    action = copy('cta');
  const rect = (
    color: string,
    x: number,
    y: number,
    width: number,
    height: number
  ) => {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  };
  const photo = (x: number, y: number, width: number, height: number) =>
    cover(c, art, x, y, width, height);
  const arc = (
    x: number,
    y: number,
    r: number,
    color: string,
    weight: number
  ) => {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.stroke();
  };
  // Coordinates are native pixels in each format preset. Fit each text area
  // independently so a long phone number never shrinks the entire design.
  function text(
    value: string,
    x: number,
    y: number,
    width: number,
    height: number,
    max: number,
    color: string,
    style: 'body' | 'bold' | 'display' | 'action' = 'body',
    center = false
  ) {
    if (!value) return;
    const bold = style !== 'body',
      serif =
        request.brand.treatment === 'editorial'
          ? style !== 'action' && bold
          : request.brand.treatment !== 'bold' && style === 'display';
    for (let size = max; size >= Math.max(13, Math.round(max * 0.38)); size--) {
      c.font = font(size, bold, serif);
      const parts: string[] = [];
      let current = '';
      for (const word of value.split(' ')) {
        const candidate = current ? current + ' ' + word : word;
        if (c.measureText(candidate).width <= width) {
          current = candidate;
          continue;
        }
        if (current) parts.push(current);
        current = '';
        for (const char of word) {
          if (current && c.measureText(current + char).width > width) {
            parts.push(current);
            current = '';
          }
          current += char;
        }
      }
      if (current) parts.push(current);
      const step = size * (bold ? 1.09 : 1.2);
      const used = step * parts.length;
      if (used > height) continue;
      parts.forEach((value, i) => {
        const measured = c.measureText(value).width;
        lines.push({
          value,
          x: x + (center ? (width - measured) / 2 : 0),
          y: y + (height - used) / 2 + size * 0.86 + i * step,
          size,
          bold,
          serif,
          color,
          width: measured,
          action: style === 'action',
        });
      });
      return;
    }
    throw new Error(
      'Shorten “' +
        value.slice(0, 35) +
        '…” to fit this design without clipping.'
    );
  }
  const band = (
    color: string,
    x: number,
    y: number,
    width: number,
    height: number,
    size: number
  ) => {
    if (!action) return;
    rect(color, x, y, width, height);
    if (request.brand.treatment === 'bold')
      rect(detail, x, y, Math.max(4, Math.round(size * 0.18)), height);
    text(
      action,
      x + size * 0.55,
      y,
      width - size * 1.1,
      height,
      size,
      contrast(color),
      'action',
      true
    );
  };
  rect(paper, 0, 0, w, h);
  const light = contrast(dark),
    onPrimary = contrast(primary);
  if (panorama) {
    // Common details live on the middle fold. Each side keeps its own pitch.
    if (panorama === 'middle') {
      rect(primary, 0, 0, w, 1050);
      text(brand, 74, 86, 952, 250, 96, onPrimary, 'bold', true);
      text(supporting, 78, 345, 944, 273, 67, onPrimary, 'body', true);
      band(dark, 75, 676, 950, 258, 70);
    } else {
      const left = panorama === 'inside-left';
      rect(left ? paper : dark, 0, 0, w, 1050);
      rect(left ? primary : detail, 74, 96, 172, 22);
      text(headline, 72, 163, 956, 385, 128, left ? ink : light, 'display');
      text(body, 78, 559, 944, 381, 73, left ? ink : light);
    }
  } else if (
    asset.type === 'flyer' &&
    request.brand.treatment === 'editorial'
  ) {
    text(brand, 70, 40, 1135, 104, 65, ink, 'display', true);
    rect(primary, 70, 170, 1135, 8);
    photo(70, 212, 1135, 636);
    text(headline, 70, 875, 1135, 270, 124, ink, 'display', true);
    text(supporting, 70, 1150, 1135, 84, 46, ink, 'bold', true);
    text(body, 70, 1240, 1135, 156, 43, ink, 'body', true);
    rect(detail, 70, 1430, 1135, 6);
    text(action, 70, 1450, 1135, 136, 53, ink, 'action', true);
  } else if (asset.type === 'flyer') {
    // Magazine cover with a masthead, editorial headline and photo spread.
    rect(dark, 0, 0, w, 136);
    rect(primary, 72, 48, 40, 40);
    rect(detail, 96, 70, 24, 24);
    text(brand, 148, 20, 1050, 96, 47, light, 'bold');
    text(headline, 68, 156, 1140, 288, 139, ink, 'display');
    photo(68, 474, 1139, 645);
    rect(primary, 68, 1119, 1139, 15);
    text(supporting, 70, 1160, 1130, 86, 43, ink, 'bold');
    text(body, 70, 1250, 1130, 151, 44, ink);
    band(dark, 68, 1440, 1139, 144, 53);
  } else if (asset.type === 'web-ad' && w > h) {
    // Billboard with a separate action zone for quick scanning.
    rect(dark, 0, 0, w, h);
    photo(0, 0, 315, h);
    rect(detail, 315, 0, 9, h);
    text(brand, 352, 8, 730, 32, 25, light, 'bold');
    text(headline, 350, 40, 730, 60, 51, light, 'bold');
    text(
      [supporting, body].filter(Boolean).join(' · '),
      352,
      102,
      728,
      67,
      25,
      light
    );
    band(primary, 1100, 22, 332, 136, 32);
  } else if (asset.type === 'web-ad') {
    // Square poster with an inset photograph and a bold color field.
    rect(dark, 0, 0, w, h);
    rect(primary, 0, 0, w, 362);
    text(brand, 48, 5, 980, 86, 40, onPrimary, 'bold', true);
    photo(48, 94, 984, 554);
    rect(detail, 48, 648, 984, 10);
    text(headline, 38, 674, 1004, 125, 87, light, 'bold', true);
    text(
      [supporting, body].filter(Boolean).join(' · '),
      54,
      806,
      972,
      116,
      34,
      light,
      'body',
      true
    );
    band(primary, 100, 946, 880, 98, 41);
  } else if (asset.type === 'business-card') {
    if (surface.type === 'front') {
      // A vertical color spine and a compact identity block.
      rect(dark, 0, 0, w, h);
      rect(primary, 660, 0, 390, h);
      arc(855, 300, 164, detail, 22);
      arc(855, 300, 205, dark, 12);
      photo(608, 181, 418, 238);
      text(brand, 48, 32, 537, 85, 40, light, 'bold');
      text(headline, 46, 126, 541, 174, 70, light, 'display');
      text(
        [supporting, body].filter(Boolean).join(' · '),
        48,
        307,
        535,
        142,
        31,
        light
      );
      band(primary, 45, 473, 546, 89, 32);
    } else {
      rect(primary, 0, 0, w, 22);
      photo(45, 60, 366, 210);
      text(brand, 447, 46, 556, 62, 33, ink, 'bold');
      text(
        headline,
        445,
        brand ? 115 : 45,
        560,
        brand ? 154 : 225,
        76,
        ink,
        'bold'
      );
      rect(dark, 45, 307, 960, 4);
      text(
        [supporting, body].filter(Boolean).join(' · '),
        48,
        326,
        954,
        105,
        37,
        ink,
        'body',
        true
      );
      band(dark, 45, 455, 960, 101, 41);
    }
  } else if (surface.type === 'front') {
    rect(dark, 0, 0, w, h);
    text(brand, 78, 52, 944, 165, 67, light, 'bold');
    rect(primary, 78, 250, 224, 23);
    text(headline, 70, 313, 960, 654, 159, light, 'display');
    photo(0, 1010, w, 665);
    text(supporting, 76, 1716, 948, 172, 57, light, 'bold');
    text(body, 78, 1900, 944, 298, 57, light);
    band(primary, 75, 2250, 950, 212, 67);
  } else if (surface.type === 'back') {
    rect(primary, 0, 0, w, 1000);
    text(brand, 76, 38, 948, 100, 56, onPrimary, 'bold', true);
    text(headline, 75, 151, 950, 465, 138, onPrimary, 'bold', true);
    photo(76, 680, 948, 540);
    text(supporting, 80, 1300, 940, 293, 64, ink, 'bold', true);
    text(body, 80, 1620, 940, 362, 61, ink, 'body', true);
    band(dark, 75, 2120, 950, 314, 75);
  } else {
    const left = surface.type === 'inside-left';
    const backgroundColor = left ? paper : dark,
      foreground = left ? ink : light;
    rect(backgroundColor, 0, 0, w, h);
    const imageY = left ? 0 : 1700;
    photo(0, imageY, w, 850);
    rect(left ? primary : detail, 0, left ? 850 : 1678, w, 22);
    const start = left ? 920 : 50;
    text(brand, 76, start, 948, 109, 51, foreground, 'bold');
    text(headline, 72, start + 150, 956, 430, 129, foreground, 'display');
    text(body, 78, start + 620, 944, 385, 78, foreground, 'bold');
    text(supporting, 78, start + 1030, 944, 225, 53, foreground);
    band(left ? dark : detail, 75, start + 1310, 950, 230, 64);
  }
  return {
    background,
    lines,
    dpi: spec.dpi || 96,
    link: actionUrl(request.destination),
  };
}

export function paint(sheet: Sheet) {
  const bg = sheet.background;
  const out = canvas(bg.width, bg.height);
  const c = out.getContext('2d')!;
  c.drawImage(bg, 0, 0);
  for (const l of sheet.lines) {
    c.font = font(l.size, l.bold, l.serif);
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
        shared ?? (await artwork(request, surface))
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
    const inside = asset.surfaces.filter((s) => s.type.startsWith('inside-'));
    // Never suppress independently edited details to make a shared spread.
    const common = (s: MaterialSurface) =>
      JSON.stringify(
        s.textBlocks
          .filter((b) => ['contact', 'cta', 'subheadline'].includes(b.role))
          .map((b) => [b.role, b.value])
      );
    const panorama =
      shared &&
      order[0] === 'inside-left' &&
      inside.length === 2 &&
      common(inside[0]) === common(inside[1]);
    for (const [index, type] of order.entries()) {
      const panel = asset.surfaces.find((s) => s.type === (type || order[2]));
      if (!panel) throw new Error('The brochure is missing a panel.');
      const offset = index * 1100;
      if (!type && !panorama) {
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
        panorama
          ? index === 0
            ? 'inside-left'
            : index === 1
            ? 'middle'
            : 'inside-right'
          : undefined
      );
      c.drawImage(sheet.background, offset, 0);
      lines.push(
        ...sheet.lines.map((line) => ({ ...line, x: line.x + offset }))
      );
    }
    if (panorama && shared) {
      // Keep the complete picture across the folds without cropping the subject.
      c.fillStyle = pigment(request.brand.secondaryColor, '#14272d');
      c.fillRect(0, 1050, 3300, 1500);
      const scale = Math.min(3300 / shared.width, 1500 / shared.height);
      const width = shared.width * scale,
        height = shared.height * scale;
      c.drawImage(
        shared,
        (3300 - width) / 2,
        1050 + (1500 - height) / 2,
        width,
        height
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
  const display = await pdf.embedFont(StandardFonts.TimesRomanBold);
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
      const f = l.serif ? display : l.bold ? strong : regular;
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
