import { TunerSocialController } from './tuner-social.controller';
import {
  ActivityRetentionService,
  activityRetentionRule,
} from '@optimistic-tanuki/logger';
import type { DataSource as RetentionDataSource } from 'typeorm';
import { ActivityRetentionController } from './activity-retention.controller';
import { Activity as RetentionEntity0 } from '../entities/activity.entity';
import { ProfileView as RetentionEntity1 } from '../entities/profile-view.entity';
import { SearchHistory as RetentionEntity2 } from '../entities/search-history.entity';
import { CommunityMembershipAudit as RetentionEntity3 } from '../entities/community-membership-audit.entity';
import { ContentModerationAction as RetentionEntity4 } from '../entities/content-moderation-action.entity';
import { GuardianContentAudit as RetentionEntity5 } from '../entities/guardian-content-audit.entity';
import {
  AccountDeletionSnapshotController,
  ACCOUNT_DELETION_SNAPSHOT_OPTIONS,
} from '@optimistic-tanuki/storage';
import { SocialAccountDeletionOwnerService } from './account-deletion-owner.service';
import { SocialAccountDeletionOwnerController } from './account-deletion-owner.controller';
import { SocialAccountDeletionContentService } from './account-deletion-content.service';
import { SocialAccountDeletionStateService } from './account-deletion-state.service';
import { SocialAccountDeletionRelatedService } from './account-deletion-related.service';
import { AccountDeletionAuthorityClient } from '@optimistic-tanuki/storage';
import { Module } from '@nestjs/common';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';

