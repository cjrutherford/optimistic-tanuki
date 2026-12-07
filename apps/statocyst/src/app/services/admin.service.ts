import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import {
  StatocystAdminAccountDetailDto,
  StatocystAdminAccountListDto,
  StatocystDeviceDto,
} from '@optimistic-tanuki/statocyst-contracts';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../../entities';
import { notFound } from '../statocyst-errors';
import { toAccountDto, toDeviceDto } from '../statocyst-mappers';

const PAGE_SIZE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Cross-account reads for the owner console. The gateway only reaches these
 * handlers behind the owner-console scope check; they are the one place that
 * is deliberately not scoped to a single account, and they never return a
 * library's settings blob.
 */
@Injectable()
export class AdminService {
  constructor(
    @Inject(getRepositoryToken(StatocystAccount))
    private readonly accounts: Repository<StatocystAccount>,
    @Inject(getRepositoryToken(StatocystDevice))
    private readonly devices: Repository<StatocystDevice>,
    @Inject(getRepositoryToken(StatocystLibrary))
    private readonly libraries: Repository<StatocystLibrary>
  ) {}

  async listAccounts(
    search?: string,
    page?: number
  ): Promise<StatocystAdminAccountListDto> {
    const term = typeof search === 'string' ? search.trim().slice(0, 200) : '';
    const pageNumber =
      Number.isInteger(page) && (page as number) > 0 ? (page as number) : 1;
    // userId is a uuid column, so it can only be matched exactly.
    const where = term
      ? [
          { email: ILike(`%${term.replace(/[\\%_]/g, '\\$&')}%`) },
          ...(UUID.test(term) ? [{ userId: term }, { id: term }] : []),
        ]
      : undefined;
    const [rows, total] = await this.accounts.findAndCount({
      where,
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: (pageNumber - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });
    return {
      items: rows.map(toAccountDto),
      page: pageNumber,
      pageSize: PAGE_SIZE,
      total,
    };
  }

  async getAccount(accountId: string): Promise<StatocystAdminAccountDetailDto> {
    if (typeof accountId !== 'string' || !UUID.test(accountId)) {
      throw notFound('Account not found');
    }
    const account = await this.accounts.findOne({ where: { id: accountId } });
    if (!account) {
      throw notFound('Account not found');
    }
    const [devices, libraries] = await Promise.all([
      this.devices.find({
        where: { accountId },
        order: { createdAt: 'ASC', id: 'ASC' },
      }),
      this.libraries.find({
        where: { accountId },
        order: { name: 'ASC', id: 'ASC' },
      }),
    ]);
    return {
      account: toAccountDto(account),
      devices: devices.map(toDeviceDto),
      libraries: libraries.map((l) => ({
        serverId: l.serverId,
        name: l.name,
        urls: l.urls,
        version: l.version,
        deletedAt: l.deletedAt ? l.deletedAt.toISOString() : null,
      })),
    };
  }

  async revokeDevice(deviceId: string): Promise<StatocystDeviceDto> {
    if (typeof deviceId !== 'string' || !UUID.test(deviceId)) {
      throw notFound('Device not found');
    }
    const device = await this.devices.findOne({ where: { id: deviceId } });
    if (!device) {
      throw notFound('Device not found');
    }
    if (!device.revokedAt) {
      device.revokedAt = new Date();
      return toDeviceDto(await this.devices.save(device));
    }
    return toDeviceDto(device);
  }
}
