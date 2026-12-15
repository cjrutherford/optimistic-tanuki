import { panelImageHeight, lineCount } from './studio-layout';
import { contrast } from './campaign-palette';
import { illustration, subjectFor } from './campaign-art';
import { actionUrl } from './export-content';
import { mark, trace } from './studio-graphics';
import { blueprint, Piece, styles } from './studio';
import {
  visibleDestination,
  eventLine,
  panels,
  defaultPlacement,
} from './studio-formats';
import type { Proof } from './studio-render';
type Box = [number, number, number, number];
export async function loadPhoto(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
function block(
  ctx: CanvasRenderingContext2D,
  value: string,
  [x, y, w, h]: Box,
  max: number,
  min: number,
  color: string,
  face: string,
  top = false,
  bold = false
) {
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  for (let size = max; size >= min; size -= 2) {
    ctx.font = (bold ? '700 ' : '400 ') + size + 'px ' + face;
    const lines: string[] = [];
    for (const para of value.split('\n')) {
      let line = '';
      for (const word of para.trim().split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (line && ctx.measureText(next).width > w) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    if (
      lines.some((l) => ctx.measureText(l).width > w) ||
      lines.length * size * 1.18 > h
    )
      continue;
    lines.forEach((l, i) =>
      ctx.fillText(
        l,
        x,
        top
          ? y + (i + 0.5) * size * 1.18
          : y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.18
      )
    );
    return true;
  }
  return false;
}
function cover(
  c: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  [x, y, w, h]: Box,
  p: Piece
) {
  const ratio = Math.max(w / img.width, h / img.height) * p.zoom;
  const iw = img.width * ratio,
    ih = img.height * ratio;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.drawImage(img, x + (w - iw) * p.x, y + (h - ih) * p.y, iw, ih);
  c.restore();
}
async function logo(
  c: CanvasRenderingContext2D,
  p: Piece,
  x: number,
  y: number,
  max: number
) {
  if (!p.logo) return 0;
  const img = await loadPhoto(p.logo);
  const k = Math.min(max / img.width, max / img.height);
  c.drawImage(img, x, y, img.width * k, img.height * k);
  return img.width * k + 22;
}
export async function printSides(p: Piece, proof: Proof) {
  const { canvas, errors, areas } = proof;
  const inside = (proof.inside = document.createElement('canvas'));
  inside.width = canvas.width;
  inside.height = canvas.height;
  const ctx = (side: HTMLCanvasElement, w: number, h: number) => {
    const c = side.getContext('2d')!;
    c.scale(side.width / w, side.height / h);
    c.fillStyle = p.paper;
    c.fillRect(0, 0, w, h);
    return c;
  };
  const technical = p.style === blueprint;
  const font = p.font || styles[p.style][4];
  const hero = p.photo
    ? await loadPhoto(p.photo)
    : p.illustrate
    ? illustration(subjectFor(p.brief), p.name, p.accent, p.paper, p.ink)
    : undefined;
  if (p.format === 'card') {
    const vertical = p.variant === 1,
      w = vertical ? 600 : 1050,
      h = vertical ? 1050 : 600;
    const front = ctx(canvas, w, h),
      back = ctx(inside, w, h);
    if (hero)
      cover(front, hero, vertical ? [0, 580, 600, 470] : [660, 0, 390, 600], p);
    const inset = await logo(front, p, 60, 65, 98);
    if (technical && !inset) mark(front, 60, 45, 76, p.accent);
    const right = hero && !vertical ? 610 : w - 60;
    if (
      !block(
        front,
        p.name,
        technical && !inset
          ? [60, 143, right - 60, 190]
          : [60 + inset, 60, right - 60 - inset, 155],
        64,
        31,
        p.ink,
        font,
        false,
        technical
      )
    )
      errors.push('Shorten the business name on the card.');
    front.fillStyle = p.accent;
    if (!technical) front.fillRect(60, 241, 135, 10);
    else front.fillRect(60, 364, 100, 6);
    if (
      !block(
        front,
        p.headline,
        technical ? [60, 396, right - 60, 155] : [60, 280, right - 60, 245],
        technical ? 41 : 53,
        30,
        p.ink,
        font
      )
    )
      errors.push('Shorten the card tagline.');
    areas.name = [0, 0, right / w, 240 / h];
    areas.headline = [0, 255 / h, right / w, 270 / h];
    back.fillStyle = p.accent;
    back.fillRect(0, 0, w, technical ? 10 : 22);
    if (technical) back.fillRect(60, 205, 112, 6);
    const qr = p.qr && actionUrl(p.website || p.link);
    const qrSize = vertical ? 236 : 244;
    if (qr) {
      const code = document.createElement('canvas');
      const lib = await import('qrcode');
      await lib.toCanvas(code, qr, { width: qrSize, margin: 4 });
      back.drawImage(code, w - qrSize - 54, vertical ? h - qrSize - 52 : 175);
    }
    const usable = qr && !vertical ? w - qrSize - 156 : w - 120;
    if (
      !block(
        back,
        [p.contact, p.role].filter(Boolean).join('\n'),
        [60, 50, usable, 158],
        technical ? 62 : 54,
        32,
        p.ink,
        font,
        false,
        technical
      )
    )
      errors.push('Shorten the contact name or job title.');
    const details = [p.phone, p.email, p.website, p.address]
      .filter(Boolean)
      .join('\n');
    if (
      !block(
        back,
        details,
        [60, 215, usable, vertical && qr ? 485 : h - 265],
        39,
        28,
        p.ink,
        'Arial'
      )
    )
      errors.push('Shorten the contact details or use a horizontal card.');
    return proof;
  }
  // The tuck panel is 1/16 inch narrower. Mirror its position on the reverse.
  const widths = [
    [1088, 1106, 1106],
    [1106, 1106, 1088],
  ];
  for (const [side, sheet] of [canvas, inside].entries()) {
    const c = ctx(sheet, 3300, 2550);
    let x = 0;
    for (let i = 0; i < 3; i++) {
      const idx = i + side * 3,
        { key, label } = panels[idx],
        w = widths[side][i];
      const bg =
        idx === 1 || idx === 4 ? p.ink : idx === 3 ? p.accent : p.paper;
      const fg = bg === p.ink ? p.paper : bg === p.paper ? p.ink : contrast(bg);
      c.fillStyle = bg;
      c.fillRect(x, 0, w, 2550);
      const layout = p.panelLayouts[key] || defaultPlacement[idx];
      const image = p.panelPhotos[key]
        ? await loadPhoto(p.panelPhotos[key])
        : hero;
      const withPhoto = layout !== 'text' && image;
      const text = [
        p[key],
        idx === 5
          ? [p.action, visibleDestination(p)].filter(Boolean).join('\n')
          : '',
        idx === 0 ? eventLine(p) : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      const coverPanel = idx === 2;
      c.font = coverPanel ? '700 100px ' + font : '64px Arial';
      const lines = lineCount(
        text,
        w - 170,
        (value) => c.measureText(value).width
      );
      const height = withPhoto
        ? panelImageHeight(lines, image!.width / image!.height, coverPanel)
        : 0;
      if (withPhoto)
        cover(
          c,
          image!,
          [x, layout === 'top' ? 0 : 2550 - height, w, height],
          p
        );
      const y = layout === 'top' && withPhoto ? height + 80 : 95;
      const room = withPhoto ? 2340 - height : 2350;
      if (technical && !withPhoto) {
        const inner = idx >= 3;
        const route = visibleDestination(p);
        const panelWidth = w - 170;
        const accent =
          idx === 3
            ? contrast(p.accent)
            : idx === 1 || idx === 4
            ? p.paper
            : p.accent;
        const title = inner
          ? ['The challenge', 'Our approach', 'Next steps'][idx - 3]
          : idx === 1
          ? 'Get in touch'
          : idx === 2
          ? ''
          : 'What we do';
        if (coverPanel) {
          const offset = await logo(c, p, x + 85, 95, 130);
          if (
            !block(
              c,
              p.name,
              [x + 85 + offset, 95, panelWidth - offset, 200],
              70,
              40,
              fg,
              font,
              true,
              true
            )
          )
            errors.push('Shorten the cover name.');
        } else if (inner) {
          block(
            c,
            '0' + (idx - 2),
            [x + 85, 102, panelWidth, 320],
            258,
            192,
            accent,
            font,
            true,
            true
          );
        } else mark(c, x + 85, 120, 165, accent);
        trace(c, x + 85, 530, panelWidth, accent, idx % 3);
        if (title)
          block(
            c,
            title,
            [x + 85, 1030, panelWidth, 180],
            103,
            52,
            fg,
            font,
            true,
            true
          );
        const content = [p[key], idx === 0 ? eventLine(p) : '']
          .filter(Boolean)
          .join('\n');
        if (
          !block(
            c,
            content,
            [x + 85, title ? 1280 : 990, panelWidth, idx === 5 ? 700 : 1100],
            coverPanel ? 138 : 75,
            40,
            fg,
            font,
            true,
            coverPanel
          )
        )
          errors.push('Shorten ' + label.toLowerCase() + '.');
        if (idx === 5) {
          c.fillStyle = accent;
          c.fillRect(x + 85, 2040, panelWidth, 9);
          if (
            !block(
              c,
              [p.action, route].filter(Boolean).join('\n'),
              [x + 85, 2110, panelWidth, 330],
              64,
              36,
              fg,
              font,
              true,
              true
            )
          )
            errors.push('Shorten the action or destination link.');
        }
        x += w;
        continue;
      }
      if (side === 1 && !withPhoto) {
        c.save();
        c.globalAlpha = 0.16;
        c.fillStyle = fg;
        c.font = 'bold 410px Georgia';
        c.textBaseline = 'top';
        c.fillText('0' + (i + 1), x + 70, 205);
        c.restore();
      }
      const offset = coverPanel ? await logo(c, p, x + 85, y, 145) : 0;
      if (
        coverPanel &&
        !block(
          c,
          p.name,
          [x + 85 + offset, y, w - 170 - offset, 215],
          78,
          40,
          fg,
          'Arial'
        )
      )
        errors.push('Shorten the cover name.');
      c.fillStyle = fg;
      c.fillRect(x + 85, y + (coverPanel ? 255 : 20), 158, 10);
      const illustratedTitle =
        technical && withPhoto && !coverPanel && idx !== 1;
      if (illustratedTitle) {
        const title =
          idx === 0
            ? 'What we do'
            : ['01  The challenge', '02  Our approach', '03  Next steps'][
                idx - 3
              ];
        block(
          c,
          title,
          [x + 85, y + 60, w - 170, 110],
          68,
          44,
          fg,
          'Arial',
          true,
          true
        );
      }
      if (
        !block(
          c,
          text,
          [
            x + 85,
            y +
              (coverPanel
                ? 305
                : illustratedTitle
                ? 190
                : !withPhoto && side === 1
                ? 580
                : 80),
            w - 170,
            room -
              (coverPanel
                ? 320
                : illustratedTitle
                ? 210
                : !withPhoto && side === 1
                ? 620
                : 110),
          ],
          coverPanel ? Math.round(133 * p.size) : 82,
          40,
          fg,
          coverPanel ? font : 'Arial',
          false,
          technical && coverPanel
        )
      )
        errors.push('Shorten ' + label.toLowerCase() + ' or choose text only.');
      x += w;
    }
  }
  return proof;
}
