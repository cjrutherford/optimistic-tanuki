import { balanceLayout, lineCount, panelImageHeight } from './studio-layout';
describe('adaptive canvas layout', () => {
  it('measures actual lines and keeps photo space for long panel copy', () => {
    expect(lineCount('one two three\nfour', 7, (s) => s.length)).toBe(3);
    expect(panelImageHeight(2, 1, false)).toBeGreaterThan(
      panelImageHeight(10, 1, false)
    );
    expect(panelImageHeight(50, 1, false)).toBeGreaterThan(700);
    expect(panelImageHeight(6, 2, false)).toBeLessThan(
      panelImageHeight(6, 1, false)
    );
  });
  it('trades photo area for text while preserving margins and the action area', () => {
    const title: [number, number, number, number] = [0, 0.1, 1, 0.2],
      body: typeof title = [0, 0.7, 1, 0.15],
      image: typeof title = [0, 0.32, 1, 0.35];
    balanceLayout(title, body, image, 5, 8);
    expect(title[3]).toBeGreaterThan(0.2);
    expect(body[3]).toBeGreaterThan(0.15);
    expect(body[1] + body[3]).toBeCloseTo(0.85);
    expect(image[1] - title[1] - title[3]).toBeCloseTo(0.02);
    expect(body[1] - image[1] - image[3]).toBeCloseTo(0.03);
  });
});
