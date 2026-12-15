import { Logger } from '@nestjs/common';
import { registerSafeEventCatalogue } from '@optimistic-tanuki/logger';
import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

registerSafeEventCatalogue({
  'owner.console.request': {
    actorHash: /^[0-9a-f]{64}$/,
    method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    route: /^\/[a-zA-Z0-9_:/-]{1,63}$/,
    at: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
  },
});

// Register before the guards so refused attempts are visible too. Only log
// the matched route template, never query strings, bodies, tokens or email.
export function ownerConsoleAudit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  res.once('finish', () => {
    const actor = (
      req as Request & { user?: { profileId?: string; appId?: string } }
    ).user;
    if (
      req.headers['x-ot-appscope'] !== 'owner-console' &&
      actor?.appId !== 'owner-console'
    )
      return;
    const status = res.statusCode;
    Logger.log({
      event: 'owner.console.request',
      actorHash:
        typeof actor?.profileId === 'string'
          ? createHash('sha256').update(actor.profileId).digest('hex')
          : undefined,
      method: req.method,
      route: req.route?.path,
      statusCode: status,
      outcome:
        status === 401 || status === 403
          ? 'denied'
          : status >= 400
          ? 'failed'
          : 'ok',
      at: new Date().toISOString(),
    });
  });
  next();
}
