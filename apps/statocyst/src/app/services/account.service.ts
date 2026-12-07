import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StatocystActor } from '@optimistic-tanuki/statocyst-contracts';
import { StatocystAccount } from '../../entities';
import { badRequest, isUniqueViolation } from '../statocyst-errors';

@Injectable()
export class AccountService {
  constructor(
    @Inject(getRepositoryToken(StatocystAccount))
    private readonly accounts: Repository<StatocystAccount>
  ) {}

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
