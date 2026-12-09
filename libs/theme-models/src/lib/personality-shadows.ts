/**
 * Profile-aware shadow tokens for a personality. Framework-free so Angular's
 * ThemeService and non-Angular consumers (the gateway's hosted pages) share one
 * derivation; theme-lib re-exports it.
 */
import { hexToRgb } from './color-utils';
import type { Personality } from './personality.interfaces';

/** The resolved `--shadow-*` scale (structurally identical to theme-lib's DesignTokens['shadows']). */
export interface PersonalityShadowTokens {
  none: string;
  inset: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
}

/** A resolved `rgba(...)`/`rgb(...)` builder, closed over a fixed tint. */
type TintFn = (opacity: number) => string;

function clampOpacity(opacity: number): number {
  return Math.max(0, Math.min(1, opacity));
}

/**
 * Generate personality-specific shadow tokens (Workstream B1 + B2, 2026-07-18
 * personality-styles-refactor plan; joint with the 07-14 plan's B2).
 *
 * `--shadow-inset/sm/md/lg/xl` are resolved to literal CSS shadow strings at
 * generation time (not composed from `var(--shadow-color)` /
 * `var(--shadow-opacity)` via `color-mix`/similar) so they keep working as
 * plain CSS values wherever they're consumed. `shadowTintRgb` and
 * `shadowOpacity` are the SAME values emitted as `--shadow-color` /
 * `--shadow-opacity` (see `generatePersonalityCSSVariables`), so those
 * contracts can never drift apart (Workstream B1).
 *
 * Workstream B2 adds a SHAPE dimension on top of the tint:
 * `personality.tokens.shadowProfile` selects a genuinely different
 * silhouette, not just a differently-scaled version of the same soft
 * stacked blur —
 *
 * - `layered` (default/fallback): the original soft stacked blur.
 * - `diffuse`: large blur radii, reduced opacity, no offset — an ambient
 *   glow rather than a directional drop (soft-touch, elegant).
 * - `hard-offset`: 0-blur solid offset that grows with size — brutalist
 *   (architect).
 * - `neon`: outer glow built from the PRIMARY color, not the neutral/tinted
 *   shadow color — the one profile that deliberately ignores
 *   `shadowTintRgb` in favor of `primaryColor`, since a "neon" glow reads as
 *   the brand color (electric).
 * - `technical`: tight small offsets plus a crisp 1px ring at a lower alpha
 *   — instrument-panel feel (control-center, foundation).
 * - `minimal`: hairline ring only, collapsing to `none` when the
 *   personality's authored `shadowOpacity` is 0 (minimal).
 * - `playful-drop`: pronounced vertical offset with modest blur — a
 *   saturated, bouncy drop rather than a soft ambient lift (bold, playful).
 *
 * `--personality-box-shadow` / `--personality-card-shadow`
 * (`generatePersonalityCSSVariables`) are derived from this SAME function's
 * `md` / `lg` output rather than a second hand-authored literal — see the
 * doc comment on `PersonalityPresentation.shadow` in `theme-models`. This
 * function is exported (not a private class method) specifically so tests
 * and other callers can verify that single-source relationship directly.
 */
export function generatePersonalityShadows(
  personality: Personality,
  shadowTintRgb: { r: number; g: number; b: number },
  shadowOpacity: number,
  primaryColor: string
): PersonalityShadowTokens {
  const multiplier = personality.tokens.shadowMultiplier;
  const tint: TintFn = (opacity) =>
    `rgba(${shadowTintRgb.r}, ${shadowTintRgb.g}, ${
      shadowTintRgb.b
    }, ${clampOpacity(opacity)})`;

  switch (personality.tokens.shadowProfile) {
    case 'diffuse':
      return generateDiffuseShadows(tint, shadowOpacity, multiplier);
    case 'hard-offset':
      return generateHardOffsetShadows(tint, shadowOpacity, multiplier);
    case 'neon':
      return generateNeonShadows(primaryColor, shadowOpacity, multiplier);
    case 'technical':
      return generateTechnicalShadows(tint, shadowOpacity, multiplier);
    case 'minimal':
      return generateMinimalShadows(tint, shadowOpacity);
    case 'playful-drop':
      return generatePlayfulDropShadows(tint, shadowOpacity, multiplier);
    case 'layered':
    default:
      return generateLayeredShadows(tint, shadowOpacity, multiplier);
  }
}

/** `layered`: the original soft stacked blur (default/fallback shape). */
function generateLayeredShadows(
  tint: TintFn,
  opacity: number,
  m: number
): PersonalityShadowTokens {
  const c = tint(opacity);
  return {
    none: 'none',
    inset: `inset 0 ${2 * m}px ${6 * m}px -1px ${c}`,
    sm: `0 1px 2px 0 ${c}`,
    md: `0 4px ${6 * m}px -1px ${c}, 0 2px ${4 * m}px -1px ${c}`,
    lg: `0 10px ${15 * m}px -3px ${c}, 0 4px ${6 * m}px -2px ${c}`,
    xl: `0 20px ${25 * m}px -5px ${c}, 0 10px ${10 * m}px -5px ${c}`,
  };
}

