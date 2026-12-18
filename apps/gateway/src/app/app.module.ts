import { TunerController } from '../controllers/tuner/tuner.controller';
import {
  OAuthDeletionController,
  SocketSessionDeletionController,
  PermissionCacheDeletionController,
  GatewayRuntimeDeletionController,
} from '../controllers/oauth/oauth-deletion.controller';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TcpServiceConfig, loadConfig } from '../config';
import { RoleInitService } from '@optimistic-tanuki/permission-lib';
import {
  LoginAccountBootstrapService,
  RegisterAccountBootstrapService,
} from '@optimistic-tanuki/auth-feature-account-bootstrap';

import { AssetController } from '../controllers/asset.controller';
import { GuardianAssetController } from '../controllers/social/guardian-asset.controller';
import { BugReportProxyController } from '../controllers/bug-report-proxy.controller';
import { PalettesController } from '../controllers/palettes.controller';
import { PersonalitiesController } from '../controllers/personalities.controller';
import { AuthGuard } from '../auth/auth.guard';
import { SocketSessionAuthService } from '../auth/socket-session-auth.service';
import { AuthenticationController } from '../controllers/authentication/authentication.controller';
import { AccountExportDownloadController } from '../controllers/authentication/account-export-download.controller';
import { AccountExportJobsController } from '../controllers/authentication/account-export-jobs.controller';
import { AccountDeletionHttpController } from '../controllers/authentication/account-deletion.controller';
import { JwtService } from '@nestjs/jwt';
import { LoggerModule } from '@optimistic-tanuki/logger';
import {
  EmailModule,
  ConsoleEmailProvider,
  SmtpEmailProvider,
} from '@optimistic-tanuki/email';
import { Module } from '@nestjs/common';
import { ProfileController } from '../controllers/profile/profile.controller';
import { ProjectPlanningController } from '../controllers/project-planning/project-planning.controller';
import { TaskReminderDeliveryService } from '../controllers/project-planning/task-reminder-delivery.service';
import { ProjectInviteMailer } from '../controllers/project-planning/project-invite.mailer';
import { CommunityInviteMailer } from '../controllers/social/community/community-invite.mailer';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import { SocialController } from '../controllers/social/social.controller';
import { FollowController } from '../controllers/social/follow/follow.controller';
import { ChatGateway } from './chat-gateway/chat.gateway';
import { SocialGateway } from './social-gateway/social.gateway';
import { ContactController } from '../controllers/blogging/contact.controller';
import { PostController } from '../controllers/blogging/post.controller';
import { EventController } from '../controllers/blogging/event.controller';
import { BlogController } from '../controllers/blogging/blog.controller';
import { BlogComponentController } from '../controllers/blogging/blog-component.controller';
import { PermissionsController } from '../controllers/permissions/permissions.controller';
import { PermissionsGuard } from '../guards/permissions.guard';
import {
  TenantContextGuard,
  TenantResolverService,
} from '../guards/tenant-context.guard';
import { PermissionsCacheService } from '../auth/permissions-cache.service';
import { CacheProviderFactory } from '../auth/cache/cache-provider.factory';
import { PersonaController } from '../controllers/persona/persona.controller';
import { ThrottlerModule } from '@nestjs/throttler';
import { gatewayThrottleLimits } from './throttler-config';
import { GatewayBroadThrottlerGuard } from './gateway-broad-throttler.guard';
import { IdentityThrottlerGuard } from '../controllers/learning/identity-throttler.guard';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { RequestTimeoutInterceptor } from '../interceptors/request-timeout.interceptor';
import {
  SECURITY_TELEMETRY_SERVICE,
  SecurityTelemetryController,
} from '../security/security-telemetry.controller';
import { SecurityTelemetryService } from '../security/security-telemetry.service';
import { PerformanceTelemetryController } from '../performance/performance-telemetry.controller';
import { PerformanceTelemetryService } from '../performance/performance-telemetry.service';
import { SiteAnalyticsController } from '../analytics/site-analytics.controller';
import { SiteAnalyticsService } from '../analytics/site-analytics.service';
import {
  MemorySiteAnalyticsStore,
  RedisSiteAnalyticsStore,
  SITE_ANALYTICS_STORE,
} from '../analytics/site-analytics.store';
import { StoreController } from '../controllers/store/store.controller';
import { PermissionsProxyService } from '../auth/permissions-proxy.service';
import { AppConfigController } from '../controllers/app-config/app-config.controller';
import { ForumController } from '../controllers/forum/forum.controller';
import { FinanceController } from '../controllers/finance/finance.controller';
import { PlaylistController } from '../controllers/statocyst/playlist.controller';
import { SanctuarySyncController } from '../controllers/sanctuary-sync.controller';
import { StatocystController } from '../controllers/statocyst/statocyst.controller';
import { StatocystAdminController } from '../controllers/statocyst/statocyst-admin.controller';
import { BillingController } from '../controllers/billing/billing.controller';
import { OAuthController } from '../controllers/oauth/oauth.controller';
import { OAuthServerController } from '../controllers/oauth-server/oauth-server.controller';
import {
  LocalOAuthStateStore,
  OAUTH_STATE_STORE,
  RedisOAuthStateStore,
  selectOAuthStateStore,
} from '../controllers/oauth/oauth-state.store';
import { VideosController } from '../controllers/videos/videos.controller';
import { SocialComponentController } from '../controllers/social/social-component.controller';
import { CommunityController } from '../controllers/social/community/community.controller';
import { DirectoryController } from '../controllers/directory/directory.controller';
import {
  DirectoryBusinessLinkController,
  DirectoryBusinessLinkQueueController,
} from '../controllers/directory/directory-business-link.controller';
import { DirectoryAddressReviewController } from '../controllers/directory/directory-address-review.controller';
import { DirectoryBusinessIdentityReviewController } from '../controllers/directory/directory-business-identity-review.controller';
import { DirectoryListingSuppressionController } from '../controllers/directory/directory-listing-suppression.controller';
import { DirectoryDuplicateCasesController } from '../controllers/directory/directory-duplicate-cases.controller';
import {
  DirectoryRightsCasesController,
  DirectoryWithdrawalsController,
} from '../controllers/directory/directory-rights.controller';
import { DirectoryExportsController } from '../controllers/directory/directory-exports.controller';
import { DirectoryPublicExportController } from '../controllers/directory/directory-public-export.controller';
import { DirectoryOperationsController } from '../controllers/directory/directory-operations.controller';
import { DirectoryTaxonomyController } from '../controllers/directory/directory-taxonomy.controller';
import { DirectoryAdminController } from '../controllers/directory/directory-admin.controller';
import { OwnerController } from '../controllers/owner/owner.controller';
import { OwnerAttentionService } from '../controllers/owner/owner-attention.service';
import { OwnerHealthService } from '../controllers/owner/owner-health.service';
import { DirectoryRunsController } from '../controllers/directory/directory-runs.controller';
import {
  DirectoryListingReportController,
  DirectoryListingReportReviewController,
} from '../controllers/directory/directory-listing-report.controller';
import { WellnessController } from '../controllers/wellness/wellness.controller';
import { ClassifiedsController } from '../controllers/classifieds/classifieds.controller';
import { CommunitiesController } from '../controllers/communities/communities.controller';
import { NotificationController } from '../controllers/social/notification/notification.controller';
import { GatewayNotificationRecipientService } from '../controllers/social/notification/gateway-notification-recipient.service';
import { SearchController } from '../controllers/social/search/search.controller';
import { PrivacyController } from '../controllers/social/privacy/privacy.controller';
import { ActivityController } from '../controllers/social/activity/activity.controller';
import { PresenceController } from '../controllers/social/presence/presence.controller';
import { GatewayPresenceAudienceService } from '../controllers/social/presence/gateway-presence-audience.service';
import { ProfileAnalyticsController } from '../controllers/social/profile-analytics/profile-analytics.controller';
import { PollController } from '../controllers/social/poll/poll.controller';
import { PostShareController } from '../controllers/social/post-share/post-share.controller';
import { SocialEventController } from '../controllers/social/social-event/social-event.controller';
import { ChatController } from '../controllers/chat/chat.controller';
import { PaymentsController } from '../controllers/payments/payments.controller';
import { DonationsController } from '../controllers/donations/donations.controller';
import { LeadsController } from '../controllers/leads/leads.controller';
import { HardwareController } from '../controllers/hardware/hardware.controller';
import { TrainerController } from '../controllers/trainer/trainer.controller';
import { FlowController } from '../controllers/flow/flow.controller';
import { configureCivicLocalities } from '../controllers/civic/civic-localities';
import { CivicController } from '../controllers/civic/civic.controller';
import { EditionsController } from '../controllers/civic-briefing/editions.controller';
import { CivicCommunityController } from '../controllers/civic-briefing/community.controller';
import { SourcesController } from '../controllers/civic-briefing/sources.controller';
import { CivicOperationsController } from '../controllers/civic-briefing/operations.controller';
import { SourceOpsController } from '../controllers/civic-briefing/source-ops.controller';
import { NexusController } from '../controllers/nexus/nexus.controller';
import { VaultController } from '../controllers/vault/vault.controller';
import {
  InMemoryOtpChallengeStore,
  OTP_CHALLENGE_STORE,
  OTP_SMS_DISPATCHER,
  TENANT_HEADER_FALLBACK_CONFIG,
  TimeLockedOtpService,
  TRUSTED_PROXY_CONFIG,
  TwilioOtpSmsDispatcher,
} from '@optimistic-tanuki/business-security';
import { LearningController } from '../controllers/learning/learning.controller';
import { LearningProfileResolver } from '../controllers/learning/learning-profile.resolver';
import { OfferingAuthorizationService } from '../controllers/learning/offering-authorization.service';
import {
  GATEWAY_APP_REGISTRY,
  GATEWAY_NAVIGATION_LINKS,
  RegistryController,
} from '../controllers/registry/registry.controller';
import { DEFAULT_NAVIGATION_LINKS } from '@optimistic-tanuki/app-registry-backend';
import { loadConfiguredRegistry } from '../controllers/registry/registry.config';
import {
  ComposableEntry,
  GATEWAY_SERVICE_IDS,
  filterEnabledEntries,
  loadGatewayCompositionFromFile,
  normalizeGatewayComposition,
} from '@optimistic-tanuki/constants';
import {
  createMcpToolImports,
  createGatewayServiceProviders,
} from './gateway-service-providers';
import { WorkspaceResolverService } from './workspace-context/workspace-resolver.service';
import { CommunityWorkspaceProvisioner } from './community-provisioning/community-workspace-provisioner.service';
import { WorkspaceClaimController } from '../controllers/workspace/workspace-claim.controller';
import { WorkspaceDiscoveryController } from '../controllers/workspace/workspace-discovery.controller';
import { WorkspaceContextGuard } from '../guards/workspace-context.guard';
import { VaultTenantResolver } from '../security/vault-tenant-resolver.service';
import { VaultTokenService } from '../security/vault-token.service';