import { AppController } from './app.controller';
import { ConfigModule } from '@nestjs/config';
import loadConfig, { TcpServiceConfig } from '../config';
import { DatabaseModule } from '@optimistic-tanuki/database';
import loadDatabase from './loadDatabase';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Post } from '../entities/post.entity';
import { DataSource } from 'typeorm';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import { Comment } from '../entities/comment.entity';
import { Vote } from '../entities/vote.entity';
import { Reaction } from '../entities/reaction.entity';
import { Attachment } from '../entities/attachment.entity';
import { Link } from '../entities/link.entity';
import { SocialComponent } from '../entities/social-component.entity';
import { Community } from '../entities/community.entity';
import { CommunityDirectoryChange } from '../entities/community-directory-change.entity';
import { CommunityDirectoryEpoch } from '../entities/community-directory-epoch.entity';
import { CommunityDirectoryRegister } from '../entities/community-directory-register.entity';
import { CommunityMember } from '../entities/community-member.entity';
import { CommunityMembershipAudit } from '../entities/community-membership-audit.entity';
import { CommunityInvite } from '../entities/community-invite.entity';
import { CommunityElection } from '../entities/community-election.entity';
import { ElectionCandidate } from '../entities/election-candidate.entity';
import { ElectionVote } from '../entities/election-vote.entity';
import { Notification } from '../entities/notification.entity';
import { VoteService } from './services/vote.service';
import { ReactionService } from './services/reaction.service';
import { PostService } from './services/post.service';
import { LinkService } from './services/link.service';
import { CommentService } from './services/comment.service';
import { AttachmentService } from './services/attachment.service';
import { SocialComponentService } from './services/social-component.service';
import { CommunityService } from './services/community.service';
import FollowEntity from '../entities/Follow.entity';
import FollowService from './services/follow.service';
import { NotificationService } from './services/notification.service';
import { SearchService } from './services/search.service';
import { SearchHistory } from '../entities/search-history.entity';
import { PrivacyService } from './services/privacy.service';
import { UserBlock } from '../entities/user-block.entity';
import { UserMute } from '../entities/user-mute.entity';
import { ContentReport } from '../entities/content-report.entity';
import { UserPresence } from '../entities/user-presence.entity';
import { PresenceService } from './services/presence.service';
import { Activity } from '../entities/activity.entity';
import { SavedItem } from '../entities/saved-item.entity';
import { ActivityService } from './services/activity.service';
import { ProfileView } from '../entities/profile-view.entity';
import { ProfileAnalyticsService } from './services/profile-analytics.service';
import { Poll } from '../entities/poll.entity';
import { PollService } from './services/poll.service';
import { PostShare } from '../entities/post-share.entity';
import { PostShareService } from './services/post-share.service';
import { Event } from '../entities/event.entity';
import { EventService } from './services/event.service';
import { BusinessPageContent } from '../entities/business-page-content.entity';
import { BusinessThemeContent } from '../entities/business-theme-content.entity';
import { CommunitySponsorshipContent } from '../entities/community-sponsorship-content.entity';
import { BusinessContentService } from './services/business-content.service';
import { GuardianContentAudit } from '../entities/guardian-content-audit.entity';
import { GuardianPublishedAssetGrant } from '../entities/guardian-published-asset-grant.entity';
import { ContentModerationAction } from '../entities/content-moderation-action.entity';
import { GuardianContentService } from './services/guardian-content.service';
import { SocialAccountExportService } from './account-export.service';
import { SocialAccountExportController } from './account-export.controller';
import { SocialAccountExportOwnerService } from './account-export-owner.service';
import { SocialAccountExportSnapshotController } from './account-export-snapshot.controller';
import { SocialAccountExportSnapshotService } from './account-export-snapshot.service';
import { SocialAuditErasureService } from './audit-erasure.service';
import {
  AccountExportOwnerSpoolService,
  AccountExportProfileSnapshotClient,
} from '@optimistic-tanuki/storage';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [loadConfig],
    }),
    DatabaseModule.register({
      name: 'social',
      factory: loadDatabase,
    }),
  ],
  controllers: [
    TunerSocialController,
    ActivityRetentionController,
    AccountDeletionSnapshotController,
    SocialAccountDeletionOwnerController,
    AppController,
    SocialAccountExportController,
    SocialAccountExportSnapshotController,
  ],
  providers: [
    {
      provide: ActivityRetentionService,
      useFactory: (db: RetentionDataSource) =>
        new ActivityRetentionService('social', db, [
          activityRetentionRule(db.getMetadata(RetentionEntity0), 'createdAt'),
          activityRetentionRule(db.getMetadata(RetentionEntity1), 'viewedAt'),
          activityRetentionRule(db.getMetadata(RetentionEntity2), 'createdAt'),
          activityRetentionRule(db.getMetadata(RetentionEntity3), 'createdAt'),
          activityRetentionRule(db.getMetadata(RetentionEntity4), 'createdAt'),
          activityRetentionRule(db.getMetadata(RetentionEntity5), 'createdAt'),
        ]),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: ACCOUNT_DELETION_SNAPSHOT_OPTIONS,
      useFactory: (
        snapshot: SocialAccountExportSnapshotService,
        authority: AccountDeletionAuthorityClient,
        spool: AccountExportOwnerSpoolService,
        audit: SocialAuditErasureService,
        database: { query(sql: string): Promise<unknown> }
      ) => ({ owner: 'social', snapshot, authority, spool, database, audit }),
      inject: [
        SocialAccountExportSnapshotService,
        AccountDeletionAuthorityClient,
        AccountExportOwnerSpoolService,
        SocialAuditErasureService,
        'SOCIAL_CONNECTION',
      ],
    },
    SocialAccountDeletionOwnerService,
    SocialAccountDeletionContentService,
    SocialAccountDeletionStateService,
    SocialAccountDeletionRelatedService,
    {
      provide: AccountDeletionAuthorityClient,
      useFactory: (auth: ClientProxy) =>
        new AccountDeletionAuthorityClient(auth),
      inject: [ServiceTokens.AUTHENTICATION_SERVICE],
    },
    VoteService,
    ReactionService,
    PostService,
    LinkService,
    CommentService,
    AttachmentService,
    FollowService,
    SocialComponentService,
    CommunityService,
    NotificationService,
    SearchService,
    PrivacyService,
    PresenceService,
    ActivityService,
    ProfileAnalyticsService,
    PollService,
    PostShareService,
    EventService,
    BusinessContentService,
    GuardianContentService,
    SocialAccountExportService,
    SocialAuditErasureService,
    AccountExportOwnerSpoolService,
    AccountExportProfileSnapshotClient,
    {
      provide: SocialAccountExportOwnerService,
      useFactory: (
        dataSource: DataSource,
        identities: AccountExportProfileSnapshotClient,
        authClient: ClientProxy
      ) =>
        new SocialAccountExportOwnerService(dataSource, identities, authClient),
      inject: [
        'SOCIAL_CONNECTION',
        AccountExportProfileSnapshotClient,
        ServiceTokens.AUTHENTICATION_SERVICE,
      ],
    },
    {
      provide: SocialAccountExportSnapshotService,
      useFactory: (
        owner: SocialAccountExportOwnerService,
        spool: AccountExportOwnerSpoolService,
        authClient: ClientProxy
      ) => new SocialAccountExportSnapshotService(owner, spool, authClient),
      inject: [
        SocialAccountExportOwnerService,
        AccountExportOwnerSpoolService,
        ServiceTokens.AUTHENTICATION_SERVICE,
      ],
    },
    {
      provide: ServiceTokens.AUTHENTICATION_SERVICE,
      useFactory: (configService: ConfigService) => {
        const serviceConfig = configService.get<TcpServiceConfig>(
          'services.authentication'
        );
        return ClientProxyFactory.create({
          transport: Transport.TCP,
          options: { host: serviceConfig.host, port: serviceConfig.port },
        });
      },
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.PROFILE_SERVICE,
      useFactory: (configService: ConfigService) => {
        const serviceConfig =
          configService.get<TcpServiceConfig>('services.profile');
        return ClientProxyFactory.create({
          transport: Transport.TCP,
          options: {
            host: serviceConfig.host,
            port: serviceConfig.port,
          },
        });
      },
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.ASSETS_SERVICE,
      useFactory: (configService: ConfigService) => {
        const serviceConfig =
          configService.get<TcpServiceConfig>('services.assets');
        return ClientProxyFactory.create({
          transport: Transport.TCP,
          options: {
            host: serviceConfig.host,
            port: serviceConfig.port,
          },
        });
      },
      inject: [ConfigService],
    },
    {
      provide: getRepositoryToken(Post),
      useFactory: (ds: DataSource) => ds.getRepository(Post),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Comment),
      useFactory: (ds: DataSource) => ds.getRepository(Comment),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Vote),
      useFactory: (ds: DataSource) => ds.getRepository(Vote),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Reaction),
      useFactory: (ds: DataSource) => ds.getRepository(Reaction),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Attachment),
      useFactory: (ds: DataSource) => ds.getRepository(Attachment),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Link),
      useFactory: (ds: DataSource) => ds.getRepository(Link),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(FollowEntity),
      useFactory: (ds: DataSource) => ds.getRepository(FollowEntity),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(SocialComponent),
      useFactory: (ds: DataSource) => ds.getRepository(SocialComponent),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Community),
      useFactory: (ds: DataSource) => ds.getRepository(Community),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityDirectoryRegister),
      useFactory: (ds: DataSource) =>
        ds.getRepository(CommunityDirectoryRegister),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityDirectoryEpoch),
      useFactory: (ds: DataSource) => ds.getRepository(CommunityDirectoryEpoch),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityDirectoryChange),
      useFactory: (ds: DataSource) =>
        ds.getRepository(CommunityDirectoryChange),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityMember),
      useFactory: (ds: DataSource) => ds.getRepository(CommunityMember),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityMembershipAudit),
      useFactory: (ds: DataSource) =>
        ds.getRepository(CommunityMembershipAudit),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(GuardianContentAudit),
      useFactory: (ds: DataSource) => ds.getRepository(GuardianContentAudit),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(GuardianPublishedAssetGrant),
      useFactory: (ds: DataSource) =>
        ds.getRepository(GuardianPublishedAssetGrant),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityInvite),
      useFactory: (ds: DataSource) => ds.getRepository(CommunityInvite),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunityElection),
      useFactory: (ds: DataSource) => ds.getRepository(CommunityElection),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ElectionCandidate),
      useFactory: (ds: DataSource) => ds.getRepository(ElectionCandidate),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ElectionVote),
      useFactory: (ds: DataSource) => ds.getRepository(ElectionVote),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Notification),
      useFactory: (ds: DataSource) => ds.getRepository(Notification),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(SearchHistory),
      useFactory: (ds: DataSource) => ds.getRepository(SearchHistory),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(UserBlock),
      useFactory: (ds: DataSource) => ds.getRepository(UserBlock),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(UserMute),
      useFactory: (ds: DataSource) => ds.getRepository(UserMute),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ContentReport),
      useFactory: (ds: DataSource) => ds.getRepository(ContentReport),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ContentModerationAction),
      useFactory: (ds: DataSource) => ds.getRepository(ContentModerationAction),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(UserPresence),
      useFactory: (ds: DataSource) => ds.getRepository(UserPresence),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Activity),
      useFactory: (ds: DataSource) => ds.getRepository(Activity),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(SavedItem),
      useFactory: (ds: DataSource) => ds.getRepository(SavedItem),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(ProfileView),
      useFactory: (ds: DataSource) => ds.getRepository(ProfileView),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Poll),
      useFactory: (ds: DataSource) => ds.getRepository(Poll),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(PostShare),
      useFactory: (ds: DataSource) => ds.getRepository(PostShare),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(Event),
      useFactory: (ds: DataSource) => ds.getRepository(Event),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(BusinessPageContent),
      useFactory: (ds: DataSource) => ds.getRepository(BusinessPageContent),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(BusinessThemeContent),
      useFactory: (ds: DataSource) => ds.getRepository(BusinessThemeContent),
      inject: ['SOCIAL_CONNECTION'],
    },
    {
      provide: getRepositoryToken(CommunitySponsorshipContent),
      useFactory: (ds: DataSource) =>
        ds.getRepository(CommunitySponsorshipContent),
      inject: ['SOCIAL_CONNECTION'],
    },
  ],
  exports: [SocialAuditErasureService],
})
export class AppModule {}
