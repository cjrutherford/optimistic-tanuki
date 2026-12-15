import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OptomisitcTanukiAPIService } from '../generated/statocyst';
import {
  RegisterStatocystDevice,
  StatocystAdminAccountDetail,
  StatocystAdminAccountList,
  StatocystConflict,
  StatocystDevice,
  StatocystLibrary,
  StatocystLibraryList,
  StatocystSession,
  UpsertStatocystLibrary,
} from '../models';

/** Thrown for a 409 so callers can merge `current` and retry. */
export class StatocystConflictError extends Error {
  constructor(readonly conflict: StatocystConflict) {
    super(conflict.message);
    this.name = 'StatocystConflictError';
  }
}

const DEVICE_HEADER = 'x-statocyst-device';

@Injectable({ providedIn: 'root' })
export class StatocystService {
  private api = inject(OptomisitcTanukiAPIService);

  private headers(deviceKey?: string) {
    return deviceKey ? { headers: { [DEVICE_HEADER]: deviceKey } } : undefined;
  }

  private async call<T>(request: Promise<T>): Promise<T> {
    try {
      return await request;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        throw new StatocystConflictError(error.error as StatocystConflict);
      }
      throw error;
    }
  }

  getSession(deviceKey?: string): Promise<StatocystSession> {
    return firstValueFrom(
      this.api.statocystControllerSession<StatocystSession>(
        this.headers(deviceKey)
      )
    );
  }

  registerDevice(device: RegisterStatocystDevice): Promise<StatocystDevice> {
    return firstValueFrom(
      this.api.statocystControllerRegisterDevice<StatocystDevice>(device)
    );
  }

  listDevices(): Promise<StatocystDevice[]> {
    return firstValueFrom(
      this.api.statocystControllerListDevices<StatocystDevice[]>()
    );
  }

  revokeDevice(id: string): Promise<StatocystDevice> {
    return firstValueFrom(
      this.api.statocystControllerRevokeDevice<StatocystDevice>(id)
    );
  }

  listLibraries(
    since?: string,
    deviceKey?: string
  ): Promise<StatocystLibraryList> {
    return firstValueFrom(
      this.api.statocystControllerListLibraries<StatocystLibraryList>(
        since ? { since } : {},
        this.headers(deviceKey)
      )
    );
  }

  upsertLibrary(
    serverId: string,
    library: UpsertStatocystLibrary,
    deviceKey?: string
  ): Promise<StatocystLibrary> {
    return this.call(
      firstValueFrom(
        this.api.statocystControllerUpsertLibrary<StatocystLibrary>(
          serverId,
          library,
          this.headers(deviceKey)
        )
      )
    );
  }

  deleteLibrary(
    serverId: string,
    baseVersion: number,
    deviceKey?: string
  ): Promise<StatocystLibrary> {
    return this.call(
      firstValueFrom(
        this.api.statocystControllerDeleteLibrary<StatocystLibrary>(
          serverId,
          { baseVersion: String(baseVersion) },
          this.headers(deviceKey)
        )
      )
    );
  }

  /** Owner console only: needs the owner-console app scope (not this lib's interceptor). */
  adminListAccounts(
    search?: string,
    page?: number
  ): Promise<StatocystAdminAccountList> {
    return firstValueFrom(
      this.api.statocystAdminControllerListAccounts<StatocystAdminAccountList>({
        ...(search ? { search } : {}),
        ...(page ? { page: String(page) } : {}),
      })
    );
  }

  adminGetAccount(id: string): Promise<StatocystAdminAccountDetail> {
    return firstValueFrom(
      this.api.statocystAdminControllerGetAccount<StatocystAdminAccountDetail>(
        id
      )
    );
  }

  adminRevokeDevice(id: string): Promise<StatocystDevice> {
    return firstValueFrom(
      this.api.statocystAdminControllerRevokeDevice<StatocystDevice>(id)
    );
  }
}
