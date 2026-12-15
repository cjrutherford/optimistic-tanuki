import type { Request, Response, NextFunction } from 'express';
import type { AppRegistry } from '@optimistic-tanuki/app-registry-backend';

const UNSAFE_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const LOCALHOST_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0']);
const PRODUCTION = process.env['NODE_ENV'] === 'production';
const DEV_ALLOW_ALL_BROWSER_ORIGINS =
  !PRODUCTION && process.env['DEV_ALLOW_ALL_BROWSER_ORIGINS'] === 'true';

const trimOrigin = (value: string): string => value.trim().replace(/\/$/, '');

export const parseConfiguredOrigins = (
  value = process.env['CORS_ALLOWED_ORIGINS'] ||
    process.env['CORS_ORIGIN'] ||
    ''
): string[] =>
  value
    .split(',')
    .map((entry) => trimOrigin(entry))
    .filter((entry) => entry.length > 0 && entry !== '*');

const addLoopbackOriginAliases = (
  origins: Set<string>,
  origin: string
): void => {
  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) {
    return;
  }

  origins.add(normalizedOrigin);
  const host = originHost(normalizedOrigin);
  if (!host || !LOCALHOST_HOSTNAMES.has(host)) {
    return;
  }

  const parsed = new URL(normalizedOrigin);
  for (const loopbackHost of LOCALHOST_HOSTNAMES) {
    parsed.hostname = loopbackHost;
    origins.add(parsed.origin);
  }
};

export const getTrustedOrigins = ({
  configuredOrigins = parseConfiguredOrigins(),
  registry,
}: {
  configuredOrigins?: string[];
  registry?: AppRegistry;
} = {}): string[] => {
  const trustedOrigins = new Set<string>();

  for (const origin of configuredOrigins) {
    addLoopbackOriginAliases(trustedOrigins, origin);
  }

  for (const app of registry?.apps ?? []) {
    addLoopbackOriginAliases(trustedOrigins, app.uiBaseUrl);
  }

  return [...trustedOrigins];
};

export const assertProductionOwnerConsoleOrigin = ({
  configuredOrigins = parseConfiguredOrigins(),
  nodeEnv = process.env['NODE_ENV'],
  registry,
}: {
  configuredOrigins?: string[];
  nodeEnv?: string;
  registry?: AppRegistry;
} = {}): void => {
  if (nodeEnv !== 'production') {
    return;
  }

  const ownerConsole = registry?.apps.find(
    (app) => app.appId === 'owner-console'
  );
  const ownerOrigin = ownerConsole && normalizeOrigin(ownerConsole.uiBaseUrl);
  if (!ownerOrigin) {
    return;
  }

  const configuredOwnerOrigin = configuredOrigins.some(
    (origin) => normalizeOrigin(origin) === ownerOrigin
  );
  if (!configuredOwnerOrigin) {
    throw new Error(
      `CORS_ALLOWED_ORIGINS must include the Owner Console origin ${ownerOrigin}.`
    );
  }
};

export const originHost = (origin: string): string | null => {
  try {
    return new URL(origin).hostname;
  } catch {
    return null;
  }
};

export const normalizeOrigin = (origin: string): string | null => {
  try {
    return trimOrigin(new URL(origin).origin);
  } catch {
    return null;
  }
};

export const isLoopbackOrigin = (origin: string): boolean => {
  const host = originHost(origin);
  return host ? LOCALHOST_HOSTNAMES.has(host) : false;
};

export const isPrivateNetworkHost = (host: string): boolean => {
  return (
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)
  );
};

export const isTailnetHost = (host: string): boolean =>
  host.endsWith('.ts.net');

export const isNonProductionDevelopmentOrigin = (origin: string): boolean => {
  if (PRODUCTION) {
    return false;
  }

  const host = originHost(origin);
  if (!host) {
    return false;
  }

  return (
    LOCALHOST_HOSTNAMES.has(host) ||
    isPrivateNetworkHost(host) ||
    isTailnetHost(host)
  );
};

export const isAllowedOrigin = (
  origin: string,
  configuredOrigins = parseConfiguredOrigins()
): boolean => {
  if (DEV_ALLOW_ALL_BROWSER_ORIGINS) {
    return true;
  }

  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) {
    return false;
  }

  if (
    configuredOrigins.some(
      (entry) => normalizeOrigin(entry) === normalizedOrigin
    )
  ) {
    return true;
  }

  return isNonProductionDevelopmentOrigin(normalizedOrigin);
};

export const getRequestOrigin = (request: Request): string => {
  const forwardedProto = request.get('x-forwarded-proto');
  const forwardedHost = request.get('x-forwarded-host');
  const proto = forwardedProto?.split(',')[0]?.trim() || request.protocol;
  const host = forwardedHost?.split(',')[0]?.trim() || request.get('host');
  return `${proto}://${host}`;
};

