import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { STATOCYST_SETTINGS_MAX_BYTES } from '@optimistic-tanuki/constants';
import {
  STATOCYST_URL_TYPES,
  UpsertLibraryDto,
  findForbiddenSecretKey,
  isValidLibraryUrl,
} from '@optimistic-tanuki/statocyst-contracts';
import { StatocystAccount, StatocystLibrary } from '../../entities';
import {
  badRequest,
  isUniqueViolation,
  notFound,
  versionConflict,
} from '../statocyst-errors';
import { toLibraryDto } from '../statocyst-mappers';

const SERVER_ID = /^[A-Za-z0-9._-]{1,128}$/;

@Injectable()
export class LibraryService {
  constructor(
    @Inject(getRepositoryToken(StatocystLibrary))
    private readonly libraries: Repository<StatocystLibrary>
  ) {}

  /**
   * The gateway validates the DTO, but this service is reachable by any TCP
   * client and installs no ValidationPipe, so the no-secrets and URL rules are
   * enforced here as well.
   */
  private validate(serverId: string, dto: UpsertLibraryDto): void {
    if (typeof serverId !== 'string' || !SERVER_ID.test(serverId)) {
      throw badRequest('Invalid serverId');
    }
    if (!dto || typeof dto !== 'object') {
      throw badRequest('Library body is required');
    }
    const secretKey = findForbiddenSecretKey(dto);
    if (secretKey) {
      throw badRequest(
        `Libraries must not contain credentials: remove "${secretKey}"`
      );
    }
    if (dto.kind !== 'jellyfin') {
      throw badRequest('Unsupported library kind');
    }
    if (
      typeof dto.name !== 'string' ||
      dto.name.length === 0 ||
      dto.name.length > 200
    ) {
      throw badRequest('Invalid library name');
    }
    if (
      !Array.isArray(dto.urls) ||
      dto.urls.length === 0 ||
      dto.urls.length > 16 ||
      dto.urls.some(
        (entry) =>
          !entry ||
          !isValidLibraryUrl(entry.url) ||
          !STATOCYST_URL_TYPES.includes(entry.type)
      )
    ) {
      throw badRequest(
        'urls must be 1-16 http(s) URLs without credentials, each typed lan, public or relay'
      );
    }
    if (
      dto.settings !== undefined &&
      (typeof dto.settings !== 'object' ||
        dto.settings === null ||
        Array.isArray(dto.settings) ||
        Buffer.byteLength(JSON.stringify(dto.settings)) >
          STATOCYST_SETTINGS_MAX_BYTES)
    ) {
      throw badRequest(
        `settings must be an object of at most ${STATOCYST_SETTINGS_MAX_BYTES} bytes`
      );
    }
    for (const field of ['relayHost', 'userName'] as const) {
      const value = dto[field];
      if (value !== undefined && value !== null && typeof value !== 'string') {
        throw badRequest(`Invalid ${field}`);
      }
    }
  }

