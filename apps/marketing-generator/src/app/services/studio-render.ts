import { lineCount, balanceLayout } from './studio-layout';
import {
  blueprint,
  styles,
  issues,
  labels,
  Piece,
  Field,
  Layer,
} from './studio';
import { illustration, subjectFor } from './campaign-art';
import { contrast } from './campaign-palette';
import { png } from './campaign-document';
import { emailContent } from './studio-email';
import { mark } from './studio-graphics';
import {
  visibleDestination,
  dimensions,
  eventLine,
  printFormat,
} from './studio-formats';
import { printSides } from './studio-print';
import { actionUrl } from './export-content';

type Rect = [number, number, number, number];
export interface Proof {
  canvas: HTMLCanvasElement;
  inside?: HTMLCanvasElement;
  areas: Partial<Record<Layer, Rect>>;
  errors: string[];
  warnings: string[];
}
async function decode(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
function luminance(hex: string) {
  const linear = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
export async function render(p: Piece, thumb = false): Promise<Proof> {
  const canvas = document.createElement('canvas');
  const f = dimensions(p);
  canvas.width = thumb ? 440 : f.width;
  canvas.height = Math.round((canvas.width * f.height) / f.width);
  const c = canvas.getContext('2d')!;
  const errors = issues(p),
    warnings: string[] = [];
  const areas: Proof['areas'] = {};

  const wide = f.width > f.height,
    square = p.format === 'social' && f.width === f.height;
  const style = p.style,
    center = [1, 5, 6, 7].includes(style);
  const hasArt = !!p.photo || p.illustrate;
  const paper = p.paper,
    ink = p.ink,
    accent = p.accent;
  const a = luminance(ink) + 0.05,
    b = luminance(paper) + 0.05;
  if (Math.max(a, b) / Math.min(a, b) < 4.5)
    errors.push('Increase contrast between text and paper.');
  if (p.format === 'email' && !thumb)
    return { canvas, areas, errors, warnings };
  if (p.format === 'brochure' || p.format === 'card')
    return printSides(p, { canvas, areas, errors, warnings });
  const W = 1000,
    H = (1000 * f.height) / f.width;
  c.scale(canvas.width / W, canvas.height / H);
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  fill(paper, 0, 0, W, H);
  let picture: Rect = [0, 0.34, 1, 0.37],
    title: Rect = [0.065, 0.105, 0.87, 0.21],
    body: Rect = [0.065, 0.735, 0.87, 0.123],
    name: Rect = [0.065, 0.035, 0.87, 0.052],
    action: Rect = [0.065, 0.887, 0.87, 0.078];
  switch (style) {
    case 1:
      picture = [0.105, 0.12, 0.79, 0.4];
      title = [0.08, 0.55, 0.84, 0.16];
      c.strokeStyle = accent;
      c.lineWidth = 2;
      c.strokeRect(24, 24, W - 48, H - 48);
      break;
    case 2:
      picture = [0, 0.1, 1, 0.39];
      title = [0.05, 0.5, 0.9, 0.22];
      fill(accent, 0, 0, 24, H);
      break;
    case 3:
      picture = [0.38, 0.12, 0.56, 0.57];
      title = [0.06, 0.13, 0.29, 0.54];
      body = [0.06, 0.73, 0.88, 0.13];
      break;
    case 4:
      picture = [0, 0.32, 0.93, 0.38];
      fill(accent, 943, 0, 57, H);
      break;
    case 5:
      picture = [0.08, 0.29, 0.84, 0.42];
      title = [0.05, 0.1, 0.9, 0.18];
      break;
    case 6:
      picture = [0.15, 0.105, 0.7, 0.41];
      title = [0.055, 0.53, 0.89, 0.18];
      break;
    case 7:
      picture = [0.06, 0.305, 0.88, 0.395];
      title = [0.06, 0.1, 0.88, 0.19];
      break;
    case 8:
      picture = [0, 0, 1, 0.39];
      name = [0.065, 0.414, 0.87, 0.055];
      title = [0.065, 0.48, 0.87, 0.216];
      fill(accent, 0, 0.39 * H, 1000, 10);
      break;
    case 9:
      picture = [0, 0.39, 1, 0.31];
      title = [0.05, 0.105, 0.9, 0.264];
      fill(accent, 0, 0, W, 16);
      break;
  }
  if (square && hasArt) {
    picture = [0, 0.12, 0.48, 0.69];
    name = [0.05, 0.025, 0.9, 0.07];
    title = [0.52, 0.145, 0.43, 0.32];
    body = [0.52, 0.49, 0.43, 0.3];
    action = [0.05, 0.845, 0.9, 0.11];
  }
  if (wide && hasArt) {
    const left = style % 2 === 0,
      x = left ? 0.47 : 0.045;
    picture = [left ? 0 : 0.58, 0, 0.42, 1];
    name = [x, 0.06, 0.485, 0.09];
    title = [x, 0.19, 0.485, 0.29];
    body = [x, 0.51, 0.485, 0.22];
    action = [x, 0.775, 0.485, 0.155];
  }
  if (!hasArt) {
    name = [0.07, 0.06, 0.86, 0.085];
    title = [0.07, 0.19, 0.86, 0.33];
    body = [0.07, 0.56, 0.86, 0.21];
    action = [0.07, 0.815, 0.86, 0.115];
    fill(accent, 70, 0.16 * H, 140, 6);
  }
  const banner = f.width / f.height > 4;
  if (banner) {
    if (
      p.event &&
      (!p.headline.includes(p.eventDate) || !p.headline.includes(p.venue))
    )
      errors.push(
        'Include the date and venue in the banner headline or choose a larger ad.'
      );
    picture = [0, 0, 0.18, 1];
    name = [hasArt ? 0.2 : 0.025, 0.03, 0.46, 0.33];
    title = [hasArt ? 0.2 : 0.025, 0.36, 0.46, 0.6];
    action = [0.69, 0.11, 0.29, 0.78];
    if (f.width <= 320) {
      // Give long brand names the full first line on a mobile banner.
      name = [hasArt ? 0.2 : 0.025, 0.015, hasArt ? 0.78 : 0.95, 0.29];
      title = [hasArt ? 0.2 : 0.025, 0.335, hasArt ? 0.435 : 0.61, 0.64];
      action = [0.65, 0.33, 0.34, 0.64];
    }
  }
  if (p.format === 'ad' && p.variant === 1) {
    name = [0.06, 0.025, 0.88, 0.085];
    title = [0.06, 0.125, 0.88, 0.21];
    picture = [0, 0.35, 1, 0.3];
    body = [0.06, 0.66, 0.88, 0.16];
    action = [0.06, 0.835, 0.88, 0.14];
  }
  if (p.format === 'ad' && f.height / f.width > 2) {
    name = [0.06, 0.025, 0.88, 0.08];
    title = [0.06, 0.12, 0.88, 0.22];
    picture = [0, 0.36, 1, 0.26];
    body = [0.06, 0.65, 0.88, 0.19];
    action = [0.06, 0.86, 0.88, 0.12];
  }
  const engineered = style === blueprint;
  const printed = p.format === 'flyer' || p.format === 'poster';
  const destination = visibleDestination(p);
  const qrTarget = printed && p.qr && actionUrl(p.link || p.website);
  const showContact =
    !!destination && !banner && (p.format !== 'ad' || p.variant === 0);
  if (engineered && hasArt) {
    if (p.format === 'poster') {
      picture = [0, 0, 1, 0.51];
      name = [0.125, 0.535, 0.82, 0.045];
      title = [0.055, 0.595, 0.89, 0.175];
      body = [0.06, 0.776, 0.88, 0.085];
      action = [0.055, 0.883, 0.89, 0.09];
    } else if (p.format === 'flyer') {
      name = [0.125, 0.03, 0.82, 0.052];
      title = [0.055, 0.105, 0.89, 0.185];
      picture = [0.055, 0.325, 0.89, 0.365];
      body = [0.055, 0.706, 0.89, 0.135];
      action = [0.055, 0.865, 0.89, 0.105];
    } else if (square) {
      name = [0.119, 0.024, 0.835, 0.057];
      picture = [0, 0.106, 1, 0.43];
      title = [0.05, 0.565, 0.9, 0.155];
      body = [0.05, 0.73, 0.9, 0.103];
      action = [0.05, 0.867, 0.9, 0.094];
    } else if (p.format === 'ad' && p.variant === 0) {
      picture = [0.54, 0, 0.46, 1];
      name = [0.087, 0.05, 0.425, 0.09];
      title = [0.04, 0.205, 0.474, 0.27];
      body = [0.04, 0.5, 0.46, 0.205];
      action = [0.04, 0.736, 0.46, 0.204];
    }
  }
  if (!banner) {
    const measure = (text: string) => c.measureText(text).width;
    c.font =
      '700 ' +
      Math.round((wide ? 48 : square ? 65 : 85) * p.size) +
      'px ' +
      (p.font || styles[style][4]);
    const headingLines = lineCount(p.headline, title[2] * W, measure);
    c.font = wide ? '29px Arial' : '36px Arial';
    const copyLines = lineCount(
      [p.body, eventLine(p)].filter(Boolean).join(' · '),
      body[2] * W,
      measure
    );
    balanceLayout(
      title,
      body,
      hasArt ? picture : undefined,
      headingLines,
      copyLines
    );
  }
  const rect = ([x, y, w, h]: Rect): Rect => [x * W, y * H, w * W, h * H];
  if (hasArt) {
    areas.photo = picture;
    const [x, y, w, h] = rect(picture);
    const image = p.photo
      ? await decode(p.photo)
      : illustration(subjectFor(p.brief), p.name, accent, paper, ink);
    const scale = Math.max(w / image.width, h / image.height) * p.zoom;
    const iw = image.width * scale,
      ih = image.height * scale;
    if (p.photo && (scale * canvas.width) / W > 2.1)
      warnings.push('The cropped photo may look soft at this size.');
    c.save();
    c.beginPath();
    if (style === 6 && !wide && !square)
      c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    else c.roundRect(x, y, w, h, style === 7 ? 70 : style === 5 ? 30 : 0);
    c.clip();
    c.drawImage(image, x - (iw - w) * p.x, y - (ih - h) * p.y, iw, ih);
    c.restore();
  }
  const signature =
    engineered &&
    hasArt &&
    (printed || square || (p.format === 'ad' && p.variant === 0));
  if (signature) {
    if (!p.logo) {
      const size = wide ? 34 : 52;
      mark(
        c,
        wide ? 40 : square ? 50 : 55,
        (name[1] + name[3] / 2) * H - size / 2,
        size,
        accent
      );
    }
    if (p.format === 'poster' || square)
      fill(accent, 0, (picture[1] + picture[3]) * H - 8, W, 8);
    if (p.format === 'flyer') {
      fill(accent, 55, picture[1] * H - 10, 160, 10);
      fill(accent, 55, (picture[1] + picture[3]) * H, 160, 10);
    }
  }
  if (qrTarget) {
    const lib = await import('qrcode');
    const code = document.createElement('canvas');
    await lib.toCanvas(code, qrTarget, { width: 480, margin: 4 });
    const d = Math.min(132, action[3] * H);
    const [x, y, w, h] = rect(action);
    c.drawImage(code, x + w - d, y + (h - d) / 2, d, d);
    action = [action[0], action[1], action[2] - (d + 18) / W, action[3]];
  }
  if (p.logo) {
    const logo = await decode(p.logo);
    const [x, y, , h] = rect(name);
    const w = Math.min(135, (h * logo.width) / logo.height);
    const lh = (w * logo.height) / logo.width;
    c.drawImage(logo, x, y + (h - lh) / 2, w, lh);
    name = [name[0] + (w + 15) / W, name[1], name[2] - (w + 15) / W, name[3]];
  }
  function type(key: Field, r: Rect, maximum: number, minimum: number) {
    areas[key] = r;
    let [x, y, w, h] = rect(r);
    const call = key === 'action',
      display = key === 'headline';
    const value =
      key === 'body'
        ? [p.body, eventLine(p)].filter(Boolean).join(' · ')
        : display && [2, 4, 9].includes(style)
        ? p[key].toUpperCase()
        : p[key];
    if (call) {
      fill(accent, x, y, w, h);
      x += 16;
      w -= 32;
      if (showContact) {
        const limit = wide ? 23 : 29;
        const fontSize = Math.min(limit, Math.floor(h * 0.29));
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = contrast(accent);
        let fs = fontSize;
        do {
          c.font = '500 ' + fs + 'px Arial';
          fs--;
        } while (
          c.measureText(destination).width > w &&
          fs >= Math.max(minText, 16)
        );
        if (c.measureText(destination).width > w || fontSize < minText)
          errors.push('Use a shorter destination link or a larger layout.');
        else c.fillText(destination, x + w / 2, y + h * 0.745);
        h *= 0.61;
      }
      h -= 8;
      y += 4;
    }
    const face = display
      ? p.font || styles[style][4]
      : style === 4
      ? 'monospace'
      : 'Arial';
    const middle = center || call;
    c.fillStyle = call ? contrast(accent) : ink;
    c.textAlign = middle ? 'center' : 'left';
    c.textBaseline = 'middle';
    for (let size = Math.round(maximum); size >= minimum; size--) {
      c.font =
        (display && style === 1 ? 'italic ' : '') +
        (key === 'body' || (display && style === 3) ? '400 ' : '700 ') +
        size +
        'px ' +
        face;
      const lines: string[] = [];
      let line = '';
      for (const word of value.trim().split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (line && c.measureText(next).width > w) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
      const step = size * (display ? 1.06 : 1.2);
      if (
        lines.length * step > h ||
        lines.some((l) => c.measureText(l).width > w)
      )
        continue;
      lines.forEach((l, i) =>
        c.fillText(
          l,
          x + (middle ? w / 2 : 0),
          y + h / 2 + (i - (lines.length - 1) / 2) * step
        )
      );
      return;
    }
    errors.push(
      'Shorten ' + labels[key].toLowerCase() + ' or choose a different layout.'
    );
  }
  // A small ad still needs legible copy at its actual output size.
  const minText = p.format === 'ad' ? Math.ceil((10 * W) / f.width) : 0;
  if (p.name.trim().toLowerCase() !== p.headline.trim().toLowerCase()) {
    type(
      'name',
      name,
      Math.max(minText, signature ? (wide ? 23 : 34) : wide ? 32 : 42),
      Math.max(minText, wide ? 17 : 20)
    );
  }
  type(
    'headline',
    title,
    (signature
      ? wide
        ? 62
        : square
        ? 76
        : p.format === 'poster'
        ? 145
        : 106
      : wide
      ? 67
      : square
      ? 87
      : style === 9
      ? 145
      : 110) * p.size,
    Math.max(minText, wide ? 25 : 31)
  );
  if (!banner)
    type(
      'body',
      body,
      Math.max(minText, wide ? 35 : 45),
      Math.max(minText, wide ? 20 : 22)
    );
  else
    warnings.push(
      'Banner uses name, headline and action only. Include essential details in these fields.'
    );
  type(
    'action',
    action,
    Math.max(minText, showContact ? (wide ? 30 : 40) : wide ? 35 : 44),
    Math.max(minText, wide ? 17 : 20)
  );
  if (p.format === 'ad' && p.maxKB && !thumb && Number(p.maxKB) > 0) {
    const kb = (await png(canvas)).size / 1024;
    if (kb > Number(p.maxKB))
      errors.push(
        'PNG is ' +
          Math.ceil(kb) +
          ' KB. Simplify the art or adjust your limit.'
      );
  }
  return { canvas, areas, errors, warnings };
}
export async function output(
  p: Piece,
  proof: Proof,
  kind: 'pdf' | 'png' | 'eml' | 'txt' | 'html',
  side?: 'front' | 'back'
) {
  if (proof.errors.length) throw Error(proof.errors.join(' '));
  const url = actionUrl(p.link) || actionUrl(p.website);
  if (kind === 'txt')
    return new Blob(
      [[p.caption, eventLine(p), p.hashtags].filter(Boolean).join('\n')],
      { type: 'text/plain' }
    );
  if (kind === 'eml' || kind === 'html')
    return new Blob([emailContent(p, kind === 'eml')], {
      type: kind === 'eml' ? 'message/rfc822' : 'text/html',
    });
  const image = await png(proof.canvas);
  if (kind === 'png') return image;
  const { PDFDocument, PDFName, PDFString, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const scale = printFormat(p.format) ? 72 / 300 : 72 / 96;
  const width = proof.canvas.width * scale,
    height = proof.canvas.height * scale;
  const bleed = printFormat(p.format) && p.bleed ? 9 : 0;
  async function addSheet(bytes: ArrayBuffer) {
    const page = pdf.addPage([width + 2 * bleed, height + 2 * bleed]);
    if (bleed) {
      page.setTrimBox(bleed, bleed, width, height);
      page.setBleedBox(0, 0, width + 2 * bleed, height + 2 * bleed);
      page.drawRectangle({
        width: width + 2 * bleed,
        height: height + 2 * bleed,
        color: rgb(
          ...([1, 3, 5].map(
            (i) => parseInt(p.paper.slice(i, i + 2), 16) / 255
          ) as [number, number, number])
        ),
      });
    }
    page.drawImage(await pdf.embedPng(bytes), {
      x: bleed,
      y: bleed,
      width,
      height,
    });
    return page;
  }
  const page = await addSheet(
    await (side === 'back' && proof.inside
      ? await png(proof.inside)
      : image
    ).arrayBuffer()
  );
  if (url && proof.areas.action) {
    const [x, y, w, h] = proof.areas.action;
    const annotation = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [
          bleed + x * width,
          bleed + (1 - y - h) * height,
          bleed + (x + w) * width,
          bleed + (1 - y) * height,
        ],
        Border: [0, 0, 0],
        A: { S: 'URI', URI: PDFString.of(url) },
      })
    );
    page.node.set(PDFName.of('Annots'), pdf.context.obj([annotation]));
  }
  if (proof.inside && !side)
    await addSheet(await (await png(proof.inside)).arrayBuffer());
  return new Blob([new Uint8Array(await pdf.save())], {
    type: 'application/pdf',
  });
}