/** `diffuse`: large blur, reduced opacity, no offset — an ambient glow. */
function generateDiffuseShadows(
  tint: TintFn,
  opacity: number,
  m: number
): PersonalityShadowTokens {
  const c = tint(opacity * 0.6);
  return {
    none: 'none',
    inset: `inset 0 0 ${12 * m}px 0 ${c}`,
    sm: `0 0 ${8 * m}px 0 ${c}`,
    md: `0 0 ${20 * m}px 0 ${c}`,
    lg: `0 0 ${36 * m}px 0 ${c}`,
    xl: `0 0 ${56 * m}px 0 ${c}`,
  };
}

/** `hard-offset`: 0-blur solid offset, growing with size — brutalist. */
function generateHardOffsetShadows(
  tint: TintFn,
  opacity: number,
  m: number
): PersonalityShadowTokens {
  const c = tint(opacity);
  return {
    none: 'none',
    inset: `inset ${2 * m}px ${2 * m}px 0 ${c}`,
    sm: `${2 * m}px ${2 * m}px 0px ${c}`,
    md: `${4 * m}px ${4 * m}px 0px ${c}`,
    lg: `${6 * m}px ${6 * m}px 0px ${c}`,
    xl: `${10 * m}px ${10 * m}px 0px ${c}`,
  };
}

/**
 * `neon`: outer glow using the PRIMARY color (not the neutral/tinted shadow
 * color) — a neon glow reads as the brand color, not a shadow tint.
 */
function generateNeonShadows(
  primaryColor: string,
  opacity: number,
  m: number
): PersonalityShadowTokens {
  const primaryRgb = hexToRgb(primaryColor) ?? { r: 0, g: 0, b: 0 };
  const glow: TintFn = (a) =>
    `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, ${clampOpacity(
      a
    )})`;
  return {
    none: 'none',
    inset: `inset 0 0 ${8 * m}px 0 ${glow(opacity * 0.75)}, inset 0 0 ${
      2 * m
    }px 0 ${glow(opacity)}`,
    sm: `0 0 ${4 * m}px 0 ${glow(opacity)}`,
    md: `0 0 ${12 * m}px 0 ${glow(opacity)}, 0 0 ${4 * m}px 0 ${glow(
      opacity * 1.4
    )}`,
    lg: `0 0 ${24 * m}px 0 ${glow(opacity)}, 0 0 ${8 * m}px 0 ${glow(
      opacity * 1.4
    )}`,
    xl: `0 0 ${40 * m}px 0 ${glow(opacity)}, 0 0 ${14 * m}px 0 ${glow(
      opacity * 1.6
    )}`,
  };
}

/**
 * `technical`: tight small offsets plus a crisp 1px ring at a lower alpha —
 * instrument-panel feel.
 */
function generateTechnicalShadows(
  tint: TintFn,
  opacity: number,
  m: number
): PersonalityShadowTokens {
  const c = tint(opacity);
  const ring = tint(opacity * 0.8);
  return {
    none: 'none',
    inset: `inset 0 1px ${2 * m}px 0 ${c}, inset 0 0 0 1px ${ring}`,
    sm: `0 1px 1px 0 ${c}, 0 0 0 1px ${ring}`,
    md: `0 1px ${2 * m}px 0 ${c}, 0 0 0 1px ${ring}`,
    lg: `0 2px ${4 * m}px 0 ${c}, 0 0 0 1px ${ring}`,
    xl: `0 4px ${8 * m}px 0 ${c}, 0 0 0 1px ${ring}`,
  };
}

/**
 * `minimal`: hairline ring only, collapsing to `none` when the personality's
 * authored `shadowOpacity` is 0 — minimal still respects intensity, it just
 * never renders a directional/blurred shadow.
 */
function generateMinimalShadows(
  tint: TintFn,
  opacity: number
): PersonalityShadowTokens {
  if (opacity <= 0) {
    return {
      none: 'none',
      inset: 'none',
      sm: 'none',
      md: 'none',
      lg: 'none',
      xl: 'none',
    };
  }
  return {
    none: 'none',
    inset: `inset 0 1px 2px 0 ${tint(opacity * 0.55)}`,
    sm: 'none',
    md: `0 0 0 1px ${tint(opacity)}`,
    lg: `0 0 0 1px ${tint(opacity)}`,
    xl: `0 0 0 1px ${tint(Math.min(1, opacity * 1.5))}`,
  };
}

/**
 * `playful-drop`: pronounced vertical offset, modest blur — a saturated,
 * bouncy drop rather than a soft ambient lift.
 */
function generatePlayfulDropShadows(
  tint: TintFn,
  opacity: number,
  m: number
): PersonalityShadowTokens {
  const c = tint(opacity);
  return {
    none: 'none',
    inset: `inset 0 ${2 * m}px ${3 * m}px 0 ${c}`,
    sm: `0 ${3 * m}px ${4 * m}px 0 ${c}`,
    md: `0 ${6 * m}px ${8 * m}px 0 ${c}`,
    lg: `0 ${10 * m}px ${14 * m}px 0 ${c}`,
    xl: `0 ${16 * m}px ${20 * m}px 0 ${c}`,
  };
}
