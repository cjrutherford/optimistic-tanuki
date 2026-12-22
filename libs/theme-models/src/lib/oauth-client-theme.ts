/**
 * The theme a hosted OAuth page (gateway `/api/oauth/*`) renders with, per
 * OAuth client. Pages are server-rendered with no Angular runtime, so they
 * build their stylesheet from a personality + primary colour through
 * `renderPersonalityStylesheet`.
 *
 * Statocyst is a separate product that signs in with an Optimistic Tanuki
 * account: it has its own identity here (brand, personality and primary taken
 * from the Statocyst app's Ocean theme: blue-tinted water, no neon), while any other
 * client falls back to the Optimistic Tanuki default.
 */
import { getPersonalityById } from './personalities';
import { getProductThemeDefaults } from './product-personalities';
import { renderPersonalityStylesheet } from './personality-theme';
import type { Personality } from './personality.interfaces';
import { classicPersonality } from './personalities';

export interface OAuthClientTheme {
  /** Product name shown on the page. */
  brand: string;
  personalityId: string;
  primaryColor: string;
}

/** Statocyst's cyan sonar (dark `--cyan` in the Statocyst app's Ocean theme). */
export const STATOCYST_PRIMARY_COLOR = '#4cc3ff';

export const OAUTH_CLIENT_THEMES: Record<string, OAuthClientTheme> = {
  'something-in-the-static': {
    brand: 'Something in the Static',
    personalityId: 'electric',
    primaryColor: '#a7eeeb',
  },
  statocyst: {
    brand: 'Statocyst',
    personalityId: 'pelagic',
    primaryColor: STATOCYST_PRIMARY_COLOR,
  },
  'wild-accord': {
    brand: 'Wild Accord',
    personalityId: 'canopy',
    primaryColor: '#9fd7a8',
  },
};

/** Optimistic Tanuki's own look (client-interface defaults). */
export function defaultOAuthClientTheme(): OAuthClientTheme {
  const d = getProductThemeDefaults('client-interface');
  return {
    brand: 'Optimistic Tanuki',
    personalityId: d.personalityId,
    primaryColor: d.primaryColor,
  };
}

export function resolveOAuthClientTheme(
  clientId: string | undefined
): OAuthClientTheme {
  return (
    (clientId !== undefined &&
    Object.prototype.hasOwnProperty.call(OAUTH_CLIENT_THEMES, clientId)
      ? OAUTH_CLIENT_THEMES[clientId]
      : undefined) ?? defaultOAuthClientTheme()
  );
}

export interface RenderedOAuthTheme {
  brand: string;
  personality: Personality;
  css: string;
}

/** The brand and variables stylesheet for an OAuth client's hosted pages. */
export function renderOAuthClientTheme(
  clientId: string | undefined
): RenderedOAuthTheme {
  const theme = resolveOAuthClientTheme(clientId);
  const personality =
    getPersonalityById(theme.personalityId) ?? classicPersonality;
  return {
    brand: theme.brand,
    personality,
    css: renderPersonalityStylesheet(personality, theme.primaryColor),
  };
}