const gatewayServices = GATEWAY_SERVICE_IDS;

const gatewayComposition = normalizeGatewayComposition(
  loadGatewayCompositionFromFile(process.env.GATEWAY_COMPOSITION_PATH),
  [...gatewayServices]
);

type ValueComposableEntry<T> = ComposableEntry<T> & { value: T };

const controllerEntries: Array<ValueComposableEntry<any>> =
  filterEnabledEntries(
    [
      { id: 'palettes', value: PalettesController },
      { id: 'personalities', value: PersonalitiesController },
      {
        id: 'authentication',
        requiredServices: ['authentication', 'profile'],
        value: AuthenticationController,
      },
      {
        id: 'account-export-download',
        requiredServices: ['authentication'],
        value: AccountExportDownloadController,
      },
      {
        id: 'account-export-jobs',
        requiredServices: ['authentication'],
        value: AccountExportJobsController,
      },
      {
        id: 'account-deletion',
        requiredServices: ['authentication'],
        value: AccountDeletionHttpController,
      },
      {
        id: 'profile',
        requiredServices: [
          'profile',
          'ai-orchestration',
          'authentication',
          'telos-docs-service',
          'permissions',
          'social',
        ],
        value: ProfileController,
      },
      { id: 'social', requiredServices: ['social'], value: SocialController },
      {
        id: 'directory',
        requiredServices: ['social'],
        value: DirectoryController,
      },
      {
        id: 'directory-business-link',
        requiredServices: [
          'social',
          'payments',
          'authentication',
          'permissions',
        ],
        value: DirectoryBusinessLinkController,
      },
      {
        id: 'directory-business-link-queue',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryBusinessLinkQueueController,
      },
      {
        id: 'directory-address-review',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryAddressReviewController,
      },
      {
        id: 'directory-business-identity-review',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryBusinessIdentityReviewController,
      },
      {
        id: 'directory-listing-suppression',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryListingSuppressionController,
      },
      {
        id: 'directory-duplicate-cases',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryDuplicateCasesController,
      },
      {
        id: 'directory-rights-cases',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryRightsCasesController,
      },
      {
        id: 'directory-withdrawals',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryWithdrawalsController,
      },
      {
        id: 'directory-exports',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryExportsController,
      },
      {
        id: 'directory-public-export',
        requiredServices: [],
        value: DirectoryPublicExportController,
      },
      {
        id: 'directory-operations',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryOperationsController,
      },
      {
        id: 'directory-taxonomy',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryTaxonomyController,
      },
      {
        id: 'directory-admin',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryAdminController,
      },
      {
        id: 'owner',
        requiredServices: ['authentication', 'permissions'],
        value: OwnerController,
      },
      {
        id: 'directory-runs',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryRunsController,
      },
      {
        id: 'directory-listing-report',
        requiredServices: ['social'],
        value: DirectoryListingReportController,
      },
      {
        id: 'directory-listing-report-review',
        requiredServices: ['social', 'authentication', 'permissions'],
        value: DirectoryListingReportReviewController,
      },
      {
        id: 'social-components',
        requiredServices: ['social', 'profile'],
        value: SocialComponentController,
      },
      {
        id: 'community',
        requiredServices: ['social', 'permissions', 'chat-collector'],
        value: CommunityController,
      },
      {
        id: 'chat',
        requiredServices: ['chat-collector'],
        value: ChatController,
      },
      {
        id: 'follow',
        requiredServices: ['social', 'profile'],
        value: FollowController,
      },
      {
        id: 'asset',
        // Public media authorization also resolves the asset owner, current
        // community membership, and legacy classified image references.
        requiredServices: [
          'assets',
          'authentication',
          'permissions',
          'profile',
          'social',
          'classifieds',
          'forum',
        ],
        value: AssetController,
      },
      {
        id: 'guardian-assets',
        requiredServices: ['assets', 'authentication', 'profile'],
        value: GuardianAssetController,
      },
      { id: 'bug-reports', value: BugReportProxyController },
      {
        id: 'project-planning',
        requiredServices: ['project-planning'],
        value: ProjectPlanningController,
      },
      {
        id: 'contact',
        requiredServices: ['blogging'],
        value: ContactController,
      },
      { id: 'post', requiredServices: ['blogging'], value: PostController },
      { id: 'event', requiredServices: ['blogging'], value: EventController },
      { id: 'blog', requiredServices: ['blogging'], value: BlogController },
      {
        id: 'blog-components',
        requiredServices: ['blogging'],
        value: BlogComponentController,
      },
      {
        id: 'permissions',
        requiredServices: ['permissions'],
        value: PermissionsController,
      },
      {
        id: 'persona',
        requiredServices: ['telos-docs-service'],
        value: PersonaController,
      },
      { id: 'store', requiredServices: ['store'], value: StoreController },
      {
        id: 'app-config',
        requiredServices: ['app-configurator'],
        value: AppConfigController,
      },
      { id: 'forum', requiredServices: ['forum'], value: ForumController },
      {
        id: 'oauth',
        requiredServices: ['authentication', 'profile'],
        value: OAuthController,
      },
      {
        id: 'tuner',
        requiredServices: ['authentication', 'profile', 'social'],
        value: TunerController,
      },
      {
        id: 'oauth-server',
        requiredServices: ['authentication', 'profile'],
        value: OAuthServerController,
      },
      {
        id: 'finance',
        requiredServices: ['finance'],
        value: FinanceController,
      },
      {
        id: 'statocyst',
        requiredServices: ['statocyst'],
        value: StatocystController,
      },
      {
        id: 'statocyst-playlists',
        requiredServices: ['authentication', 'statocyst'],
        value: PlaylistController,
      },
      {
        id: 'sanctuary-sync',
        requiredServices: ['authentication', 'sanctuary-sync'],
        value: SanctuarySyncController,
      },
      {
        id: 'statocyst-admin',
        requiredServices: ['statocyst'],
        value: StatocystAdminController,
      },
      {
        id: 'billing',
        requiredServices: ['billing'],
        value: BillingController,
      },
      { id: 'videos', requiredServices: ['videos'], value: VideosController },
      {
        id: 'wellness',
        requiredServices: ['wellness', 'ai-orchestration'],
        value: WellnessController,
      },
      {
        id: 'classifieds',
        requiredServices: ['classifieds', 'social'],
        value: ClassifiedsController,
      },
      {
        id: 'communities',
        requiredServices: ['social', 'permissions'],
        value: CommunitiesController,
      },
      {
        id: 'notifications',
        requiredServices: ['social'],
        value: NotificationController,
      },
      {
        id: 'search',
        requiredServices: ['social'],
        value: SearchController,
      },
      {
        id: 'privacy',
        requiredServices: ['social'],
        value: PrivacyController,
      },
      {
        id: 'activity',
        requiredServices: ['social'],
        value: ActivityController,
      },
      {
        id: 'presence',
        requiredServices: ['social'],
        value: PresenceController,
      },
      {
        id: 'profile-analytics',
        requiredServices: ['social'],
        value: ProfileAnalyticsController,
      },
      {
        id: 'poll',
        requiredServices: ['social'],
        value: PollController,
      },
      {
        id: 'post-share',
        requiredServices: ['social'],
        value: PostShareController,
      },
      {
        id: 'social-event',
        requiredServices: ['social'],
        value: SocialEventController,
      },
      {
        id: 'payments',
        requiredServices: ['payments'],
        value: PaymentsController,
      },
      {
        id: 'donations',
        requiredServices: ['payments'],
        value: DonationsController,
      },
      {
        id: 'leads',
        requiredServices: ['lead-tracker'],
        value: LeadsController,
      },
      {
        id: 'hardware',
        requiredServices: ['system-configurator-api'],
        value: HardwareController,
      },
      {
        id: 'learning',
        requiredServices: ['learning-service'],
        value: LearningController,
      },
      {
        id: 'trainer',
        requiredServices: ['store', 'lead-tracker', 'blogging'],
        value: TrainerController,
      },
      {
        id: 'flow',
        requiredServices: ['lead-tracker', 'payments'],
        value: FlowController,
      },
      {
        id: 'nexus',
        requiredServices: ['project-planning'],
        value: NexusController,
      },
      {
        id: 'civic',
        requiredServices: ['civic'],
        value: CivicController,
      },
      {
        id: 'civic-briefing',
        requiredServices: ['civic-briefing'],
        value: EditionsController,
      },
      {
        id: 'civic-briefing-sources',
        requiredServices: ['civic-briefing'],
        value: SourcesController,
      },
      {
        id: 'civic-briefing-source-ops',
        requiredServices: ['civic-briefing'],
        value: SourceOpsController,
      },
      {
        id: 'civic-community',
        requiredServices: ['civic-contributions'],
        value: CivicCommunityController,
      },
      {
        id: 'civic-community-operations',
        requiredServices: ['civic-contributions'],
        value: CivicOperationsController,
      },
      {
        id: 'vault',
        requiredServices: ['finance', 'ai-orchestration'],
        value: VaultController,
      },
      { id: 'registry', value: RegistryController },
    ] as Array<ValueComposableEntry<any>>,
    gatewayComposition
  ) as Array<ValueComposableEntry<any>>;

