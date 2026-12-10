import { Change } from './entities/change.entity';
import { ChangeController } from './change/change.controller';
import { ChangeService } from './change/change.service';
import { ConfigModule } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { DatabaseModule } from '@optimistic-tanuki/database';
import { LoggerModule } from '@optimistic-tanuki/logger';
import { Module } from '@nestjs/common';
import { Project } from './entities/project.entity';
import { ProjectController } from './project/project.controller';
import { ProjectJournal } from './entities/project-journal.entity';
import { ProjectJournalController } from './project-journal/project-journal.controller';
import { ProjectJournalService } from './project-journal/project-journal.service';
import { ProjectService } from './project/project.service';
import { Risk } from './entities/risk.entity';
import { RiskController } from './risk/risk.controller';
import { RiskService } from './risk/risk.service';
import { Task } from './entities/task.entity';
import { TaskController } from './task/task.controller';
import { TaskService } from './task/task.service';
import { TaskTimeEntry } from './entities/task-time-entry.entity';
import { TaskTimeEntryController } from './task-time-entry/task-time-entry.controller';
import { TaskTimeEntryService } from './task-time-entry/task-time-entry.service';
import { TaskTag } from './entities/task-tag.entity';
import { TaskTagController } from './task-tag/task-tag.controller';
import { TaskTagService } from './task-tag/task-tag.service';
import { TaskNote } from './entities/task-note.entity';
import { TaskNoteController } from './task-note/task-note.controller';
import { TaskNoteService } from './task-note/task-note.service';
import { AnalyticsController } from './analytics/analytics.controller';
import { AnalyticsService } from './analytics/analytics.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { loadConfig } from './config';
import loadDatabase from './loadDatabase';
import { AiChange } from './entities/ai-change.entity';
import { AiChangeService } from './ai-change/ai-change.service';
import { ProjectInvite } from './entities/project-invite.entity';
import { ProjectInviteController } from './project-invite/project-invite.controller';
import { ProjectInviteService } from './project-invite/project-invite.service';
import { NexusController } from './nexus/nexus.controller';
import { NexusService } from './nexus/nexus.service';
import { AiChangeExecutor } from './ai-change/ai-change.executor';
import { TaskReminder } from './entities/task-reminder.entity';
import { TaskReminderController } from './task-reminder/task-reminder.controller';
import { TaskReminderService } from './task-reminder/task-reminder.service';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import {
  AccountExportOwnerSpoolService,
  AccountExportProfileSnapshotClient,
} from '@optimistic-tanuki/storage';
import { ProjectPlanningAccountExportOwnerService } from './account-export-owner.service';
import { ProjectPlanningAccountExportSnapshotController } from './account-export-snapshot.controller';
import { ProjectPlanningAccountExportSnapshotService } from './account-export-snapshot.service';
import { ProjectPlanningAccountDeletionOwnerService } from './account-deletion-owner.service';
import { ProjectPlanningAccountDeletionOwnerController } from './account-deletion-owner.controller';
import { AccountDeletionAuthorityClient } from '@optimistic-tanuki/storage';
import {
  ACCOUNT_DELETION_SNAPSHOT_OPTIONS,
  AccountDeletionSnapshotController,
  AccountDeletionSnapshotOptions,
  localCustodyProbe,
} from '@optimistic-tanuki/storage';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [loadConfig],
    }),
    LoggerModule,
    DatabaseModule.register({
      name: 'project_planning',
      factory: loadDatabase,
    }),
  ],
  controllers: [
    ChangeController,
    ProjectController,
    ProjectJournalController,
    RiskController,
    TaskController,
    TaskTimeEntryController,
    TaskTagController,
    TaskNoteController,
    AnalyticsController,
    ProjectInviteController,
    NexusController,
    TaskReminderController,
    ProjectPlanningAccountExportSnapshotController,
    ProjectPlanningAccountDeletionOwnerController,
    AccountDeletionSnapshotController,
  ],
  providers: [
    ChangeService,
    ProjectService,
    ProjectJournalService,
    RiskService,
    TaskService,
    TaskTimeEntryService,
    TaskTagService,
    TaskNoteService,
    AnalyticsService,
    AiChangeService,
    AiChangeExecutor,
    ProjectInviteService,
    NexusService,
    TaskReminderService,
    AccountExportOwnerSpoolService,
    AccountExportProfileSnapshotClient,
    {
      provide: ACCOUNT_DELETION_SNAPSHOT_OPTIONS,
      useFactory: (
        snapshot: ProjectPlanningAccountExportSnapshotService,
        authority: AccountDeletionAuthorityClient,
        spool: AccountExportOwnerSpoolService,
        database: DataSource
      ): AccountDeletionSnapshotOptions => ({
        owner: 'project-planning',
        snapshot,
        authority,
        spool,
        database,
        custodyProbe: (nonce, mode) =>
          localCustodyProbe(
            process.env['PROJECT_PLANNING_CUSTODY_PATH'] ||
              '/var/lib/optimistic-tanuki/nexus-photos',
            nonce,
            mode
          ),
      }),
      inject: [
        ProjectPlanningAccountExportSnapshotService,
        AccountDeletionAuthorityClient,
        AccountExportOwnerSpoolService,
        'PROJECT_PLANNING_CONNECTION',
      ],
    },
    {
      provide: AccountDeletionAuthorityClient,
      useFactory: (auth: ClientProxy) =>
        new AccountDeletionAuthorityClient(auth),
      inject: [ServiceTokens.AUTHENTICATION_SERVICE],
    },
    {
      provide: ProjectPlanningAccountDeletionOwnerService,
      useFactory: (db: DataSource, authority: AccountDeletionAuthorityClient) =>
        new ProjectPlanningAccountDeletionOwnerService(db, authority),
      inject: ['PROJECT_PLANNING_CONNECTION', AccountDeletionAuthorityClient],
    },
    {
      provide: ServiceTokens.AUTHENTICATION_SERVICE,
      useFactory: () =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: {
            host: process.env.SERVICE_AUTHENTICATION_HOST || 'authentication',
            port: Number(process.env.SERVICE_AUTHENTICATION_PORT || 3001),
          },
        }),
    },
    {
      provide: ServiceTokens.PROFILE_SERVICE,
      useFactory: () =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: {
            host: process.env.SERVICE_PROFILE_HOST || 'profile',
            port: Number(process.env.SERVICE_PROFILE_PORT || 3002),
          },
        }),
    },
    {
      provide: ProjectPlanningAccountExportOwnerService,
      useFactory: (
        ds: DataSource,
        identities: AccountExportProfileSnapshotClient,
        auth: ClientProxy
      ) => new ProjectPlanningAccountExportOwnerService(ds, identities, auth),
      inject: [
        'PROJECT_PLANNING_CONNECTION',
        AccountExportProfileSnapshotClient,
        ServiceTokens.AUTHENTICATION_SERVICE,
      ],
    },
    {
      provide: ProjectPlanningAccountExportSnapshotService,
      useFactory: (
        owner: ProjectPlanningAccountExportOwnerService,
        spool: AccountExportOwnerSpoolService,
        auth: ClientProxy
      ) => new ProjectPlanningAccountExportSnapshotService(owner, spool, auth),
      inject: [
        ProjectPlanningAccountExportOwnerService,
        AccountExportOwnerSpoolService,
        ServiceTokens.AUTHENTICATION_SERVICE,
      ],
    },
    {
      provide: getRepositoryToken(Project),
      useFactory: (connection: DataSource) => connection.getRepository(Project),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ProjectJournal),
      useFactory: (connection: DataSource) =>
        connection.getRepository(ProjectJournal),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Task),
      useFactory: (connection: DataSource) => connection.getRepository(Task),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(TaskReminder),
      useFactory: (connection: DataSource) =>
        connection.getRepository(TaskReminder),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Risk),
      useFactory: (connection: DataSource) => connection.getRepository(Risk),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Change),
      useFactory: (connection: DataSource) => connection.getRepository(Change),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(TaskTimeEntry),
      useFactory: (connection: DataSource) =>
        connection.getRepository(TaskTimeEntry),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(TaskTag),
      useFactory: (connection: DataSource) => connection.getRepository(TaskTag),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(TaskNote),
      useFactory: (connection: DataSource) =>
        connection.getRepository(TaskNote),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(AiChange),
      useFactory: (connection: DataSource) =>
        connection.getRepository(AiChange),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ProjectInvite),
      useFactory: (connection: DataSource) =>
        connection.getRepository(ProjectInvite),
      inject: ['PROJECT_PLANNING_CONNECTION'],
    },
  ],
})
export class AppModule {}
