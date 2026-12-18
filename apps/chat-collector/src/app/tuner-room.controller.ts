import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { TunerCommands } from '@optimistic-tanuki/constants';
import {
  change,
  digest,
  grantKey,
  Installation,
  serverKey,
  store,
  ticket,
  enabled,
} from '@optimistic-tanuki/tuner-server';

const WEEK = 7 * 86400000;
interface Member {
  owner: boolean;
  id: string;
  name: string;
  session: string;
  until: number;
  floor: number;
}
interface Line {
  id: string;
  at: number;
  author: string;
  name: string;
  text: string;
  divider?: boolean;
  expires: number;
}
interface Room {
  members: Record<string, Member>;
  messages: Line[];
  start?: number;
  stop?: number;
}
interface Restrictions {
  until: Record<string, number>;
  audit: object[];
}
interface Input {
  action: string;
  serverId: string;
  account: string;
  viewer: string;
  generation: string;
  connection: string;
  channel: string;
  actor: { id: string; name: string; hidden: string[] };
  payload: any;
}
function stamp(v: unknown) {
  if (typeof v !== 'string') return NaN;
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) ([+-])(\d\d)(\d\d)$/.exec(
    v
  );
  return m
    ? Date.parse(
        m[1] +
          '-' +
          m[2] +
          '-' +
          m[3] +
          'T' +
          m[4] +
          ':' +
          m[5] +
          ':' +
          m[6] +
          m[7] +
          m[8] +
          ':' +
          m[9]
      )
    : NaN;
}
function prune(room: Room, now: number) {
  room.messages = room.messages.filter((m) => m.expires > now);
  for (const [id, m] of Object.entries(room.members))
    if (m.until <= now) delete room.members[id];
}
function line(room: Room, now: number, text: string, author = '', name = '') {
  room.messages.push({
    id: ticket(),
    at: now,
    text,
    name,
    author,
    divider: !author,
    expires: (room.stop && room.stop > now ? room.stop : now) + WEEK,
  });
}
const empty = (): Room => ({ members: {}, messages: [] });
export function step(
  room: Room,
  input: Input,
  s: Installation,
  limits: Restrictions,
  now: number
) {
  const { actor, action, connection, payload, account } = input;
  prune(room, now);
  const owner = s.ownerId === account,
    moderator = owner || s.moderators.includes(actor.id);
  const hidden = new Set(actor.hidden);
  let m = room.members[connection];
  if (action === 'leave') {
    delete room.members[connection];
    return { ok: true };
  }
  if (limits.until[actor.id] > now) return { closed: true };
  if (action === 'join' || action === 'renew') {
    if (
      !payload.session ||
      payload.exp * 1000 <= now ||
      (action === 'renew' &&
        (!m || m.session !== payload.session || m.id !== actor.id))
    )
      return { closed: true };
    const start = stamp(payload.start),
      stop = stamp(payload.stop);
    const known = start <= now && stop > now && stop - start <= WEEK;
    if (known && (!room.start || start > room.start)) {
      const changed = room.start !== undefined || room.messages.length > 0;
      room.start = start;
      room.stop = stop;
      if (changed) line(room, now, 'New program');
    }
    if (!m)
      m = room.members[connection] = {
        owner,
        id: actor.id,
        name: actor.name,
        session: payload.session,
        until: 0,
        floor: known ? start : now - 900000,
      };
    m.until = payload.exp * 1000;
  }
  if (!m || m.id !== actor.id) return { closed: true };
  if (action === 'send') {
    if (
      typeof payload.text !== 'string' ||
      !payload.text.trim() ||
      payload.text.length > 1000
    )
      return { ok: false };
    line(room, now, payload.text.trim(), actor.id, actor.name);
    return { ok: true };
  }
  const visible = (l: Line) => l.at >= m.floor && !hidden.has(l.author);
  if (action === 'report' || action === 'remove') {
    const target = room.messages.find(
      (l) => l.id === payload.id && visible(l) && !l.divider
    );
    if (!target) return { ok: false };
    if (action === 'report') return { evidence: target };
    if (!moderator) return { ok: false };
    room.messages = room.messages.filter((l) => l !== target);
    return { ok: true, removed: target.id };
  }
  if (action === 'timeout' || action === 'ban') {
    const target = Object.values(room.members).find(
      (x) => x.id === payload.id && !hidden.has(x.id)
    );
    if (
      !moderator ||
      !target ||
      target.owner ||
      target.id === actor.id ||
      (s.moderators.includes(target.id) && !owner)
    )
      return { ok: false };
    return { sanction: target.id };
  }
  const members = new Map<string, { id: string; name: string }>();
  for (const entry of Object.values(room.members))
    if (!hidden.has(entry.id) && !(limits.until[entry.id] > now))
      members.set(entry.id, { id: entry.id, name: entry.name });
  return {
    moderator,
    members: [...members.values()],
    messages: room.messages
      .filter(visible)
      .map(({ id, name, text, divider }) => ({ id, name, text, divider })),
  };
}
@Controller()
export class TunerRoomController {
  private timer?: NodeJS.Timeout;
  onModuleInit() {
    if (!enabled()) return;
    this.timer = setInterval(
      () => void this.purge().catch(() => undefined),
      30000
    );
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async purge() {
    const db = await store();
    for (const key of await db.zRangeByScore('room-expiry', 0, Date.now(), {
      LIMIT: { offset: 0, count: 100 },
    })) {
      await change(String(key), empty, (r) => prune(r, Date.now()));
      await this.schedule(String(key));
    }
  }
  private async schedule(key: string) {
    const db = await store();
    await db.eval(
      `local raw=redis.call('get',KEYS[1]);local first=nil
 if raw then local room=cjson.decode(raw);for _,m in ipairs(room.messages) do if not first or m.expires<first then first=m.expires end end end
 if first then redis.call('zadd','room-expiry',first,KEYS[1]) else redis.call('zrem','room-expiry',KEYS[1]) end return 1`,
      { keys: [key] }
    );
  }
  @MessagePattern({ cmd: TunerCommands.room })
  async run(@Payload() input: Input) {
    const { serverId, channel, actor, action } = input;
    const key = 'room:' + serverId + ':' + digest(channel),
      restrictions = 'limits:' + serverId;
    const guards = [
      serverKey(serverId),
      grantKey(serverId, input.viewer),
      restrictions,
    ];
    const result = await change(
      key,
      empty,
      (room, [s, g, limits]) => {
        if (
          !s?.active ||
          s.revoked ||
          g?.account !== input.account ||
          g?.version !== s.version ||
          g?.generation !== input.generation
        )
          return { closed: true };
        return step(
          room,
          input,
          s,
          limits ?? { until: {}, audit: [] },
          Date.now()
        );
      },
      guards,
      Date.now() + 2 * WEEK + 60000
    );
    if (['join', 'renew', 'send', 'remove'].includes(action))
      await this.schedule(String(key));
    if (result.sanction || result.removed) {
      return change(
        restrictions,
        (): Restrictions => ({ until: {}, audit: [] }),
        (limits, [s, g]) => {
          if (
            !s ||
            s.revoked ||
            s.version !== g?.version ||
            g?.generation !== input.generation ||
            !(s.ownerId === input.account || s.moderators.includes(actor.id))
          )
            return { ok: false };
          if (result.sanction)
            limits.until[result.sanction] =
              action === 'ban' ? Number.MAX_SAFE_INTEGER : Date.now() + 600000;
          limits.audit.push({
            actor: actor.id,
            action,
            target: result.sanction ?? result.removed,
            channel,
            at: Date.now(),
          });
          return { ok: true };
        },
        guards.slice(0, 2)
      );
    }
    return result;
  }
}
