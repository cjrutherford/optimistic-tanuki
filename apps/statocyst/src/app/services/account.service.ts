import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  MusicState,
  PlaylistSnapshot,
  StatocystActor,
} from '@optimistic-tanuki/statocyst-contracts';
import { StatocystAccount } from '../../entities';
import { mergeMusic } from './music-sync';
import { badRequest, isUniqueViolation } from '../statocyst-errors';

@Injectable()
export class AccountService {
  constructor(
    @Inject(getRepositoryToken(StatocystAccount))
    private readonly accounts: Repository<StatocystAccount>
  ) {}

  async syncMusic(
    actor: StatocystActor,
    changes: MusicState
  ): Promise<MusicState> {
    const { id } = await this.ensure(actor);
    return this.accounts.manager.transaction(async (manager) => {
      const repo = manager.getRepository(StatocystAccount);
      const row = await repo.findOneOrFail({
        where: { id },
        select: { musicState: true },
        lock: { mode: 'pessimistic_write' },
      });
      const { state, response, dirty } = mergeMusic(row.musicState, changes);
      if (dirty) await repo.update({ id }, { musicState: state });
      return response;
    });
  }

  async playlists(actor: StatocystActor, snapshot?: PlaylistSnapshot) {
    const { id } = await this.ensure(actor);
    if (snapshot === undefined) {
      const row = await this.accounts.findOneOrFail({
        where: { id },
        select: { playlists: true, playlistRevision: true },
      });
      return { revision: row.playlistRevision, playlists: row.playlists };
    }
    const ids = new Set<string>();
    const { revision, playlists } = snapshot;
    if (
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      !Array.isArray(playlists) ||
      playlists.length > 1000 ||
      Buffer.byteLength(JSON.stringify(playlists)) > 8 * 1024 * 1024
    ) {
      throw badRequest('Invalid playlist snapshot');
    }
    for (const p of playlists) {
      if (
        !p ||
        typeof p.id !== 'string' ||
        !/^pl_[a-z0-9_]+$/.test(p.id) ||
        p.id.length > 128 ||
        ids.has(p.id) ||
        typeof p.name !== 'string' ||
        !p.name.trim() ||
        p.name.length > 1024 ||
        !Number.isSafeInteger(p.createdAt) ||
        p.createdAt < 0 ||
        !Array.isArray(p.trackIds) ||
        p.trackIds.some(
          (ref) =>
            typeof ref !== 'string' ||
            !/^(j[a-f0-9]{16})?\.i[a-f0-9]{16}\.(m[a-f0-9]{16})?$/.test(ref)
        )
      ) {
        throw badRequest('Invalid playlist');
      }
      ids.add(p.id);
    }
    const result = await this.accounts.update(
      { id, playlistRevision: revision },
      {
        playlistRevision: revision + 1,
        playlists: playlists.map(({ id, name, createdAt, trackIds }) => ({
          id,
          name,
          createdAt,
          trackIds,
        })),
      }
    );
    return result.affected === 1
      ? { revision: revision + 1 }
      : { conflict: true };
  }

  private assertActor(actor: StatocystActor | undefined): StatocystActor {
    if (
      !actor ||
      typeof actor.userId !== 'string' ||
      actor.userId.length === 0 ||
      typeof actor.email !== 'string' ||
      actor.email.length === 0
    ) {
      throw badRequest('An authenticated user is required');
    }
    return actor;
  }

  /**
   * The account for an authenticated Open Tanuki user, created on first sight.
   * Every other operation scopes its queries by the id this returns, so there
   * is no way to name another account's rows.
   */
  async ensure(actor: StatocystActor): Promise<StatocystAccount> {
    const { userId, email, name, profileId } = this.assertActor(actor);
    const existing = await this.accounts.findOne({ where: { userId } });
    if (existing) {
      return existing;
    }
    try {
      return await this.accounts.save(
        this.accounts.create({
          userId,
          email,
          displayName: name ?? null,
          profileId: profileId ?? null,
          lastSeenAt: new Date(),
        })
      );
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      // Two first requests raced; the other one won.
      return await this.accounts.findOneOrFail({ where: { userId } });
    }
  }

  /** Session start: ensure the account, refresh identity fields, mark it seen. */
  async getOrCreate(actor: StatocystActor): Promise<StatocystAccount> {
    const account = await this.ensure(actor);
    account.email = actor.email;
    account.displayName = actor.name ?? account.displayName ?? null;
    account.profileId = actor.profileId ?? account.profileId ?? null;
    account.lastSeenAt = new Date();
    return await this.accounts.save(account);
  }
}