const realtimeProviderEntries: Array<ValueComposableEntry<any>> =
  filterEnabledEntries(
    [
      {
        id: 'chat-gateway',
        requiredServices: [
          'chat-collector',
          'ai-orchestration',
          'telos-docs-service',
          'profile',
        ],
        value: ChatGateway,
      },
      {
        id: 'social-gateway',
        requiredServices: ['social', 'profile'],
        value: SocialGateway,
      },
    ] as Array<ValueComposableEntry<any>>,
    gatewayComposition
  ) as Array<ValueComposableEntry<any>>;
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [loadConfig],
    }),
    ThrottlerModule.forRoot(gatewayThrottleLimits()),
    LoggerModule,
    EmailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const smtpHost = config.get<string>('SMTP_HOST');
        if (!smtpHost) return { providers: [new ConsoleEmailProvider()] };
        return {
          providers: [
            new SmtpEmailProvider({
              host: smtpHost,
              port: Number(config.get<string | number>('SMTP_PORT') || 465),
              secure: String(config.get('SMTP_SECURE') ?? 'true') === 'true',
              auth: {
                user: config.get<string>('SMTP_USER') || '',
                pass: config.get<string>('SMTP_PASS') || '',
              },
              defaultFrom:
                config.get<string>('SMTP_FROM') ||
                'noreply@optimistic-tanuki.dev',
            }),
          ],
        };
      },
    }),
    ...createMcpToolImports(gatewayComposition),
  ],
  controllers: [
    OAuthDeletionController,
    SocketSessionDeletionController,
    PermissionCacheDeletionController,
    GatewayRuntimeDeletionController,
    ...controllerEntries.map((entry) => entry.value),
    SecurityTelemetryController,
    PerformanceTelemetryController,
    SiteAnalyticsController,
    WorkspaceClaimController,
    WorkspaceDiscoveryController,
  ],
  providers: [
    OwnerAttentionService,
    OwnerHealthService,
    // Sends the invitation email. Here rather than in project-planning, which
    // owns the invitation and knows nothing about which application it is for.
    ProjectInviteMailer,
    TaskReminderDeliveryService,
    GatewayPresenceAudienceService,
    GatewayNotificationRecipientService,
    // Same courtesy contract for community email invitations (token-based,
    // owned by social, addressed from the gateway-held app registry).
    CommunityInviteMailer,
    WorkspaceResolverService,
    CommunityWorkspaceProvisioner,
    WorkspaceContextGuard,
    VaultTenantResolver,
    VaultTokenService,
    {
      provide: SECURITY_TELEMETRY_SERVICE,
      useFactory: () =>
        new SecurityTelemetryService({
          lokiUrl: process.env.SECURITY_LOKI_URL ?? 'http://loki:3100',
          crowdsecUrl:
            process.env.SECURITY_CROWDSEC_URL ?? 'http://crowdsec:8080',
        }),
    },
    PerformanceTelemetryService,
    SiteAnalyticsService,
    {
      // Redis keeps site-analytics counts across gateway restarts and shares
      // them between replicas; without it (local runs) counts live in memory.
      provide: SITE_ANALYTICS_STORE,
      useFactory: () => {
        const host = process.env.REDIS_HOST?.trim();
        return host
          ? RedisSiteAnalyticsStore.fromEnvironment(
              host,
              Number(process.env.REDIS_PORT || 6379),
              process.env.REDIS_PASSWORD || undefined,
              Number(process.env.REDIS_DB || 0)
            )
          : new MemorySiteAnalyticsStore();
      },
    },
    {
      provide: APP_GUARD,
      useClass: GatewayBroadThrottlerGuard,
    },
    {
      // Enforce a uniform request timeout across every gateway route so a
      // slow/hung microservice cannot hang requests indefinitely. Streaming,
      // WebSocket and LLM routes are handled via @LongRunning/@RequestTimeout.
      provide: APP_INTERCEPTOR,
      useClass: RequestTimeoutInterceptor,
    },
    {
      provide: GATEWAY_APP_REGISTRY,
      useFactory: () => loadConfiguredRegistry(process.env.APP_REGISTRY_PATH),
    },
    {
      provide: GATEWAY_NAVIGATION_LINKS,
      useFactory: () => DEFAULT_NAVIGATION_LINKS,
    },
    AuthGuard,
    SocketSessionAuthService,
    {
      provide: TenantResolverService,
      inject: [TENANT_HEADER_FALLBACK_CONFIG],
      useFactory: (options: { allowHeaderFallback: boolean }) =>
        configureCivicLocalities(
          new TenantResolverService(undefined, undefined, options),
          process.env.CIVIC_LOCALITIES
        ),
    },
    TenantContextGuard,
    {
      provide: TENANT_HEADER_FALLBACK_CONFIG,
      useValue: {
        allowHeaderFallback: process.env.TENANT_HEADER_FALLBACK === 'true',
      },
    },
    {
      provide: TRUSTED_PROXY_CONFIG,
      useValue: {
        enabled: process.env.TRUSTED_PROXY_ENABLED === 'true',
        trustedProxyAddresses: (process.env.TRUSTED_PROXY_ADDRESSES ?? '')
          .split(',')
          .map((address) => address.trim())
          .filter(Boolean),
        forwardedHostHeader:
          process.env.TRUSTED_PROXY_FORWARDED_HOST_HEADER || 'x-forwarded-host',
      },
    },
    {
      provide: OTP_CHALLENGE_STORE,
      useFactory: () => new InMemoryOtpChallengeStore(),
    },
    {
      provide: OTP_SMS_DISPATCHER,
      useFactory: (configService: ConfigService) =>
        new TwilioOtpSmsDispatcher(configService),
      inject: [ConfigService],
    },
    TimeLockedOtpService,
    PermissionsGuard,
    PermissionsProxyService,
    {
      provide: PermissionsCacheService,
      useFactory: (configService: ConfigService) => {
        const cacheProvider = CacheProviderFactory.create(configService);
        return new PermissionsCacheService(cacheProvider);
      },
      inject: [ConfigService],
    },
    {
      provide: JwtService,
      useFactory: (config: ConfigService) => {
        const secret =
          config.get<string>('auth.jwtSecret') ??
          config.get<string>('auth.jwt_secret');

        if (!secret) {
          throw new Error(
            'JWT secret is not configured; set JWT_SECRET or auth.jwtSecret'
          );
        }
        return new JwtService({ secret });
      },
      inject: [ConfigService],
    },
    {
      provide: OAUTH_STATE_STORE,
      useFactory: () => {
        if (selectOAuthStateStore() === 'local') {
          return new LocalOAuthStateStore();
        }
        const host = process.env.REDIS_HOST?.trim();
        // selectOAuthStateStore has already required this value.
        return new RedisOAuthStateStore(
          host!,
          Number(process.env.REDIS_PORT || 6379),
          process.env.REDIS_PASSWORD || undefined,
          Number(process.env.REDIS_DB || 0)
        );
      },
    },
    RoleInitService,
    LearningProfileResolver,
    OfferingAuthorizationService,
    {
      // The compliance-audit microservice is the single source of truth for the
      // chained SHA-256 audit ledger: the gateway appends vault uploads and
      // finance appends escrow wire reveals into the same per-tenant chain.
      provide: ServiceTokens.COMPLIANCE_AUDIT_SERVICE,
      useFactory: () =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: {
            host: process.env.SERVICE_COMPLIANCE_AUDIT_HOST || 'localhost',
            port: parseInt(
              process.env.SERVICE_COMPLIANCE_AUDIT_PORT || '3025',
              10
            ),
          },
        }),
    },
    {
      provide: LoginAccountBootstrapService,
      useFactory: (
        authClient: ClientProxy,
        profileClient: ClientProxy,
        permissionsClient: ClientProxy,
        roleInitService: RoleInitService
      ) =>
        new LoginAccountBootstrapService(
          authClient,
          profileClient,
          permissionsClient,
          roleInitService
        ),
      inject: [
        ServiceTokens.AUTHENTICATION_SERVICE,
        ServiceTokens.PROFILE_SERVICE,
        ServiceTokens.PERMISSIONS_SERVICE,
        RoleInitService,
      ],
    },
    {
      provide: RegisterAccountBootstrapService,
      useFactory: (
        authClient: ClientProxy,
        profileClient: ClientProxy,
        roleInitService: RoleInitService
      ) =>
        new RegisterAccountBootstrapService(
          authClient,
          profileClient,
          roleInitService
        ),
      inject: [
        ServiceTokens.AUTHENTICATION_SERVICE,
        ServiceTokens.PROFILE_SERVICE,
        RoleInitService,
      ],
    },
    ...createGatewayServiceProviders(gatewayComposition),
    ...realtimeProviderEntries.map((entry) => entry.value),
  ],
})
export class AppModule {}
