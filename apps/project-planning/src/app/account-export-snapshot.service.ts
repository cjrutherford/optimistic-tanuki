import { Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES } from '@optimistic-tanuki/constants';
import {
  AccountExportOwnerSpoolService,
  AccountExportProfileBoundSnapshotService,
  AccountExportProfileBoundSnapshotError,
} from '@optimistic-tanuki/storage';
import { ProjectPlanningAccountExportOwnerService } from './account-export-owner.service';

export { AccountExportProfileBoundSnapshotError as ProjectPlanningAccountExportSnapshotError };

@Injectable()
export class ProjectPlanningAccountExportSnapshotService extends AccountExportProfileBoundSnapshotService<string> {
  constructor(
    owner: ProjectPlanningAccountExportOwnerService,
    spool: AccountExportOwnerSpoolService,
    auth: ClientProxy
  ) {
    super(owner, spool, auth, {
      participantId: 'project-planning',
      sources: PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES,
    });
  }
}
