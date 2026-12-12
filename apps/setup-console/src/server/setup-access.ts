import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

/** Separate bootstrap authority: never trust forwarded identity or network headers. */
export function createSetupAccess(env: NodeJS.ProcessEnv): RequestHandler {
  const token = env['SETUP_CONSOLE_ACCESS_TOKEN'] ?? '';
  const enabled = env['SETUP_CONSOLE_ENABLED'] === 'true' && token.length >= 32;
  const expected = createHash('sha256').update(`setup:${token}`).digest();
  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (!enabled) {
      res.status(404).end();
      return;
    }
    const peer = req.socket.remoteAddress;
    let hostname = '';
    const host = req.headers.host;
    try {
      hostname = new URL(`http://${host}`).hostname;
    } catch {
      /* Invalid Host is denied below. */
    }
    if (
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer ?? '') ||
      !['localhost', '127.0.0.1', '[::1]'].includes(hostname)
    ) {
      res.status(403).end();
      return;
    }
    const origin = req.headers.origin;
    if (
      req.headers['sec-fetch-site'] === 'cross-site' ||
      (origin !== undefined && origin !== `http://${host}`)
    ) {
      res.status(403).end();
      return;
    }
    const auth = req.headers.authorization ?? '';
    const supplied =
      auth.startsWith('Basic ') && auth.length < 4096
        ? Buffer.from(auth.slice(6), 'base64').toString('utf8')
        : '';
    const actual = createHash('sha256').update(supplied).digest();
    if (!timingSafeEqual(expected, actual)) {
      res.setHeader(
        'WWW-Authenticate',
        'Basic realm="Local Setup Console", charset="UTF-8"'
      );
      res.status(401).end();
      return;
    }
    next();
  };
}
