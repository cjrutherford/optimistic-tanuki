// Keep the outside edges of each layout fixed. Trade space only between
// adjacent regions, so neither the brand nor the CTA can be pushed off-page.
type Rect = [number, number, number, number];
const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export function lineCount(
  value: string,
  width: number,
  measure: (s: string) => number
) {
  return value.split('\n').reduce((sum, para) => {
    let line = '',
      count = 1;
    for (const word of para.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && measure(next) > width) {
        count++;
        line = word;
      } else line = next;
    }
    return sum + count;
  }, 0);
}
export function panelImageHeight(
  lines: number,
  aspect: number,
  cover: boolean
) {
  const ideal = cover ? 1190 : 1310;
  const crop = clamp((aspect - 1) * 110, -80, 120);
  return Math.round(clamp(ideal + (6 - lines) * 72 - crop, 790, 1480));
}
export function balanceLayout(
  title: Rect,
  body: Rect,
  image: Rect | undefined,
  headlineLines: number,
  bodyLines: number
) {
  const titleEnd = title[1] + title[3];
  const gap = body[1] - titleEnd;
  if (gap >= 0 && gap < 0.06) {
    const shift = clamp(
      (headlineLines - 2) * 0.024 - (bodyLines - 3) * 0.014,
      -bodyLimit(title),
      bodyLimit(body)
    );
    title[3] += shift;
    body[1] += shift;
    body[3] -= shift;
  }
  if (!image) return;
  const bottom = image[1] + image[3];
  if (titleEnd <= image[1] && bottom <= body[1]) {
    const extra = clamp((headlineLines - 2) * 0.022, -0.025, 0.055);
    const after = clamp((bodyLines - 3) * 0.017, -0.025, 0.055);
    title[3] += extra;
    image[1] += extra;
    image[3] -= extra + after;
    body[1] -= after;
    body[3] += after;
  } else if (bottom <= title[1] && title[1] - bottom < 0.065) {
    const shift = clamp((headlineLines + bodyLines - 5) * 0.016, -0.035, 0.065);
    image[3] -= shift;
    title[1] -= shift;
    title[3] += shift;
  }
}
function bodyLimit(rect: Rect) {
  return Math.min(0.045, rect[3] * 0.24);
}
