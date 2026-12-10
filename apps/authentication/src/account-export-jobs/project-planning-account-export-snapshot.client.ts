import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  ProjectPlanningCommands,
  PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import {
  AccountExportCaptureGrant,
  AccountExportSnapshotDescriptor,
  AccountExportSnapshotReadResult,
} from '@optimistic-tanuki/models';
import {
  AccountExportProfileBoundCapture,
  AccountExportProfileBoundSnapshotClient,
  AccountExportSnapshotPullService,
} from '@optimistic-tanuki/storage';
import { firstValueFrom, timeout } from 'rxjs';

export type ProjectPlanningAccountExportCapture =
  AccountExportProfileBoundCapture;

export class ProjectPlanningAccountExportSnapshotClientError extends Error {
  constructor() {
    super('PROJECT_PLANNING_SNAPSHOT_UNAVAILABLE');
  }
}

@Injectable()
export class ProjectPlanningAccountExportSnapshotClient {
  private readonly shared: AccountExportProfileBoundSnapshotClient;

  constructor(
    @Inject(ServiceTokens.PROJECT_PLANNING_SERVICE)
    private readonly projectPlanning: ClientProxy,
    pull: AccountExportSnapshotPullService
  ) {
    this.shared = new AccountExportProfileBoundSnapshotClient(pull, {
      participantId: 'project-planning',
      sources: PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES,
      errorFactory: () => new ProjectPlanningAccountExportSnapshotClientError(),
      open: (payload, timeoutMs) =>
        this.rpc(
          ProjectPlanningCommands.OPEN_ACCOUNT_EXPORT_CAPTURE,
          payload,
          timeoutMs
        ),
      read: (payload, timeoutMs) =>
        this.rpc<AccountExportSnapshotReadResult>(
          ProjectPlanningCommands.READ_ACCOUNT_EXPORT_CAPTURE,
          payload,
          timeoutMs
        ),
      release: (payload, timeoutMs) =>
        this.rpc(
          ProjectPlanningCommands.RELEASE_ACCOUNT_EXPORT_CAPTURE,
          payload,
          timeoutMs
        ),
    });
  }

  capture(
    input: AccountExportCaptureGrant,
    profile: AccountExportSnapshotDescriptor,
    renewLease: () => Promise<boolean>
  ): Promise<ProjectPlanningAccountExportCapture> {
    return this.shared.capture(input, profile, renewLease);
  }

  private async rpc<T = unknown>(
    command: string,
    payload: unknown,
    timeoutMs: number
  ): Promise<T> {
    try {
      return await firstValueFrom(
        this.projectPlanning
          .send<T>({ cmd: command }, payload)
          .pipe(timeout({ first: timeoutMs }))
      );
    } catch {
      throw new ProjectPlanningAccountExportSnapshotClientError();
    }
  }
}