export const isProxiedRequest = (request: Request): boolean => {
  return !!(
    request.get('x-forwarded-host') || request.get('x-forwarded-proto')
  );
};

export const shouldRejectBrowserMutation = (
  request: Request,
  trustedOrigins = parseConfiguredOrigins()
): boolean => {
  if (!UNSAFE_HTTP_METHODS.has(request.method.toUpperCase())) {
    return false;
  }

  const secFetchSite = request.get('sec-fetch-site');
  const originHeader = request.get('origin');

  if (!originHeader) {
    return secFetchSite === 'cross-site';
  }

  const normalizedOrigin = normalizeOrigin(originHeader);
  if (!normalizedOrigin) {
    return true;
  }

  if (normalizedOrigin === getRequestOrigin(request)) {
    if (!isProxiedRequest(request)) {
      return false;
    }

    return !isAllowedOrigin(normalizedOrigin, trustedOrigins);
  }

  return !isAllowedOrigin(normalizedOrigin, trustedOrigins);
};

// GET navigations a sign-in or account-link popup makes through the gateway:
// oauth/start/:provider, oauth/link/:provider and oauth/callback/:provider.
// The redeem endpoint is a fetch POST from an already-loaded page and keeps the
// stricter policy.
const OAUTH_POPUP_NAVIGATION_PATH =
  /^\/api\/oauth\/(start|link|callback)\/[^/]+\/?$/;

const isOAuthPopupNavigation = (request: Request): boolean =>
  request.method.toUpperCase() === 'GET' &&
  OAUTH_POPUP_NAVIGATION_PATH.test(request.path) &&
  request.path !== '/api/oauth/callback/redeem';

export const applyGatewaySecurityHeaders = (
  request: Request,
  response: Response,
  next: NextFunction
): void => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(), microphone=(), payment=(), usb=()'
  );
  // OAuth providers navigate popup windows to a different origin. `same-origin`
  // makes that live window appear closed to its opener, so keep popups in the
  // opener's browsing-context group while retaining the other security headers.
  //
  // `same-origin-allow-popups` only helps on the page that *opens* the popup.
  // The OAuth start and provider-callback redirects are loaded *inside* the
  // popup, whose opener (an SSR app page) sends no COOP. Chrome enforces COOP on
  // redirect hops, so that mismatch moved the popup into a new browsing-context
  // group: window.opener became null, the callback redeemed in the popup and
  // navigated instead of posting back and closing, and the opener saw a
  // "closed" popup. These navigations must not sever the opener.
  response.setHeader(
    'Cross-Origin-Opener-Policy',
    isOAuthPopupNavigation(request) ? 'unsafe-none' : 'same-origin-allow-popups'
  );
  response.setHeader('Cross-Origin-Resource-Policy', 'same-site');

  if (request.path.startsWith('/api')) {
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    );
  }

  const forwardedProto = request.get('x-forwarded-proto');
  if (request.secure || forwardedProto?.includes('https')) {
    response.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }

  next();
};

export const enforceTrustedBrowserOrigins = (
  request: Request,
  response: Response,
  next: NextFunction,
  trustedOrigins = parseConfiguredOrigins()
): void => {
  // Registered player origins have already been handled by statocystOAuthCors.
  // Reject other untrusted preflights before the CORS callback raises a 500.
  if (request.method === 'OPTIONS' && request.path.startsWith('/api/oauth/')) {
    const origin = request.get('origin');
    if (origin && !isAllowedOrigin(origin, trustedOrigins)) {
      response.status(403).json({ message: 'Browser origin is not allowed.' });
      return;
    }
  }
  if (shouldRejectBrowserMutation(request, trustedOrigins)) {
    response.status(403).json({
      message: 'Cross-site browser mutations are not allowed.',
    });
    return;
  }

  next();
};

/**
 * Express `trust proxy` value from `TRUST_PROXY`, or undefined (the default:
 * trust nothing, `req.ip` is the socket peer). Accepts a hop count (`1`) or a
 * comma-separated list of proxy IPs/CIDRs (`203.0.113.7,10.0.0.0/8`), so a
 * single known upstream proxy can be trusted without trusting arbitrary
 * clients. Bare `true` is refused because it trusts every hop.
 */
export const parseTrustProxy = (
  value = process.env['TRUST_PROXY']
): number | string[] | undefined => {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === 'false') {
    return undefined;
  }
  if (/^\d+$/.test(trimmed)) {
    const hops = Number(trimmed);
    return hops > 0 ? hops : undefined;
  }
  if (trimmed === 'true') {
    return undefined;
  }
  const entries = trimmed
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return entries.length > 0 ? entries : undefined;
};
