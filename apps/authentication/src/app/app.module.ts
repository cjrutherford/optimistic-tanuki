import {
  ActivityRetentionService,
  activityRetentionRule,
} from '@optimistic-tanuki/logger';
import type { DataSource as RetentionDataSource } from 'typeorm';
import { ActivityRetentionStatusService } from './activity-retention-status.service';
import { AccountDeletionBrowserBoundaryAdapter } from '../account-deletion/account-deletion-browser-boundary.adapter';
import { AccountDeletionRuntimeService } from '../account-deletion/account-deletion-runtime.service';
import { AccountDeletionOwnerReadbacksAdapter } from '../account-deletion/account-deletion-owner-readbacks.adapter';
import { AccountDeletionGatewayAdapter } from '../account-deletion/account-deletion-gateway.adapter';
import type { DeletionNonOrmAdapter } from '../account-deletion/account-deletion-non-orm.service';
import { AccountDeletionProviderGrantsAdapter } from '../account-deletion/account-deletion-provider-grants.adapter';
import {
  AccountDeletionNonOrmService,
  DELETION_NON_ORM_ADAPTERS,
} from '../account-deletion/account-deletion-non-orm.service';
import { AccountDeletionFinalizerService } from '../account-deletion/account-deletion-finalizer.service';
import {
  AccountDeletionRunnerService,
  DELETION_OWNER_PORTS,
} from '../account-deletion/account-deletion-runner.service';
import { AccountDeletionRpcOwnersService } from '../account-deletion/account-deletion-rpc-owners.service';
import { DirectoryOwnerHttpClient } from '../account-deletion/directory-owner-http.client';
import { AccountDeletionOwnerController } from '../account-deletion/account-deletion-owner.controller';
import { AccountDeletionOwnerService } from '../account-deletion/account-deletion-owner.service';
import { AccountDeletionController } from '../account-deletion/account-deletion.controller';
import { AccountDeletionFenceService } from '../account-deletion/account-deletion-fence.service';
import { AccountDeletionOperationEntity } from '../account-deletion/account-deletion-operation.entity';
import { AccountDeletionAuthorityService } from '../account-deletion/account-deletion-authority.service';
import { AccountDeletionWriteFenceEntity } from '@optimistic-tanuki/storage';
import { VideosAccountExportSnapshotClient } from '../account-export-jobs/videos-account-export-snapshot.client';
import { AssetsAccountExportSnapshotClient } from '../account-export-jobs/assets-account-export-snapshot.client';
import { Module } from '@nestjs/common';
import { AccountDeletionProjectPreflightService } from '../account-deletion/account-deletion-project-preflight.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  MfaService,
  PasswordPolicyService,
  TokenIssuerService,
} from '@optimistic-tanuki/auth-domain';
import { DatabaseModule } from '@optimistic-tanuki/database';
import {
  AsymmetricService,
  SaltedHashService,
} from '@optimistic-tanuki/encryption';
import { LoggerModule } from '@optimistic-tanuki/logger';
import {
  EmailModule,
  ConsoleEmailProvider,
  SmtpEmailProvider,
} from '@optimistic-tanuki/email';
import { authenticator } from 'otplib';
import { DataSource } from 'typeorm';
import loadConfig from '../config';
import { KeyDatum } from '../key-data/entities/key-datum.entity';
import { TokenEntity } from '../tokens/entities/token.entity';
import { UserEntity } from '../user/entities/user.entity';
import { OAuthProviderEntity } from '../oauth-providers/entities/oauth-provider.entity';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { OAuthService } from './oauth.service';
import { KeyService } from './key.service';
import { OAuthConfigValidator } from './oauth-config.validator';
import loadDatabase from './loadDatabase';
import { BootstrapController } from './bootstrap.controller';
import { AuthActionTokenEntity } from '../email-auth/entities/auth-action-token.entity';
import { EmailAuthService } from './email-auth.service';
import { GuardianPermissionEntity } from '../guardian-permissions/entities/guardian-permission.entity';
import { GuardianPermissionService } from '../guardian-permissions/guardian-permission.service';
import { GuardianPolicyNoticeService } from '../guardian-permissions/guardian-policy-notice.service';
import { GuardianPolicyNoticeEntity } from '../guardian-permissions/entities/guardian-policy-notice.entity';
import { ProfileOwnershipVerifier } from './profile-ownership-verifier.service';
import { AccountExportService } from './account-export.service';
import { AccountExportController } from './account-export.controller';
import { AccountExportJobService } from '../account-export-jobs/account-export-job.service';
import { AccountExportCaptureLeaseService } from '../account-export-jobs/account-export-capture-lease.service';
import { ProfileAccountExportSnapshotClient } from '../account-export-jobs/profile-account-export-snapshot.client';
import { PermissionsAccountExportSnapshotClient } from '../account-export-jobs/permissions-account-export-snapshot.client';
import { SocialAccountExportSnapshotClient } from '../account-export-jobs/social-account-export-snapshot.client';
import { ForumAccountExportSnapshotClient } from '../account-export-jobs/forum-account-export-snapshot.client';
import { ProjectPlanningAccountExportSnapshotClient } from '../account-export-jobs/project-planning-account-export-snapshot.client';
import { WorkspaceAccountExportSnapshotClient } from '../account-export-jobs/workspace-account-export-snapshot.client';
import { AppConfiguratorAccountExportSnapshotClient } from '../account-export-jobs/app-configurator-account-export-snapshot.client';
import { AccountExportArtifactService } from '../account-export-jobs/account-export-artifact.service';
import { AccountExportDownloadService } from '../account-export-jobs/account-export-download.service';
import { AccountExportArtifactRetentionService } from '../account-export-jobs/account-export-artifact-retention.service';
import {
  AccountExportArtifactBuilderService,
  AccountExportArtifactStoreService,
  EnvelopeEncryptionService,
} from '@optimistic-tanuki/storage';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ClassifiedsAccountExportSnapshotClient } from '../account-export-jobs/classifieds-account-export-snapshot.client';
import { PaymentsAccountExportSnapshotClient } from '../account-export-jobs/payments-account-export-snapshot.client';
import { DirectoryAccountExportSnapshotClient } from '../account-export-jobs/directory-account-export-snapshot.client';
import { ChatAccountExportSnapshotClient } from '../account-export-jobs/chat-account-export-snapshot.client';
import { AccountExportJobEntity } from '../account-export-jobs/entities/account-export-job.entity';
import { AccountDeletionPublicController } from '../account-deletion/account-deletion-public.controller';
import { AccountDeletionReceiptService } from '../account-deletion/account-deletion-receipt.service';
import { AuthenticationAccountExportOwnerService } from '../account-export-owner/account-export-owner.service';
import { OAuthAuthorizationCodeEntity } from '../oauth-server/entities/oauth-authorization-code.entity';
import { OAuthDeviceCodeEntity } from '../oauth-server/entities/oauth-device-code.entity';
import { OAuthRefreshTokenEntity } from '../oauth-server/entities/oauth-refresh-token.entity';
import { OAuthServerController } from '../oauth-server/oauth-server.controller';
import {
  OAUTH_SIGNING_KEY,
  OAuthServerService,
} from '../oauth-server/oauth-server.service';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import {
  AccountExportOwnerSpoolService,
  AccountExportSnapshotPullService,
} from '@optimistic-tanuki/storage';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [loadConfig],
    }),
    DatabaseModule.register({
      name: 'authentication',
      factory: loadDatabase,
    }),
    LoggerModule,
    EmailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const smtpHost = config.get<string>('SMTP_HOST');
        if (smtpHost) {
          const smtpSecure = config.get<string | boolean>('SMTP_SECURE');
          return {
            providers: [
              new SmtpEmailProvider({
                host: smtpHost,
                port: Number(config.get<string | number>('SMTP_PORT') || 465),
                secure: smtpSecure === true || smtpSecure === 'true',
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
        }
        return { providers: [new ConsoleEmailProvider()] };
      },
    }),
  ],
  controllers: [
    AppController,
    BootstrapController,
    AccountExportController,
    AccountDeletionController,
    AccountDeletionPublicController,
    AccountDeletionOwnerController,
    OAuthServerController,
  ],
  providers: [
    {
      provide: ActivityRetentionService,
      useFactory: (db: RetentionDataSource) =>
        new ActivityRetentionService('authentication', db, [
          activityRetentionRule(db.getMetadata(GuardianPolicyNoticeEntity)),
        ]),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    ActivityRetentionStatusService,
    AccountDeletionNonOrmService,
    AccountDeletionReceiptService,
    AccountDeletionRuntimeService,
    AccountDeletionFinalizerService,
    AccountDeletionRunnerService,
    DirectoryOwnerHttpClient,
    AccountDeletionRpcOwnersService,
    AccountDeletionProviderGrantsAdapter,
    AccountDeletionGatewayAdapter,
    AccountDeletionBrowserBoundaryAdapter,
    AccountDeletionOwnerReadbacksAdapter,
    {
      provide: DELETION_NON_ORM_ADAPTERS,
      useFactory: (
        provider: AccountDeletionProviderGrantsAdapter,
        gateway: AccountDeletionGatewayAdapter,
        readbacks: AccountDeletionOwnerReadbacksAdapter,
        browser: AccountDeletionBrowserBoundaryAdapter
      ) => {
        const adapters = new Map<string, DeletionNonOrmAdapter>([
          ['provider-grants', provider],
          ['search-copies', readbacks.forFamily('search-copies')],
          [
            'media-versions-and-keys',
            readbacks.forFamily('media-versions-and-keys'),
          ],
        ]);
        if (gateway.origins.length) {
          adapters.set('oauth-and-sessions', gateway);
          adapters.set('permission-caches', gateway.permissionAdapter());
          for (const family of [
            'jobs-and-spools',
            'diagnostics-and-audits',
          ] as const) {
            const sources = readbacks.forFamily(family);
            const processes = gateway.runtimeAdapter(
              family === 'diagnostics-and-audits'
            );
            adapters.set(family, {
              purge: async (subject) => {
                await sources.purge(subject);
                await processes.purge(subject);
              },
              readback: async (subject) => {
                const counts = await Promise.all([
                  sources.readback(subject),
                  processes.readback(subject),
                ]);
                if (counts.some((count) => count !== 0))
                  throw Error('DELETION_RUNTIME_UNVERIFIED');
                return 0;
              },
            });
          }
        }
        if (browser.origins.length && gateway.origins.length)
          adapters.set('browser-owned-state', browser);
        return adapters;
      },
      inject: [
        AccountDeletionProviderGrantsAdapter,
        AccountDeletionGatewayAdapter,
        AccountDeletionOwnerReadbacksAdapter,
        AccountDeletionBrowserBoundaryAdapter,
      ],
    },
    {
      provide: DELETION_OWNER_PORTS,
      useFactory: (owners: AccountDeletionRpcOwnersService) => owners.ports,
      inject: [AccountDeletionRpcOwnersService],
    },
    {
      provide: JwtService,
      useFactory: (config: ConfigService) => {
        const secret = config.get('auth.jwt_secret') || 'default_jwt_secret';
        return new JwtService({ secret });
      },
      inject: [ConfigService],
    },
    AppService,
    AccountDeletionAuthorityService,
    AccountDeletionProjectPreflightService,
    AccountDeletionOwnerService,
    AccountDeletionFenceService,
    AccountExportService,
    AccountExportOwnerSpoolService,
    {
      provide: AccountExportSnapshotPullService,
      useFactory: (spool: AccountExportOwnerSpoolService) =>
        new AccountExportSnapshotPullService(spool),
      inject: [AccountExportOwnerSpoolService],
    },
    ProfileAccountExportSnapshotClient,
    AssetsAccountExportSnapshotClient,
    VideosAccountExportSnapshotClient,
    PermissionsAccountExportSnapshotClient,
    SocialAccountExportSnapshotClient,
    ForumAccountExportSnapshotClient,
    ProjectPlanningAccountExportSnapshotClient,
    WorkspaceAccountExportSnapshotClient,
    AppConfiguratorAccountExportSnapshotClient,
    ChatAccountExportSnapshotClient,
    ClassifiedsAccountExportSnapshotClient,
    PaymentsAccountExportSnapshotClient,
    DirectoryAccountExportSnapshotClient,
    AccountExportArtifactService,
    AccountExportDownloadService,
    AccountExportArtifactRetentionService,
    AccountExportArtifactBuilderService,
    {
      provide: EnvelopeEncryptionService,
      useFactory: () => new EnvelopeEncryptionService(),
    },
    {
      provide: AccountExportArtifactStoreService,
      useFactory: (encryption: EnvelopeEncryptionService) =>
        new AccountExportArtifactStoreService(encryption, {
          root:
            process.env['ACCOUNT_EXPORT_ARTIFACT_DIR'] ||
            join(tmpdir(), 'ot-account-export-artifacts'),
        }),
      inject: [EnvelopeEncryptionService],
    },
    {
      provide: AuthenticationAccountExportOwnerService,
      useFactory: (dataSource: DataSource, auth: AppService) =>
        new AuthenticationAccountExportOwnerService(dataSource, auth),
      inject: ['AUTHENTICATION_CONNECTION', AppService],
    },
    AccountExportJobService,
    AccountExportCaptureLeaseService,
    {
      provide: ServiceTokens.VIDEOS_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.videos'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.ASSETS_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.assets'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.PROFILE_SERVICE,
      useFactory: (configService: ConfigService) => {
        const target = configService.get<{ host: string; port: number }>(
          'services.profile'
        );
        return ClientProxyFactory.create({
          transport: Transport.TCP,
          options: target,
        });
      },
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.PERMISSIONS_SERVICE,
      useFactory: (configService: ConfigService) => {
        const target = configService.get<{ host: string; port: number }>(
          'services.permissions'
        );
        return ClientProxyFactory.create({
          transport: Transport.TCP,
          options: target,
        });
      },
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.SOCIAL_SERVICE,
      useFactory: (configService: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: configService.get<{ host: string; port: number }>(
            'services.social'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.FORUM_SERVICE,
      useFactory: (configService: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: configService.get<{ host: string; port: number }>(
            'services.forum'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.PROJECT_PLANNING_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.project_planning'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.WORKSPACE_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.workspace'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.APP_CONFIGURATOR_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.app_configurator'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.CHAT_COLLECTOR_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.chat_collector'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.CLASSIFIEDS_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.classifieds'
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: ServiceTokens.PAYMENTS_SERVICE,
      useFactory: (config: ConfigService) =>
        ClientProxyFactory.create({
          transport: Transport.TCP,
          options: config.get<{ host: string; port: number }>(
            'services.payments'
          ),
        }),
      inject: [ConfigService],
    },
    OAuthService,
    OAuthConfigValidator,
    EmailAuthService,
    ProfileOwnershipVerifier,
    GuardianPermissionService,
    GuardianPolicyNoticeService,
    SaltedHashService,
    PasswordPolicyService,
    KeyService,
    AsymmetricService,
    {
      provide: 'EMAIL_PASSWORD_TOOLS',
      useFactory: (
        policy: PasswordPolicyService,
        hashing: SaltedHashService
      ) => ({
        ensurePasswordConfirmation: (password: string, confirmation: string) =>
          policy.ensurePasswordConfirmation(password, confirmation),
        createNewHash: (password: string) => hashing.createNewHash(password),
      }),
      inject: [PasswordPolicyService, SaltedHashService],
    },
    {
      provide: 'totp',
      useValue: authenticator,
    },
    {
      provide: MfaService,
      useFactory: () => new MfaService(authenticator),
    },
    {
      provide: TokenIssuerService,
      useFactory: (jwtService: JwtService, config: ConfigService) =>
        new TokenIssuerService(
          {
            sign: (payload, options) => jwtService.sign(payload, options),
          },
          config.get('auth')?.jwt_secret || 'default_jwt_secret'
        ),
      inject: [JwtService, ConfigService],
    },
    {
      provide: 'JWT_SECRET',
      useFactory: (config: ConfigService) =>
        config.get('auth')?.jwt_secret || 'default_jwt_secret',
      inject: [ConfigService],
    },
    {
      provide: getRepositoryToken(UserEntity),
      useFactory: (ds: DataSource) => ds.getRepository(UserEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(TokenEntity),
      useFactory: (ds: DataSource) => ds.getRepository(TokenEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(KeyDatum),
      useFactory: (ds: DataSource) => ds.getRepository(KeyDatum),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(AuthActionTokenEntity),
      useFactory: (ds: DataSource) => ds.getRepository(AuthActionTokenEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(GuardianPermissionEntity),
      useFactory: (ds: DataSource) =>
        ds.getRepository(GuardianPermissionEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(GuardianPolicyNoticeEntity),
      useFactory: (ds: DataSource) =>
        ds.getRepository(GuardianPolicyNoticeEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(OAuthAuthorizationCodeEntity),
      useFactory: (ds: DataSource) =>
        ds.getRepository(OAuthAuthorizationCodeEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(OAuthRefreshTokenEntity),
      useFactory: (ds: DataSource) => ds.getRepository(OAuthRefreshTokenEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(OAuthDeviceCodeEntity),
      useFactory: (ds: DataSource) => ds.getRepository(OAuthDeviceCodeEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      // Null in production when OT_OAUTH_ED25519_PRIVATE_KEY is unset: Statocyst OAuth is disabled, the rest of auth runs.
      provide: OAUTH_SIGNING_KEY,
      useFactory: () => OAuthServerService.createSigningKey(),
    },
    OAuthServerService,
    {
      provide: getRepositoryToken(OAuthProviderEntity),
      useFactory: (ds: DataSource) => ds.getRepository(OAuthProviderEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(AccountDeletionOperationEntity),
      useFactory: (ds: DataSource) =>
        ds.getRepository(AccountDeletionOperationEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(AccountDeletionWriteFenceEntity),
      useFactory: (ds: DataSource) =>
        ds.getRepository(AccountDeletionWriteFenceEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
    {
      provide: getRepositoryToken(AccountExportJobEntity),
      useFactory: (ds: DataSource) => ds.getRepository(AccountExportJobEntity),
      inject: ['AUTHENTICATION_CONNECTION'],
    },
  ],
})
export class AppModule {}
