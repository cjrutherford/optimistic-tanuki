import { Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES } from '@optimistic-tanuki/constants';
import {
  AccountExportPostgresOwnerService,
  AccountExportProfileSnapshotClient,
} from '@optimistic-tanuki/storage';
import { DataSource } from 'typeorm';
import { createProjectPlanningAccountExportSources } from './account-export-sources';

@Injectable()
export class ProjectPlanningAccountExportOwnerService extends AccountExportPostgresOwnerService {
  constructor(
    dataSource: DataSource,
    identities: AccountExportProfileSnapshotClient,
    auth: ClientProxy
  ) {
    super(dataSource, identities, auth, {
      participantId: 'project-planning',
      sources: PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES,
      createSources: createProjectPlanningAccountExportSources,
    });
  }
}
