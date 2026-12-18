import { ClientProxy } from '@nestjs/microservices';
import { TunerCommands } from '@optimistic-tanuki/constants';
import {
  byOrigin,
  currentSession,
  enabled,
  proof,
  ticket,
} from '@optimistic-tanuki/tuner-server';
import { firstValueFrom } from 'rxjs';
import type { Socket } from 'socket.io';

export function chatCors(
  req: any,
  done: (error: Error | null, options: any) => void
) {
  const origin = req.headers?.origin;
  const fallback = () =>
    done(null, {
      origin: process.env.CORS_ORIGIN || '*',
      credentials: !!process.env.CORS_ORIGIN,
    });
  if (!enabled() || !origin) return fallback();
  void byOrigin(origin).then(
    (s) => (s?.active ? done(null, { origin, credentials: true }) : fallback()),
    fallback
  );
}
interface Subscription {
  connection: string;
  channel: string;
  session: string;
  token: string;
  origin: string;
  until: number;
  timer?: NodeJS.Timeout;
  last?: any;
  busy?: boolean;
}
export class TunerSocket {
  private subscriptions = new Map<Socket, Subscription>();
  constructor(private chat: ClientProxy, private social: ClientProxy) {}
  async accept(socket: Socket) {
    const origin = socket.handshake?.headers?.origin;
    if (
      !enabled() ||
      !origin ||
      !socket.handshake.headers.cookie?.includes('__Host-ot_tuner_')
    )
      return false;
    const s = await byOrigin(origin);
    if (!s?.active) return false;
    // A Tuner cookie must never grant access to ordinary chat events.
    socket.use(([event], next) =>
      event.startsWith('tuner:') ? next() : next(Error('Wrong session'))
    );
    const prefix = '__Host-ot_tuner_' + s.serverId + '=';
    const token = socket.handshake.headers.cookie
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(prefix))
      ?.slice(prefix.length);
    if (!token || !(await currentSession(token, origin, s.serverId)))
      throw Error('Sign in');
    return true;
  }
  private async call(sub: Subscription, action: string, payload: any = {}) {
    const session = await currentSession(sub.token, sub.origin);
    if (!session || (action !== 'leave' && sub.until <= Date.now()))
      throw Error('Expired session');
    const { account, serverId, viewer, generation } = session.grant;
    const actor = await firstValueFrom(
      this.social.send(
        { cmd: TunerCommands.social },
        { action: 'actor', account }
      )
    );
    if (!actor?.id) throw Error('Missing profile');
    const result = await firstValueFrom(
      this.chat.send(
        { cmd: TunerCommands.room },
        {
          account,
          serverId,
          viewer,
          generation,
          connection: sub.connection,
          channel: sub.channel,
          actor,
          action,
          payload,
        }
      )
    );
    if (result?.closed) throw Error('Membership ended');
    if (result?.evidence) {
      const { id, text, author } = result.evidence;
      return firstValueFrom(
        this.social.send(
          { cmd: TunerCommands.social },
          {
            account,
            action: 'report',
            serverId,
            body: { channel: sub.channel, id, text, author },
          }
        )
      );
    }
    return result;
  }
  async admit(socket: Socket, jwt: string, renew = false) {
    const origin = socket.handshake?.headers?.origin;
    const checked = await proof(jwt, 'tuner-room');
    if (!checked || !origin || origin !== checked.installation.origin)
      throw Error('Invalid proof');
    const { channel, session, viewer, exp } = checked.claims;
    if (
      typeof channel !== 'string' ||
      !channel ||
      channel.length > 256 ||
      typeof session !== 'string' ||
      !/^[-\w]{43}$/.test(session)
    )
      throw Error('Malformed proof');
    const prefix = '__Host-ot_tuner_' + checked.installation.serverId + '=';
    const token = socket.handshake.headers.cookie
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(prefix))
      ?.slice(prefix.length);
    if (
      !token ||
      !viewer ||
      (await currentSession(token, origin))?.grant.viewer !== viewer
    )
      throw Error('Viewer mismatch');
    const old = this.subscriptions.get(socket);
    if (renew) {
      if (
        !old ||
        old.channel !== channel ||
        old.session !== session ||
        old.until <= Date.now()
      )
        throw Error('Room changed');
      await this.call(old, 'renew', checked.claims);
      old.until = exp * 1000;
      return { ok: true };
    }
    if (old) throw Error('Already joined');
    const sub: Subscription = {
      token,
      origin,
      channel,
      session,
      until: exp * 1000,
      connection: ticket(),
    };
    this.subscriptions.set(socket, sub);
    const room = await this.call(sub, 'join', checked.claims);
    if (this.subscriptions.get(socket) !== sub) throw Error('Left room');
    sub.last = room;
    sub.timer = setInterval(() => void this.refresh(socket, sub), 2000);
    sub.timer.unref();
    return room;
  }
  private async refresh(socket: Socket, sub: Subscription) {
    if (sub.busy) return;
    sub.busy = true;
    try {
      const room = await this.call(sub, 'snapshot');
      if (this.subscriptions.get(socket) !== sub) return;
      if (room.moderator !== sub.last.moderator)
        throw Error('Permissions changed');
      const previous = new Set(sub.last.messages.map((m: any) => m.id));
      for (const line of room.messages)
        if (!previous.delete(line.id)) socket.emit('tuner:message', line);
      for (const id of previous) socket.emit('tuner:remove', id);
      if (JSON.stringify(room.members) !== JSON.stringify(sub.last.members))
        socket.emit('tuner:roster', room.members);
      sub.last = room;
    } catch {
      this.leave(socket, true);
    } finally {
      sub.busy = false;
    }
  }
  async event(socket: Socket, action: string, payload: any) {
    const sub = this.subscriptions.get(socket);
    if (
      !sub?.last ||
      !['send', 'remove', 'timeout', 'ban', 'report'].includes(action)
    )
      return { ok: false };
    return this.call(sub, action, payload);
  }
  leave(socket: Socket, notify = false) {
    const sub = this.subscriptions.get(socket);
    if (sub) {
      this.subscriptions.delete(socket);
      clearInterval(sub.timer);
      void this.call(sub, 'leave').catch(() => undefined);
    }
    if (notify) socket.emit('tuner:closed');
  }
}
