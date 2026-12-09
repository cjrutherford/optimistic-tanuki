import { generateThemeResponsiveColors } from './color-harmony';
import { electricPersonality } from './personalities';
import {
  generatePersonalityCssVariables,
  personalityBorderRadiusTokens,
  personalitySpacingTokens,
  renderPersonalityStylesheet,
} from './personality-theme';

const PRIMARY = '#00b8d4';

describe('personality-theme', () => {
  it('derives core colours from generateThemeResponsiveColors', () => {
    for (const mode of ['light', 'dark'] as const) {
      const vars = generatePersonalityCssVariables(
        electricPersonality,
        PRIMARY,
        mode
      );
      const expected = generateThemeResponsiveColors(
        PRIMARY,
        electricPersonality.colorGeneration,
        mode,
        electricPersonality.contrast.minimumRatio
      );
      expect(vars['--background']).toBe(expected.background);
      expect(vars['--surface']).toBe(expected.surface);
      expect(vars['--border']).toBe(expected.border);
    }
  });

  it('emits fonts, spacing and radius tokens', () => {
    const vars = generatePersonalityCssVariables(
      electricPersonality,
      PRIMARY,
      'light'
    );
    expect(vars['--font-body']).toBe(electricPersonality.fonts.body.family);
    for (const [k, val] of Object.entries(
      personalitySpacingTokens(electricPersonality)
    )) {
      expect(vars[`--spacing-${k}`]).toBe(val);
    }
    for (const [k, val] of Object.entries(
      personalityBorderRadiusTokens(electricPersonality)
    )) {
      expect(vars[`--border-radius-${k}`]).toBe(val);
    }
    expect(vars['--primary']).toBeTruthy();
    expect(vars['--primary-foreground']).toBeTruthy();
  });

  it('renders light base plus a dark media override', () => {
    const css = renderPersonalityStylesheet(electricPersonality, PRIMARY);
    expect(css).toContain(':root{color-scheme:light dark;');
    expect(css).toContain('@media (prefers-color-scheme:dark)');
    const dark = generatePersonalityCssVariables(
      electricPersonality,
      PRIMARY,
      'dark'
    );
    expect(css).toContain(`--background:${dark['--background']}`);
  });

  it('pins a single mode', () => {
    const css = renderPersonalityStylesheet(
      electricPersonality,
      PRIMARY,
      'dark'
    );
    expect(css).toContain('color-scheme:dark');
    expect(css).not.toContain('@media');
  });
});
