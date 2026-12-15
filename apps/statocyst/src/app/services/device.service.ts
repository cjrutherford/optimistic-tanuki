import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  RegisterDeviceDto,
  STATOCYST_PLATFORMS,
} from '@optimistic-tanuki/statocyst-contracts';
import { StatocystDevice } from '../../entities';
import {
  badRequest,
  forbidden,
  isUniqueViolation,
  notFound,
} from '../statocyst-errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DeviceService {
  constructor(
    @Inject(getRepositoryToken(StatocystDevice))
    private readonly devices: Repository<StatocystDevice>
  ) {}

  private validate(dto: RegisterDeviceDto): void {
    const text = (value: unknown, max: number): boolean =>
      typeof value === 'string' && value.length > 0 && value.length <= max;
    if (
      !dto ||
      !text(dto.deviceKey, 128) ||
      !text(dto.name, 120) ||
      !text(dto.appVersion, 40) ||
      !STATOCYST_PLATFORMS.includes(dto.platform)
    ) {
      throw badRequest('Invalid device registration');
    }
  }

  /** Upsert by (account, deviceKey). A revoked device cannot re-register. */
  async register(
    accountId: string,
    dto: RegisterDeviceDto
  ): Promise<StatocystDevice> {
    this.validate(dto);
    const find = () =>
      this.devices.findOne({ where: { accountId, deviceKey: dto.deviceKey } });
    const existing = await find();
    if (existing?.revokedAt) {
      throw forbidden('This device has been revoked');
    }
    if (existing) {
      // A concurrent revoke must never be overwritten by a stale entity.
      await this.devices.update(
        { id: existing.id, accountId },
        {
          name: dto.name,
          platform: dto.platform,
          appVersion: dto.appVersion,
          lastSeenAt: new Date(),
        }
      );
      const current = await find();
      if (!current || current.revokedAt)
        throw forbidden('This device has been revoked');
      return current;
    }
    try {
      return await this.devices.save(
        this.devices.create({
          accountId,
          deviceKey: dto.deviceKey,
          name: dto.name,
          platform: dto.platform,
          appVersion: dto.appVersion,
          lastSeenAt: new Date(),
          revokedAt: null,
        })
      );
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      const winner = await find();
      if (winner?.revokedAt) {
        throw forbidden('This device has been revoked');
      }
      return winner as StatocystDevice;
    }
  }

  async list(accountId: string): Promise<StatocystDevice[]> {
    return await this.devices.find({
      where: { accountId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async revoke(accountId: string, deviceId: string): Promise<StatocystDevice> {
    if (typeof deviceId !== 'string' || !UUID.test(deviceId)) {
      throw notFound('Device not found');
    }
    const device = await this.devices.findOne({
      where: { id: deviceId, accountId },
    });
    if (!device) {
      throw notFound('Device not found');
    }
    if (!device.revokedAt) {
      device.revokedAt = new Date();
      return await this.devices.save(device);
    }
    return device;
  }

  /**
   * Session ping from a device. Unknown keys are ignored and a revoked device
   * is returned untouched so the client can see it has been revoked.
   */
  async touch(
    accountId: string,
    deviceKey: string | undefined
  ): Promise<StatocystDevice | null> {
    if (!deviceKey) {
      return null;
    }
    const device = await this.devices.findOne({
      where: { accountId, deviceKey },
    });
    if (!device || device.revokedAt) {
      return device;
    }
    await this.devices.update(
      { id: device.id, accountId },
      { lastSeenAt: new Date() }
    );
    return this.devices.findOne({ where: { id: device.id, accountId } });
  }

  /**
   * The device a library request is attributed to, or null for an unknown key.
   * A revoked device may not sync.
   */
  async resolveForSync(
    accountId: string,
    deviceKey: string | undefined
  ): Promise<StatocystDevice | null> {
    if (!deviceKey) {
      return null;
    }
    const device = await this.devices.findOne({
      where: { accountId, deviceKey },
    });
    if (device?.revokedAt) {
      throw forbidden('This device has been revoked');
    }
    return device;
  }
}
