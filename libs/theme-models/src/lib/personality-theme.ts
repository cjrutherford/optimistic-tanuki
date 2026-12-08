/**
 * Framework-free personality -> CSS custom properties.
 *
 * ThemeService (theme-lib) turns a personality, a primary colour and a mode
 * into variables on the document root. Surfaces with no Angular runtime, such
 * as the gateway's server-rendered OAuth pages, need the same variables, so the
 * core of that derivation lives here and uses the same token names:
 *
 * - core colours: `--background`, `--foreground`, `--surface`, `--muted`,
 *   `--border`, `--primary`, `--secondary`, the semantic tones and their
 *   `--*-foreground` / `--on-*` pairs, `--<tone>-text` readable text
 * - type: `--font-heading`, `--font-body`, `--font-mono`
 * - shape: `--border-radius-*`, `--spacing-*`, `--personality-*` card, button,
 *   input and border tokens, the composition variables
 * - depth: `--shadow-*` from `generatePersonalityShadows`
 *
 * It does not emit the Angular-only layers (gradients, SVG page patterns and
 * surface textures, the personality extension layer): a strict CSP page cannot
 * paint data-URI images, and the extension layer is opt-in per personality.
 */
import {
  generatePerceptualShades,
  generatePersonalityColors,
  generateSemanticColors,
  generateShadowTintColor,
  generateThemeResponsiveColors,
  harmonyHueOptions,
  resolveShadowOpacity,
} from './color-harmony';
import { ensureContrast, getSuggestedTextColor } from './contrast-utils';
import { generatePersonalityShadows } from './personality-shadows';
import {
  getPersonalityComposition,
  resolveCompositionVariables,
} from './personality-composition';
import type { Personality } from './personality.interfaces';
import { resolveReadableText } from './readable-text';

export type ThemeMode = 'light' | 'dark';

/** The font custom properties a personality sets. */
export function personalityFontVariables(
  personality: Personality
): Record<string, string> {
  const fonts = personality.fonts;
  const variables: Record<string, string> = {};
  if (fonts.heading) variables['--font-heading'] = fonts.heading.family;
  variables['--font-body'] = fonts.body.family;
  if (fonts.mono) variables['--font-mono'] = fonts.mono.family;
  if (fonts.accent) variables['--font-accent'] = fonts.accent.family;
  variables['--font-family-base'] = fonts.body.family;
  return variables;
}

/** `--spacing-*` scale, scaled by the personality's spacing multiplier. */
export function personalitySpacingTokens(
  personality: Personality
): Record<string, string> {
  const m = personality.tokens.spacingMultiplier;
  return {
    xs: `${4 * m}px`,
    sm: `${8 * m}px`,
    md: `${16 * m}px`,
    lg: `${24 * m}px`,
    xl: `${32 * m}px`,
    xxl: `${48 * m}px`,
  };
}

const DEFAULT_RADII = {
  none: '0',
  sm: '2px',
  md: '4px',
  lg: '8px',
  xl: '12px',
  full: '50%',
};

/** `--border-radius-*` scale for the personality's radius style. */
export function personalityBorderRadiusTokens(
  personality: Personality
): Record<string, string> {
  const m = personality.tokens.borderRadiusMultiplier;
  const scale = (
    sm: number,
    md: number,
    lg: number,
    xl: number,
    full: string
  ) => ({
    none: '0',
    sm: `${sm * m}px`,
    md: `${md * m}px`,
    lg: `${lg * m}px`,
    xl: `${xl * m}px`,
    full,
  });
  switch (personality.tokens.borderRadius) {
    case 'sharp':
      return scale(2, 4, 6, 8, '50%');
    case 'soft':
      return scale(4, 8, 12, 16, '50%');
    case 'round':
      return scale(8, 16, 24, 32, '50%');
    case 'pill':
      // Bounded radii; the true pill is only `full` (see ThemeService).
      return scale(10, 18, 26, 36, '9999px');
    default:
      return { ...DEFAULT_RADII };
  }
}

/**
 * The variables a personality, primary colour and mode resolve to. Colour is
 * always derived from `primaryColor`; nothing here is a literal palette.
 */