  private assertBaseVersion(value: unknown): number {
    if (value === undefined || value === null) {
      return 0;
    }
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      throw badRequest('baseVersion must be a non-negative integer');
    }
    return value;
  }

  // One cursor covers every server on this account. Allocate it under
  // the account lock so commits cannot arrive behind a cursor already read.
  private write(
    accountId: string,
    apply: (service: LibraryService, now: Date) => Promise<StatocystLibrary>
  ) {
    return this.libraries.manager.transaction(async (manager) => {
      await manager.findOneOrFail(StatocystAccount, {
        where: { id: accountId },
        lock: { mode: 'pessimistic_write' },
      });
      const repo = manager.getRepository(StatocystLibrary);
      const latest = await repo.findOne({
        where: { accountId },
        order: { updatedAt: 'DESC' },
      });
      return apply(
        new LibraryService(repo),
        this.nextTimestamp(latest?.updatedAt)
      );
    });
  }

  /** Strictly after `previous`, so the `updatedAt` cursor always advances. */
  private nextTimestamp(previous?: Date): Date {
    const now = new Date();
    return previous && now.getTime() <= previous.getTime()
      ? new Date(previous.getTime() + 1)
      : now;
  }

  private find(
    accountId: string,
    serverId: string
  ): Promise<StatocystLibrary | null> {
    return this.libraries.findOne({
      where: { accountId, serverId },
      order: { updatedAt: 'DESC' },
    });
  }

  /**
   * Everything changed since the cursor, tombstones included. The cursor is the
   * newest `updatedAt` returned (or the one passed in when nothing changed).
   */
  async list(
    accountId: string,
    since?: string
  ): Promise<{ items: StatocystLibrary[]; cursor: string | null }> {
    let sinceDate: Date | undefined;
    if (since !== undefined && since !== '') {
      sinceDate = new Date(since);
      if (Number.isNaN(sinceDate.getTime())) {
        throw badRequest('since must be a cursor returned by a previous sync');
      }
    }
    const items = await this.libraries.find({
      where: sinceDate
        ? { accountId, updatedAt: MoreThan(sinceDate) }
        : { accountId },
      order: { updatedAt: 'ASC', id: 'ASC' },
    });
    const cursor = items.length
      ? items[items.length - 1].updatedAt.toISOString()
      : sinceDate?.toISOString() ?? null;
    return { items, cursor };
  }

  /**
   * Create or update, guarded by `baseVersion`. Creating needs baseVersion 0 (or
   * none) and no existing row; updating needs the stored version. Re-adding a
   * deleted library revives its tombstone and needs the tombstone's version.
   */
  async upsert(
    accountId: string,
    serverId: string,
    dto: UpsertLibraryDto,
    deviceId: string | null
  ): Promise<StatocystLibrary> {
    this.validate(serverId, dto);
    const base = this.assertBaseVersion(dto.baseVersion);
    return this.write(accountId, (service, now) =>
      service.saveLibrary(accountId, serverId, dto, deviceId, base, now)
    );
  }

  private async saveLibrary(
    accountId: string,
    serverId: string,
    dto: UpsertLibraryDto,
    deviceId: string | null,
    base: number,
    now: Date
  ) {
    const existing = await this.find(accountId, serverId);

    if (!existing) {
      if (base !== 0) {
        throw versionConflict(null);
      }

      try {
        return await this.libraries.save(
          this.libraries.create({
            accountId,
            serverId,
            kind: dto.kind,
            name: dto.name,
            urls: dto.urls.map(({ url, type }) => ({ url, type })),
            relayHost: dto.relayHost ?? null,
            userName: dto.userName ?? null,
            settings: dto.settings ?? {},
            version: 1,
            updatedByDeviceId: deviceId,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
        );
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
        const winner = await this.find(accountId, serverId);
        throw versionConflict(winner ? toLibraryDto(winner) : null);
      }
    }

    if (existing.version !== base) {
      throw versionConflict(toLibraryDto(existing));
    }
    // The version in the WHERE clause makes the check atomic: of two writers
    // holding the same baseVersion only one row update matches.
    const result = await this.libraries.update(
      { id: existing.id, accountId, version: base },
      {
        kind: dto.kind,
        name: dto.name,
        urls: dto.urls.map(({ url, type }) => ({ url, type })),
        relayHost: dto.relayHost ?? null,
        userName: dto.userName ?? null,
        settings: dto.settings ?? {},
        version: base + 1,
        updatedByDeviceId: deviceId,
        updatedAt: now,
        deletedAt: null,
      }
    );
    return await this.afterGuardedWrite(
      result.affected ?? 0,
      accountId,
      serverId
    );
  }

  /** Tombstone a library. Deleting a tombstone again is a no-op. */
  async remove(
    accountId: string,
    serverId: string,
    baseVersion: number,
    deviceId: string | null
  ): Promise<StatocystLibrary> {
    if (typeof serverId !== 'string' || !SERVER_ID.test(serverId)) {
      throw badRequest('Invalid serverId');
    }
    const base = this.assertBaseVersion(baseVersion);
    return this.write(accountId, (service, now) =>
      service.deleteLibrary(accountId, serverId, deviceId, base, now)
    );
  }
  private async deleteLibrary(
    accountId: string,
    serverId: string,
    deviceId: string | null,
    base: number,
    now: Date
  ) {
    const existing = await this.find(accountId, serverId);
    if (!existing) {
      throw notFound('Library not found');
    }
    if (existing.deletedAt) {
      return existing;
    }
    if (existing.version !== base) {
      throw versionConflict(toLibraryDto(existing));
    }

    const result = await this.libraries.update(
      { id: existing.id, accountId, version: base },
      {
        version: base + 1,
        updatedByDeviceId: deviceId,
        updatedAt: now,
        deletedAt: now,
      }
    );
    return await this.afterGuardedWrite(
      result.affected ?? 0,
      accountId,
      serverId
    );
  }

  private async afterGuardedWrite(
    affected: number,
    accountId: string,
    serverId: string
  ): Promise<StatocystLibrary> {
    const current = await this.find(accountId, serverId);
    if (affected === 0) {
      throw versionConflict(current ? toLibraryDto(current) : null);
    }
    return current as StatocystLibrary;
  }
}
