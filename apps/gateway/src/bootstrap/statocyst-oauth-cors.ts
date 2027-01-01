import type { NextFunction, Request, Response } from 'express';
import {
  statocystWebOrigins,
  sanctuaryOrigins,
} from '@optimistic-tanuki/constants';

const PUBLIC_OAUTH_PATH =
  /^\/api\/oauth\/(playlists(?:\/sync)?|token|revoke|jwks\.json|device\/code)\/?$/;

/** Set on requests this middleware has already given CORS treatment. */
export const STATOCYST_CORS_HANDLED = Symbol.for('ot.statocyst.cors.handled');

export const isStatocystCorsHandled = (request: Request): boolean =>
  (request as unknown as Record<symbol, unknown>)[STATOCYST_CORS_HANDLED] ===
  true;

/**
 * The web player and relay dashboard call `/api/oauth/{token,revoke,jwks.json}`
 * from the browser. Those origins are not trusted for the rest of the gateway,
 * so this opens CORS for the listed OAuth and account paths and only for the origins of
 * the registered redirect URIs. No credentials are allowed.
 */
export const statocystOAuthCors =
  (allowed: Set<string> = statocystWebOrigins(), game = sanctuaryOrigins()) =>
  (request: Request, response: Response, next: NextFunction): void => {
    const origin = request.get('origin');
    const gamePath = /^\/api\/oauth\/(token|revoke|sanctuary)\/?$/.test(
      request.path
    );
    if (
      !origin ||
      !(
        (gamePath && game.has(origin)) ||
        (PUBLIC_OAUTH_PATH.test(request.path) && allowed.has(origin))
      )
    ) {
      next();
      return;
    }
    (request as unknown as Record<symbol, unknown>)[STATOCYST_CORS_HANDLED] =
      true;
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.vary('Origin');
    if (request.method.toUpperCase() === 'OPTIONS') {
      const sync = /\/(playlists(?:\/sync)?|sanctuary)\/?$/.test(request.path);
      response.setHeader(
        'Access-Control-Allow-Methods',
        sync ? 'GET,PUT,OPTIONS' : 'GET,POST,OPTIONS'
      );
      response.setHeader(
        'Access-Control-Allow-Headers',
        sync ? 'Authorization, Content-Type' : 'Content-Type'
      );
      response.setHeader('Access-Control-Max-Age', '600');
      response.status(204).end();
      return;
    }
    next();
  };