export function generatePersonalityCssVariables(
  personality: Personality,
  primaryColor: string,
  mode: ThemeMode
): Record<string, string> {
  const colors = generatePersonalityColors(
    primaryColor,
    personality.colorHarmony.type,
    personality.colorHarmony.saturationBoost,
    personality.colorHarmony.lightnessShift,
    personality.colorHarmony.accentSaturation,
    personality.colorHarmony.accentLightness,
    harmonyHueOptions(personality.colorHarmony)
  );
  const shadeCurve =
    personality.tokens.spacingScale === 'compact'
      ? 'ease-out'
      : personality.tokens.spacingScale === 'spacious'
      ? 'ease-in'
      : 'ease-in-out';
  const semantic = generateSemanticColors(
    colors.primaryHsl.h,
    colors.primaryHsl.s,
    colors.primaryHsl.l
  );
  const themeColors = generateThemeResponsiveColors(
    primaryColor,
    personality.colorGeneration,
    mode,
    personality.contrast.minimumRatio
  );
  const foreground = personality.contrast.autoAdjust
    ? ensureContrast(
        themeColors.foreground,
        themeColors.background,
        personality.contrast.minimumRatio,
        'auto'
      )
    : themeColors.foreground;
  const shadowTint = generateShadowTintColor(
    primaryColor,
    personality.colorGeneration.shadowTint,
    mode
  );
  const shadowOpacity = resolveShadowOpacity(
    personality.colorGeneration.shadowOpacity,
    mode
  );
  const shadows = generatePersonalityShadows(
    personality,
    shadowTint,
    shadowOpacity,
    colors.primary
  );
  const on = (color: string) => getSuggestedTextColor(color).color;

  const v: Record<string, string> = {};
  v['--background'] = themeColors.background;
  v['--foreground'] = foreground;
  v['--surface'] = themeColors.surface;
  v['--muted'] = themeColors.muted;
  v['--muted-foreground'] = themeColors.muted;
  v['--surface-variant'] = themeColors.surface;
  v['--border'] = themeColors.border;
  v['--primary'] = colors.primary;
  v['--primary-foreground'] = on(colors.primary);
  generatePerceptualShades(colors.primary, 10, shadeCurve).forEach(
    (shade, i) => {
      v[`--primary-${i}`] = shade;
    }
  );
  v['--secondary'] = colors.secondary;
  v['--secondary-foreground'] = on(colors.secondary);
  v['--tertiary'] = colors.tertiary;
  v['--tertiary-foreground'] = on(colors.tertiary);
  for (const tone of ['success', 'warning', 'danger', 'info'] as const) {
    v[`--${tone}`] = semantic[tone];
    v[`--${tone}-foreground`] = on(semantic[tone]);
  }
  for (const tone of [
    'primary',
    'secondary',
    'tertiary',
    'success',
    'warning',
    'danger',
    'info',
  ]) {
    v[`--on-${tone}`] = v[`--${tone}-foreground`];
  }
  v['--background-base'] = themeColors.background;
  v['--background-elevated'] = themeColors.surface;
  v['--background-overlay'] = themeColors.overlay;
  v['--foreground-primary'] = foreground;
  v['--foreground-secondary'] = themeColors.textSecondary;
  v['--foreground-muted'] = themeColors.muted;

  Object.assign(v, personalityFontVariables(personality));

  v['--animation-speed'] = personality.animations.speed;
  v['--animation-easing'] = personality.animations.easing;
  v['--animation-duration-fast'] = personality.animations.duration.fast;
  v['--animation-duration-normal'] = personality.animations.duration.normal;
  v['--animation-duration-slow'] = personality.animations.duration.slow;

  const p = personality.presentation;
  if (p) {
    v['--personality-border-style'] = p.border.styleValue;
    v['--personality-border-width'] = p.border.widthValue;
    v['--personality-border-radius'] = p.border.radiusValue;
    v['--personality-box-shadow'] = shadows.md;
    if (p.typography.familyValue) {
      v['--personality-font-family'] = p.typography.familyValue;
    }
    v['--personality-font-weight'] = p.typography.weightValue;
    v['--personality-transition'] = p.animation.transition;
    v['--personality-button-radius'] = p.components.button.borderRadius;
    v['--personality-button-padding'] = p.components.button.padding;
    v['--personality-button-font-weight'] = p.components.button.fontWeight;
    v['--personality-button-text-transform'] =
      p.components.button.textTransform;
    v['--personality-card-radius'] = p.components.card.borderRadius;
    v['--personality-card-padding'] = p.components.card.padding;
    v['--personality-card-shadow'] = shadows.lg;
    v['--personality-input-radius'] = p.components.input.borderRadius;
    v['--personality-input-border-width'] = p.components.input.borderWidth;
    v['--personality-input-focus-style'] = p.components.input.focusStyle;
    const label = p.label ?? {};
    v['--personality-label-font-family'] = label.fontFamily ?? '';
    v['--personality-label-text-transform'] = label.textTransform ?? '';
    v['--personality-label-letter-spacing'] = label.letterSpacing ?? '';
    Object.assign(
      v,
      resolveCompositionVariables(
        p.composition ?? getPersonalityComposition(personality.id)
      )
    );
  }

  v[
    '--shadow-color'
  ] = `rgb(${shadowTint.r}, ${shadowTint.g}, ${shadowTint.b})`;
  v['--shadow-opacity'] = String(shadowOpacity);
  for (const [key, value] of Object.entries(shadows)) {
    v[`--shadow-${key}`] = value;
  }
  for (const [key, value] of Object.entries(
    personalitySpacingTokens(personality)
  )) {
    v[`--spacing-${key}`] = value;
  }
  for (const [key, value] of Object.entries(
    personalityBorderRadiusTokens(personality)
  )) {
    v[`--border-radius-${key}`] = value;
  }

  Object.assign(v, resolveReadableText(v));
  return v;
}

const declarations = (vars: Record<string, string>): string =>
  Object.entries(vars)
    // Values come from code, never from request input; refuse markup anyway.
    .filter(([name, value]) => value !== '' && !/[<{}]/.test(value + name))
    .map(([name, value]) => `${name}:${value}`)
    .join(';');

/**
 * A stylesheet that defines the personality's variables on `:root`: the light
 * set, plus the dark set (only the properties that differ) under
 * `prefers-color-scheme: dark`. `mode: 'light' | 'dark'` pins a single set.
 */
export function renderPersonalityStylesheet(
  personality: Personality,
  primaryColor: string,
  mode: ThemeMode | 'auto' = 'auto'
): string {
  const light = generatePersonalityCssVariables(
    personality,
    primaryColor,
    'light'
  );
  if (mode === 'light')
    return `:root{color-scheme:light;${declarations(light)}}`;
  const dark = generatePersonalityCssVariables(
    personality,
    primaryColor,
    'dark'
  );
  if (mode === 'dark') return `:root{color-scheme:dark;${declarations(dark)}}`;
  const changed = Object.fromEntries(
    Object.entries(dark).filter(([name, value]) => light[name] !== value)
  );
  return (
    `:root{color-scheme:light dark;${declarations(light)}}` +
    `@media (prefers-color-scheme:dark){:root{${declarations(changed)}}}`
  );
}
