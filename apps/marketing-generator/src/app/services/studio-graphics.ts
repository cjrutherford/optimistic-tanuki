// Shared drawing primitives for the print and canvas renderers. Coordinates are
// local to the mark so it stays sharp at every export resolution.
export function mark(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    const left = i * 27;
    c.moveTo(left, 86);
    c.lineTo(left + 22, 86);
    c.lineTo(left + 46, 14);
    c.lineTo(left + 24, 14);
    c.closePath();
    c.fill();
  }
  c.restore();
}
export function trace(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  color: string,
  step: number
) {
  c.save();
  c.translate(x, y);
  c.scale(width / 800, width / 800);
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = 6;
  const routes = [
    [0, 170, 305, 170, 475, 0, 800, 0],
    [0, 85, 345, 85, 515, 255, 800, 255],
    [0, 255, 255, 255, 425, 85, 800, 85],
  ];
  routes.forEach((points, i) => {
    c.globalAlpha = i === step ? 1 : 0.3;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let k = 2; k < points.length; k += 2)
      c.lineTo(points[k], points[k + 1]);
    c.stroke();
    c.beginPath();
    c.arc(points[2], points[3], 18, 0, 2 * Math.PI);
    c.fill();
    c.beginPath();
    c.arc(points[4], points[5], 14, 0, 2 * Math.PI);
    c.fill();
  });
  c.restore();
}
