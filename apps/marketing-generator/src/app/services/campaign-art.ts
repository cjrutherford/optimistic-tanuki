export const subjects = [
  { value: 'auto', label: 'Match my campaign' },
  { value: 'cycling', label: 'Bicycle' },
  { value: 'park', label: 'Park and mountains' },
  { value: 'journal', label: 'Notebook and pencil' },
  { value: 'coffee', label: 'Coffee and steam' },
  { value: 'abstract', label: 'Geometric print' },
];

export function subjectFor(text: string) {
  if (/\b(bikes?|bicycles?|cycling|cyclists?)\b/i.test(text)) return 'cycling';
  if (/\b(coffee|café|cafe|espresso|tea)\b/i.test(text)) return 'coffee';
  if (
    /\b(parks?|outdoors?|trails?|garden|cleanup|nature|hiking|forest)\b/i.test(
      text
    )
  )
    return 'park';
  if (
    /\b(notes?|journal|books?|writing|workshop|study|learn|school|library)\b/i.test(
      text
    )
  )
    return 'journal';
  return 'abstract';
}

export function pigment(value: string | undefined, fallback: string) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

// Draw at a fixed design scale. Only the central 900 units carry the subject.
export function illustration(
  subject: string,
  seed: string,
  primary: string,
  accent: string,
  ink: string
) {
  const canvas = document.createElement('canvas');
  canvas.width = 2400;
  canvas.height = 1200;
  const c = canvas.getContext('2d')!;
  c.scale(1.5, 1.5);
  let n = Array.from(seed).reduce(
    (a, b) => (Math.imul(31, a) + b.charCodeAt(0)) | 0,
    173
  );
  const random = () =>
    ((n = (Math.imul(1664525, n) + 1013904223) | 0) >>> 0) / 4294967296;
  const paper = '#fff7df';
  const circle = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const stroke = (path: string, color: string, w: number) => {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke(new Path2D(path));
  };
  const fill = (path: string, color: string) => {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  };
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.fillStyle = primary;
  c.fillRect(0, 0, 1600, 800);
  const sun = 450 + random() * 700;
  circle(sun, 280, 190 + random() * 70, paper);
  c.save();
  c.globalAlpha = 0.28;
  for (let y = 30; y < 330; y += 18)
    for (let x = 0; x < 1600; x += 18)
      if (Math.abs(x - sun) > 300) circle(x, y, 2.5, ink);
  c.restore();
  for (let i = 0; i < 4; i++) {
    const x = Math.round(random() * 1320);
    stroke(
      'M' + x + ' ' + (85 + i * 62) + 'h' + (80 + random() * 180),
      paper,
      9
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = 415 + 120 * i;
    fill(
      'M-20 ' +
        y +
        ' Q340 ' +
        (y - 100 - random() * 240) +
        ' 810 ' +
        y +
        ' T1650 ' +
        (y - 40) +
        ' V820 H-20Z',
      [accent, paper, ink][i]
    );
  }
  c.save();
  c.translate(800, 410);
  c.scale(0.96 + random() * 0.06, 0.96 + random() * 0.06);
  c.translate(-800, -410);
  if (subject === 'cycling') {
    for (const x of [555, 1045]) {
      circle(x, 523, 168, ink);
      circle(x, 523, 147, paper);
      for (let i = 0; i < 14; i++) {
        const a = (i * Math.PI) / 7;
        stroke(
          'M' + x + ' 523l' + 143 * Math.cos(a) + ' ' + 143 * Math.sin(a),
          ink,
          2.8
        );
      }
      circle(x, 523, 18, ink);
    }
    const frame =
      'M555 523L700 302L778 523H555M778 523L955 286L700 302M1045 523L925 210H1010M700 302L673 234';
    stroke(frame, ink, 33);
    stroke(frame, primary, 17);
    stroke('M607 225H743M955 207H1024Q1090 213 1041 259', ink, 27);
    circle(778, 523, 48, ink);
    circle(778, 523, 33, accent);
    stroke('M742 461L816 588H865', ink, 14);
    for (let i = 0; i < 3; i++)
      stroke('M' + (130 + i * 46) + ' ' + (400 + 54 * i) + 'h147', ink, 10);
  } else if (subject === 'park') {
    fill(
      'M-60 600L390 170L655 441L872 96L1360 550L1540 349L1700 620V810H-60Z',
      ink
    );
    fill('M730 327L872 96L1071 281L961 247L915 291L851 225Z', paper);
    fill('M0 693Q510 378 905 563T1640 518V820H0Z', accent);
    fill('M865 553Q446 644 742 820H1084Q591 641 865 553', paper);
    for (const [x, y, r] of [
      [306, 700, 320],
      [490, 749, 255],
      [1110, 675, 230],
      [1250, 765, 400],
      [1410, 690, 235],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(r / 300, r / 300);
      fill('M0 -300L-75 -140H-44L-105 -32H-13V0H13V-32H105L44 -140H75Z', ink);
      c.restore();
    }
  } else if (subject === 'journal') {
    c.translate(770, 413);
    c.rotate(-0.18);
    c.fillStyle = ink;
    c.fillRect(-246, -258, 492, 575);
    c.fillStyle = paper;
    c.fillRect(-225, -277, 445, 550);
    stroke('M-153 -277V273', primary, 8);
    for (let i = 0; i < 10; i++) {
      stroke('M-250 ' + (i * 53 - 222) + 'h56', ink, 18);
      stroke('M-125 ' + (i * 47 - 193) + 'h300', ink, 3);
    }
    stroke('M-95 -92q55 -70 94 0t132 -16M-96 84l52 50L80 19', ink, 13);
    c.translate(315, 96);
    c.rotate(0.62);
    fill('M-32 -270H32V170L0 258L-32 170Z', ink);
    fill('M-23 -220H23V164H-23Z', primary);
    fill('M-22 171H22L0 222Z', paper);
  } else if (subject === 'coffee') {
    stroke('M998 343h73c189 0 99 235-72 204', ink, 52);
    fill('M522 300H1058Q1058 657 790 657T522 300', ink);
    fill('M555 337H1020Q995 610 789 610T555 337', paper);
    stroke('M450 663H1150', ink, 40);
    for (let i = 0; i < 3; i++)
      stroke('M' + (675 + i * 110) + ' 244q-66 -51 0 -100t0 -86', ink, 20);
    circle(785, 444, 73, primary);
    stroke('M762 491q80 -42 45 -99', ink, 12);
  } else {
    for (let i = 0; i < 7; i++) {
      c.save();
      c.translate(800, 420);
      c.rotate((i * Math.PI * 2) / 7 + random() * 0.17);
      c.fillStyle = [ink, accent, paper][i % 3];
      c.beginPath();
      c.ellipse(0, -156, 87, 183, 0, 0, 2 * Math.PI);
      c.fill();
      c.restore();
    }
    circle(800, 420, 102, ink);
    circle(800, 420, 51, paper);
  }
  c.restore();
  return canvas;
}
