import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { StatocystCommands } from '@optimistic-tanuki/constants';
import {
  MusicState,
  PlaylistSnapshot,
  StatocystActor,
  StatocystAdminAccountDetailDto,
  StatocystAdminAccountListDto,
  StatocystAdminAccountPayload,
  StatocystAdminListAccountsPayload,
  StatocystAdminRevokeDevicePayload,
  StatocystDeleteLibraryPayload,
  StatocystDeviceDto,
  StatocystLibraryDto,
  StatocystLibraryListDto,
  StatocystListDevicesPayload,
  StatocystListLibrariesPayload,
  StatocystRegisterDevicePayload,
  StatocystRevokeDevicePayload,
  StatocystSessionDto,
  StatocystSessionPayload,
  StatocystUpsertLibraryPayload,
} from '@optimistic-tanuki/statocyst-contracts';
import { AdminService } from './services/admin.service';
import { AccountService } from './services/account.service';
import { DeviceService } from './services/device.service';
import { LibraryService } from './services/library.service';
import { toAccountDto, toDeviceDto, toLibraryDto } from './statocyst-mappers';

@Controller()
export class AppController {
  constructor(
    private readonly accounts: AccountService,
    private readonly devices: DeviceService,
    private readonly libraries: LibraryService,
    private readonly admin: AdminService
  ) {}

  @MessagePattern({ cmd: StatocystCommands.MUSIC_SYNC })
  syncMusic(
    @Payload() payload: { actor: StatocystActor; changes: MusicState }
  ) {
    return this.accounts.syncMusic(payload.actor, payload.changes);
  }

  @MessagePattern({ cmd: StatocystCommands.PLAYLISTS })
  playlists(
    @Payload() payload: { actor: StatocystActor; snapshot?: PlaylistSnapshot }
  ) {
    return this.accounts.playlists(payload.actor, payload.snapshot);
  }

  @MessagePattern({ cmd: StatocystCommands.GET_OR_CREATE_ACCOUNT })
  async session(
    @Payload() payload: StatocystSessionPayload
  ): Promise<StatocystSessionDto> {
    const account = await this.accounts.getOrCreate(payload.actor);
    const device = await this.devices.touch(account.id, payload.deviceKey);
    return {
      account: toAccountDto(account),
      device: device ? toDeviceDto(device) : null,
    };
  }

  @MessagePattern({ cmd: StatocystCommands.REGISTER_DEVICE })
  async registerDevice(
    @Payload() payload: StatocystRegisterDevicePayload
  ): Promise<StatocystDeviceDto> {
    const account = await this.accounts.ensure(payload.actor);
    return toDeviceDto(await this.devices.register(account.id, payload.device));
  }

  @MessagePattern({ cmd: StatocystCommands.LIST_DEVICES })
  async listDevices(
    @Payload() payload: StatocystListDevicesPayload
  ): Promise<StatocystDeviceDto[]> {
    const account = await this.accounts.ensure(payload.actor);
    return (await this.devices.list(account.id)).map(toDeviceDto);
  }

  @MessagePattern({ cmd: StatocystCommands.REVOKE_DEVICE })
  async revokeDevice(
    @Payload() payload: StatocystRevokeDevicePayload
  ): Promise<StatocystDeviceDto> {
    const account = await this.accounts.ensure(payload.actor);
    return toDeviceDto(await this.devices.revoke(account.id, payload.deviceId));
  }

  @MessagePattern({ cmd: StatocystCommands.LIST_LIBRARIES })
  async listLibraries(
    @Payload() payload: StatocystListLibrariesPayload
  ): Promise<StatocystLibraryListDto> {
    const account = await this.accounts.ensure(payload.actor);
    await this.devices.resolveForSync(account.id, payload.deviceKey);
    const { items, cursor } = await this.libraries.list(
      account.id,
      payload.since
    );
    return { items: items.map(toLibraryDto), cursor };
  }

  @MessagePattern({ cmd: StatocystCommands.UPSERT_LIBRARY })
  async upsertLibrary(
    @Payload() payload: StatocystUpsertLibraryPayload
  ): Promise<StatocystLibraryDto> {
    const account = await this.accounts.ensure(payload.actor);
    const device = await this.devices.resolveForSync(
      account.id,
      payload.deviceKey
    );
    return toLibraryDto(
      await this.libraries.upsert(
        account.id,
        payload.serverId,
        payload.library,
        device?.id ?? null
      )
    );
  }

  @MessagePattern({ cmd: StatocystCommands.DELETE_LIBRARY })
  async deleteLibrary(
    @Payload() payload: StatocystDeleteLibraryPayload
  ): Promise<StatocystLibraryDto> {
    const account = await this.accounts.ensure(payload.actor);
    const device = await this.devices.resolveForSync(
      account.id,
      payload.deviceKey
    );
    return toLibraryDto(
      await this.libraries.remove(
        account.id,
        payload.serverId,
        payload.baseVersion,
        device?.id ?? null
      )
    );
  }

  @MessagePattern({ cmd: StatocystCommands.ADMIN_LIST_ACCOUNTS })
  async adminListAccounts(
    @Payload() payload: StatocystAdminListAccountsPayload
  ): Promise<StatocystAdminAccountListDto> {
    return await this.admin.listAccounts(payload?.search, payload?.page);
  }

  @MessagePattern({ cmd: StatocystCommands.ADMIN_GET_ACCOUNT })
  async adminGetAccount(
    @Payload() payload: StatocystAdminAccountPayload
  ): Promise<StatocystAdminAccountDetailDto> {
    return await this.admin.getAccount(payload?.accountId);
  }

  @MessagePattern({ cmd: StatocystCommands.ADMIN_REVOKE_DEVICE })
  async adminRevokeDevice(
    @Payload() payload: StatocystAdminRevokeDevicePayload
  ): Promise<StatocystDeviceDto> {
    return await this.admin.revokeDevice(payload?.deviceId);
  }
}
