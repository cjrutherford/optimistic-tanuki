import { Controller, Inject } from '@nestjs/common';
import { ClientProxy, MessagePattern, Payload } from '@nestjs/microservices';
import {
  ProfileCommands,
  ServiceTokens,
  TunerCommands,
} from '@optimistic-tanuki/constants';
import { server, store, ticket } from '@optimistic-tanuki/tuner-server';
import { firstValueFrom } from 'rxjs';
import FollowService from './services/follow.service';
import { PrivacyService } from './services/privacy.service';
import { ReportReason } from '../entities/content-report.entity';

interface Profile {
  id: string;
  userId: string;
  profileName: string;
  appScope: string;
}
interface Post {
  id: string;
  from: string;
  to?: string;
  serverId: string;
  channel: string;
  title: string;
  start?: string;
  at: number;
  unlisted: boolean;
}
const scope = 'client-interface';
const valid = (v: unknown, n: number): v is string =>
  typeof v === 'string' &&
  v.trim().length > 0 &&
  v.length <= n &&
  !/[\p{C}]/u.test(v);

@Controller()
export class TunerSocialController {
  constructor(
    private follows: FollowService,
    private privacy: PrivacyService,
    @Inject(ServiceTokens.PROFILE_SERVICE) private profiles: ClientProxy
  ) {}
  // Match the client-interface effective profile. Do not merge unrelated app personas.
  private async member(where: {
    userId?: string;
    id?: string;
    profileName?: string;
  }) {
    const rows = await firstValueFrom<Profile[]>(
      this.profiles.send(
        { cmd: ProfileCommands.GetAll },
        {
          where: [
            { ...where, appScope: scope },
            { ...where, appScope: 'global' },
          ],
          select: ['id', 'userId', 'profileName', 'appScope'],
          take: 3,
        }
      )
    );
    if (
      !rows.length ||
      rows.some(
        (r) =>
          r.userId !== rows[0].userId || ![scope, 'global'].includes(r.appScope)
      )
    )
      return null;
    const profile = rows.find((p) => p.appScope === scope) ?? rows[0];
    if (!where.userId && profile.appScope === 'global') {
      const current: Profile | null = await this.member({
        userId: profile.userId,
      });
      if (current?.id !== profile.id) return null;
    }
    return profile;
  }
  private async hidden(me: string) {
    const [blocked, blockers, muted] = await Promise.all([
      this.privacy.getBlockedUsers(me),
      this.privacy.getBlockersOf(me),
      this.privacy.getActiveMutedUsers(me),
    ]);
    return new Set([
      ...blocked.map((x) => x.blockedId),
      ...blockers.map((x) => x.blockerId),
      ...muted.map((x) => x.mutedId),
    ]);
  }
  private async canReceive(to: string, from: string) {
    if ((await this.hidden(to)).has(from)) return false;
    const setting = (await (await store()).get('privacy:' + to)) ?? 'following';
    return (
      setting === 'everyone' ||
      (setting === 'following' &&
        (await this.follows.getFollowing(to)).some(
          (f) => f.followeeId === from
        ))
    );
  }
  private async save(post: Post) {
    const key = post.to ? 'inbox:' + post.to : 'posts:' + post.from;
    await (await store())
      .multi()
      .lPush(key, JSON.stringify(post))
      .lTrim(key, 0, 499)
      .exec();
  }
  @MessagePattern({ cmd: TunerCommands.social })
  async execute(
    @Payload()
    data: {
      account: string;
      action: string;
      serverId?: string;
      body?: any;
    }
  ) {
    const { account, action, body = {} } = data;
    const me = await this.member({ userId: account });
    if (!me) return { status: 403 };
    const db = await store();
    if (action === 'privacy') {
      if (body.policy !== undefined) {
        if (!['following', 'everyone', 'nobody'].includes(body.policy))
          return { status: 400 };
        await db.set('privacy:' + me.id, body.policy);
      }
      return {
        policy: (await db.get('privacy:' + me.id)) ?? 'following',
        profileId: me.id,
        name: me.profileName,
      };
    }
    const hidden = await this.hidden(me.id);
    if (action === 'actor')
      return { id: me.id, name: me.profileName, hidden: [...hidden] };
    if (action === 'report') {
      await this.privacy.reportContent(
        me.id,
        'message',
        body.id,
        ReportReason.OTHER,
        JSON.stringify({
          serverId: data.serverId,
          channel: body.channel,
          author: body.author,
          text: body.text,
        }),
        'tuner-daemon'
      );
      return { ok: true };
    }
    const s = await server(data.serverId!);
    if (!s?.active) return { status: 403 };
    if (action === 'recommendations' || action === 'publish') {
      if (action === 'publish' && body.channel === null) {
        await db.del('watch:' + me.id);
        return { ok: true };
      }
      if (!valid(body.channel, 256) || !valid(body.title, 300))
        return { status: 400 };
      const post: Post = {
        id: ticket(),
        from: me.id,
        serverId: s.serverId,
        channel: body.channel,
        title: body.title,
        at: Date.now(),
        unlisted: !s.listed,
      };
      if (action === 'publish') {
        if (body.audience !== 'mutual') return { status: 400 };
        await db.set('watch:' + me.id, JSON.stringify(post), { EX: 30 });
        return { ok: true };
      }
      if (!s.listed && body.confirmedUnlisted !== true) return { status: 409 };
      if (body.audience === 'private') {
        if (!valid(body.recipient, 128)) return { status: 400 };
        const target = await this.member({
          profileName: body.recipient.trim().replace(/^@/, ''),
        });
        if (
          !target ||
          target.id === me.id ||
          hidden.has(target.id) ||
          !(await this.canReceive(target.id, me.id))
        )
          return { status: 403 };
        post.to = target.id;
      } else if (body.audience !== 'followers') return { status: 400 };
      if (valid(body.start, 48)) post.start = body.start;
      await this.save(post);
      return { ok: true };
    }
    if (!['inbox', 'feed', 'watching'].includes(action)) return { status: 400 };
    const following = new Set(
      (await this.follows.getFollowing(me.id))
        .map((f) => f.followeeId)
        .filter((id) => !hidden.has(id))
    );
    const sources = [...following];
    let posts: Post[] = [];
    if (action === 'inbox')
      posts = (await db.lRange('inbox:' + me.id, 0, 99)).map((x) =>
        JSON.parse(String(x))
      );
    if (action === 'feed')
      posts = (
        await Promise.all(sources.map((id) => db.lRange('posts:' + id, 0, 49)))
      )
        .flat()
        .map((x) => JSON.parse(String(x)));
    if (action === 'watching') {
      const followers = new Set(
        (await this.follows.getFollowers(me.id)).map((f) => f.followerId)
      );
      const keys = sources
        .filter((id) => followers.has(id))
        .map((id) => 'watch:' + id);
      if (keys.length)
        posts = (await db.mGet(keys)).flatMap((x) =>
          x ? [JSON.parse(String(x))] : []
        );
    }
    const items = [];
    for (const p of posts.sort((a, b) => b.at - a.at)) {
      if (
        hidden.has(p.from) ||
        (action === 'inbox'
          ? p.to !== me.id || !(await this.canReceive(me.id, p.from))
          : !following.has(p.from) || p.to)
      )
        continue;
      const origin = await server(p.serverId);
      if (!origin?.active) continue;
      const author = await this.member({ id: p.from });
      if (!author) continue;
      // A presence update never discloses an unlisted origin. Delisting hides old public links.
      const url =
        origin.listed || (p.unlisted && action !== 'watching')
          ? origin.origin +
            '/watch?' +
            new URLSearchParams({
              channel: p.channel,
              ...(p.start ? { start: p.start } : {}),
            })
          : undefined;
      items.push({ id: p.id, title: p.title, name: author.profileName, url });
      if (items.length === 50) break;
    }
    return { items };
  }
}
