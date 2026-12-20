import {
  Controller,
  Get,
  Post,
  HttpCode,
  Req,
  UseGuards,
  Inject,
  HttpException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ServiceTokens, TunerCommands } from '@optimistic-tanuki/constants';
import {
  enabled,
  currentSession,
  proof,
  byOrigin,
  revokeInstallation,
  change,
  serverKey,
  Installation,
  TUNER_ACCESS,
  TunerAccess,
  store,
  sessionKey,
} from '@optimistic-tanuki/tuner-server';
import { firstValueFrom } from 'rxjs';
import { Request, Response, NextFunction } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { User, UserDetails } from '../../decorators/user.decorator';

/** 1-60 characters, trimmed, no control or format characters. */
export function trimName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= 60 && !/[\p{C}]/u.test(name)
    ? name
    : null;
}
const social =
  /^\/api\/tuner\/v1\/(inbox|feed|watching|recommendations|logout)\/?$/;
export async function tunerCors(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.path.startsWith('/api/tuner/v1/')) return next();
  res.set('Cache-Control', 'private, no-store');
  if (!enabled()) return res.sendStatus(503);
  const version = req.get('X-Tuner-Version');
  if (version !== undefined && version !== '1') return res.sendStatus(426);
  const origin = req.get('origin');
  if (
    !origin ||
    !(social.test(req.path) || req.path === '/api/tuner/v1/capabilities')
  )
    return next();
  try {
    if (!(await byOrigin(origin))?.active) return res.sendStatus(403);
    res.locals.tunerCors = true;
    res.vary('Origin');
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers':
        'Content-Type,X-Tuner-Server,X-Tuner-Viewer,X-Tuner-Version',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
  } catch {
    return res.sendStatus(503);
  }
}
@Controller('tuner/v1')
export class TunerController {
  constructor(
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE) private auth: ClientProxy,
    @Inject(ServiceTokens.PROFILE_SERVICE) private profile: ClientProxy,
    @Inject(ServiceTokens.SOCIAL_SERVICE) private social: ClientProxy
  ) {}
  private async call(client: ClientProxy, cmd: string, payload: any) {
    const result = await firstValueFrom(client.send({ cmd }, payload));
    if (result?.status)
      throw new HttpException('Tuner request declined', result.status);
    return result;
  }
  @Get('capabilities')
  capabilities() {
    return {
      version: 1,
      capabilities: [
        'registration',
        'pairing',
        'connections',
        'sync',
        'social',
        'rooms',
        'installation',
      ],
    };
  }
  @UseGuards(AuthGuard)
  @Post('settings')
  async settings(@User() user: UserDetails, @Req() req: Request) {
    if (!enabled()) throw new ServiceUnavailableException();
    const body = req.body;
    if (!user?.userId || !body || !req.is('application/json'))
      throw new BadRequestException();
    if (body.action === 'privacy')
      return this.call(this.social, TunerCommands.social, {
        account: user.userId,
        action: 'privacy',
        body,
      });
    const owner =
      body.action === 'register'
        ? (
            await this.call(this.social, TunerCommands.social, {
              account: user.userId,
              action: 'actor',
            })
          ).name
        : undefined;
    return this.call(this.auth, TunerCommands.manage, {
      account: user.userId,
      owner,
      body,
    });
  }
  /** Installation-signed (aud tuner-admin): a paired server disconnecting itself. */
  @Post('disconnect')
  async disconnect(@Req() req: Request) {
    const verified = await proof(
      /^Bearer (\S+)$/.exec(req.get('authorization') ?? '')?.[1] ?? '',
      'tuner-admin'
    );
    if (!verified) throw new ForbiddenException();
    await revokeInstallation(verified.installation.serverId);
    return { ok: true };
  }
  /**
   * Installation-signed (aud tuner-admin): a paired server updates its own
   * access level and display name. The record's `version` is deliberately left
   * alone: grants and sessions compare it, and a settings edit must not sign
   * viewers out.
   */
  @Post('installation')
  @HttpCode(200)
  async installation(@Req() req: Request) {
    const verified = await proof(
      /^Bearer (\S+)$/.exec(req.get('authorization') ?? '')?.[1] ?? '',
      'tuner-admin'
    );
    if (!verified) throw new ForbiddenException();
    const body = req.body;
    if (!body || typeof body !== 'object' || !req.is('application/json'))
      throw new BadRequestException();
    const { access, name: raw } = body as { access?: unknown; name?: unknown };
    if (access === undefined && raw === undefined)
      throw new BadRequestException();
    if (access !== undefined && !TUNER_ACCESS.includes(access as TunerAccess))
      throw new BadRequestException();
    const name = raw === undefined ? undefined : trimName(raw);
    if (raw !== undefined && name === null) throw new BadRequestException();
    const id = verified.installation.serverId;
    try {
      return await change<
        Installation,
        { ok: true; access: TunerAccess; name: string }
      >(
        serverKey(id),
        () => {
          throw new Error('Unknown server');
        },
        (s) => {
          if (s.revoked) throw new Error('Revoked');
          if (access !== undefined) s.access = access as TunerAccess;
          if (name) s.name = name;
          return { ok: true, access: s.access ?? 'members', name: s.name };
        }
      );
    } catch {
      throw new ForbiddenException();
    }
  }
  @Post('sync')
  async sync(@Req() req: Request & { rawBody?: Buffer }) {
    if (
      !req.rawBody ||
      req.rawBody.length > 1048576 ||
      !req.is('application/json')
    )
      throw new BadRequestException();
    const verified = await proof(
      /^Bearer (\S+)$/.exec(req.get('authorization') ?? '')?.[1] ?? '',
      'tuner-sync',
      req.rawBody
    );
    if (!verified) throw new ForbiddenException();
    const body = JSON.parse(req.rawBody.toString('utf8'));
    if (body?.version !== undefined && body.version !== 1)
      throw new HttpException('Unsupported protocol', 426);
    if (
      typeof body?.viewer !== 'string' ||
      !/^[-\w]{43}$/.test(body.viewer) ||
      typeof body.generation !== 'string'
    )
      throw new BadRequestException();
    const { serverId, version } = verified.installation;
    return this.call(this.profile, TunerCommands.sync, {
      serverId,
      version,
      body,
    });
  }
  @Get(['inbox', 'feed', 'watching'])
  list(@Req() req: Request) {
    return this.interactive(req);
  }
  @Post(['recommendations', 'watching', 'logout'])
  write(@Req() req: Request) {
    return this.interactive(req);
  }
  private async interactive(req: Request) {
    const id = req.get('X-Tuner-Server');
    if (
      !id ||
      !/^[-\w]{1,128}$/.test(id) ||
      !social.test(req.path) ||
      (req.method === 'POST' && !req.is('application/json'))
    )
      throw new ForbiddenException();
    const token = req.cookies?.['__Host-ot_tuner_' + id];
    const identity = await currentSession(token, req.get('origin') ?? '', id);
    // A newer sign-in in a second tab may have replaced the OT cookie.
    if (!identity || identity.grant.viewer !== req.get('X-Tuner-Viewer'))
      throw new ForbiddenException();
    let action = social.exec(req.path)![1];
    if (action === 'logout') {
      await (await store()).del(sessionKey(token));
      req.res?.clearCookie('__Host-ot_tuner_' + id, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/',
      });
      return { ok: true };
    }
    if (action === 'watching' && req.method === 'POST') action = 'publish';
    return this.call(this.social, TunerCommands.social, {
      account: identity.grant.account,
      action,
      serverId: id,
      body: req.body,
    });
  }
}
