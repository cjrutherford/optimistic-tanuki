import {
  Body,
  BadGatewayException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Inject,
  Headers,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import {
  AssetCommands,
  VideoCommands,
  AuthCommands,
  ClassifiedCommands,
  CommunityCommands,
  FollowCommands,
  ForumPostCommands,
  PostCommands,
  ProfileCommands,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import {
  AssetListQuery,
  AssetType,
  CreateAssetDto,
  AssetAudienceRestriction,
} from '@optimistic-tanuki/models';
import { Request, Response } from 'express';
import { firstValueFrom, timeout } from 'rxjs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { RequirePermissions } from '../decorators/permissions.decorator';
import { PermissionsGuard } from '../guards/permissions.guard';
import { AuthGuard } from '../auth/auth.guard';
import { LongRunning } from '../decorators/request-timeout.decorator';
import { Public } from '../decorators/public.decorator';
import { User, UserDetails } from '../decorators/user.decorator';
import { AppScope } from '../decorators/appscope.decorator';
import { createHmac } from 'node:crypto';
import { AppRegistry } from '@optimistic-tanuki/app-registry-backend';
import { InternalGuardianMediaAssertion } from '@optimistic-tanuki/models';
import { GuardianContentCommands } from '@optimistic-tanuki/constants';
import { GATEWAY_APP_REGISTRY } from './registry/registry.tokens';

@Controller('asset')
export class AssetController {
  constructor(
    @Inject(ServiceTokens.ASSETS_SERVICE)
    private readonly assetService: ClientProxy,
    private readonly configService: ConfigService,
    @Optional()
    @Inject(ServiceTokens.SOCIAL_SERVICE)
    private readonly socialService?: ClientProxy,
    @Optional()
    @Inject(ServiceTokens.PROFILE_SERVICE)
    private readonly profileService?: ClientProxy,
    @Optional()
    @Inject(ServiceTokens.CLASSIFIEDS_SERVICE)
    private readonly classifiedsService?: ClientProxy,
    @Optional()
    @Inject(ServiceTokens.FORUM_SERVICE)
    private readonly forumService?: ClientProxy,
    @Optional()
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly authenticationService?: ClientProxy,
    @Optional()
    @Inject(GATEWAY_APP_REGISTRY)
    private readonly appRegistry?: AppRegistry,
    @Optional()
    @Inject(ServiceTokens.VIDEOS_SERVICE)
    private readonly videos?: ClientProxy
  ) {}

  private toHttpException(
    error: unknown,
    fallbackMessage: string
  ): HttpException {
    const messageSource = error as {
      message?: string;
      error?: { message?: string; statusCode?: number; errors?: string[] };
      statusCode?: number;
      errors?: string[];
    };
    const nestedError = messageSource?.error;
    const statusCode =
      nestedError?.statusCode ?? messageSource?.statusCode ?? 500;
    const message =
      nestedError?.message ?? messageSource?.message ?? fallbackMessage;
    const errors = nestedError?.errors ?? messageSource?.errors;

    return new HttpException(
      errors ? { message, errors } : { message },
      statusCode
    );
  }

  @RequirePermissions('asset.create')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('/')
  async createAsset(
    @Body() asset: CreateAssetDto,
    @User() user: UserDetails,
    @AppScope() appScope: string | null
  ) {
    try {
      if (!user?.userId || !user.profileId || !asset.profileId) {
        throw new ForbiddenException('Authenticated asset owner is required');
      }
      // sourcePath is reserved for trusted service-to-service video imports.
      // Exposing it through this public HTTP boundary would let a caller ask
      // the assets process to read arbitrary local files and publish them.
      if (asset.sourcePath) {
        throw new HttpException(
          'sourcePath is not accepted by HTTP uploads',
          400
        );
      }
      const profile = await firstValueFrom(
        this.assetProfileRequest(asset.profileId)
      );
      if (profile?.userId !== user.userId) {
        throw new ForbiddenException(
          'Asset profile is not owned by this session'
        );
      }
      if (asset.audienceRestrictions?.length) {
        await this.assertUploadAudienceRestrictions(asset, user);
      }
      if (asset.communityId) {
        const audience = await this.assertUploadAudience(
          asset.communityId,
          appScope,
          user.userId,
          asset.profileId,
          asset.classifiedAdId
        );
        asset = {
          ...asset,
          profileId: asset.profileId,
          ...(audience.isPrivate
            ? { communityId: audience.id }
            : { communityId: undefined }),
          classifiedAdId: undefined,
        };
      }
      const videoUpload =
        ['video-client', 'video-platform'].includes(profile?.appScope ?? '') ||
        appScope === 'video-client' ||
        user.appId === 'video-platform';
      if (videoUpload) {
        if (
          asset.profileId !== user.profileId ||
          asset.audienceRestrictions?.length ||
          asset.communityId
        )
          throw new ForbiddenException(
            'Video uploads require the active creator profile'
          );
        // Public JSON must not supply a derivative binding.
        return await firstValueFrom(
          this.assetService.send(
            { cmd: AssetCommands.CREATE_VIDEO_MEDIA },
            {
              profileId: user.profileId,
              name: asset.name,
              type: asset.type,
              content: asset.content,
              fileExtension: asset.fileExtension,
            }
          )
        );
      }
      return await firstValueFrom(
        this.assetService.send({ cmd: AssetCommands.CREATE }, asset)
      );
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw this.toHttpException(error, 'Failed to create asset');
    }
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @Delete('/:id')
  @RequirePermissions('asset.delete')
  async deleteAsset(@Param('id') id: string, @User() user: UserDetails) {
    try {
      const asset = (await firstValueFrom(
        this.assetService
          .send({ cmd: AssetCommands.RETRIEVE }, { id })
          .pipe(timeout({ first: 5000 }))
      )) as { profileId?: string };
      if (!user?.userId || !asset.profileId) {
        throw new NotFoundException('Asset not found');
      }
      await this.assertProfileOwned(asset.profileId, user);
      return await firstValueFrom(
        this.assetService.send({ cmd: AssetCommands.REMOVE }, { id })
      );
    } catch (error) {
      throw this.toHttpException(error, 'Failed to delete asset');
    }
  }

  @Public()
  @UseGuards(AuthGuard)
  @Get('/:id')
  @LongRunning()
  async getAssetById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() res: Response,
    @Headers('range') range?: string,
    @User() user?: UserDetails,
    @AppScope() appScope?: string | null,
    @Req() request?: Request
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    const abortController = new AbortController();
    const configuredDeadline = Number(
      this.configService.get<string>('ASSETS_MEDIA_PROXY_DEADLINE_MS')
    );
    const deadlineMs =
      Number.isSafeInteger(configuredDeadline) && configuredDeadline > 0
        ? configuredDeadline
        : 120_000;
    let deadlineExpired = false;
    const deadline = setTimeout(() => {
      deadlineExpired = true;
      abortController.abort();
    }, deadlineMs);
    deadline.unref?.();
    const onRequestAborted = (): void => abortController.abort();
    const onResponseClosed = (): void => {
      if (!res.writableEnded) abortController.abort();
    };
    request?.once('aborted', onRequestAborted);
    res.once?.('close', onResponseClosed);
    try {
      const asset = (await firstValueFrom(
        this.assetService
          .send({ cmd: AssetCommands.RETRIEVE }, { id })
          .pipe(timeout({ first: 5000 }))
      )) as {
        profileId?: string;
        type?: AssetType;
        originKind?: 'ordinary' | 'guardian-staged';
        originProfileId?: string | null;
        originAppId?: string | null;
        audienceCommunityIds?: string[];
        audienceRestrictions?: AssetAudienceRestriction[];
      };
      const binding = asset.audienceRestrictions?.find(
        (r) => r.type === 'video'
      );
      // Pre-binding uploads must also be checked, even on anonymous requests
      // without an app header. Derive that scope from the stored profile.
      let videoMedia = !!binding;
      if (
        !videoMedia &&
        asset.originKind === 'ordinary' &&
        asset.profileId &&
        (asset.type === AssetType.VIDEO || asset.type === AssetType.IMAGE)
      ) {
        const profile = await firstValueFrom(
          this.assetProfileRequest(asset.profileId)
        );
        if (!profile) throw new NotFoundException('Asset not found');
        videoMedia = ['video-client', 'video-platform'].includes(
          profile.appScope ?? ''
        );
      }
      if (videoMedia) {
        if (
          !this.videos ||
          !asset.profileId ||
          (binding && binding.profileId !== asset.profileId)
        )
          throw new NotFoundException('Asset not found');
        const allowed = await firstValueFrom(
          this.videos
            .send(
              { cmd: VideoCommands.AUTHORIZE_MEDIA },
              {
                assetId: id,
                profileId: asset.profileId,
                viewerProfileId: user?.profileId,
                videoId: binding?.videoId,
                segmentOf: binding?.segmentOf,
              }
            )
            .pipe(timeout({ first: 5000 }))
        );
        if (allowed !== true) throw new NotFoundException('Asset not found');
      }
      const trustedAppId = this.trustedRequestAppId(request, user);
      const legacyReferences = await this.getLegacyAssetAudienceReferences(
        id,
        asset.profileId,
        trustedAppId
      );
      const legacyRestrictions = legacyReferences.restrictions.filter(
        (restriction) =>
          restriction.type === 'community'
            ? restriction.profileId === asset.profileId
            : true
      );
      if (legacyRestrictions.length) {
        await firstValueFrom(
          this.assetService
            .send(
              { cmd: AssetCommands.ADD_AUDIENCE_RESTRICTIONS },
              { id, restrictions: legacyRestrictions }
            )
            .pipe(timeout({ first: 5000 }))
        );
      }
      const storedRestrictions = Array.isArray(asset.audienceRestrictions)
        ? asset.audienceRestrictions
        : [];
      if (
        storedRestrictions.some(
          (restriction) =>
            ![
              'owner',
              'followers',
              'community',
              'guardian-staged',
              'video',
            ].includes(restriction.type) ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
              restriction.profileId
            ) ||
            (restriction.type === 'guardian-staged' &&
              (!['client-interface', 'local-hub'].includes(restriction.appId) ||
                restriction.profileId !== asset.originProfileId)) ||
            (restriction.type === 'community' &&
              (typeof restriction.communityId !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                  restriction.communityId
                )))
        )
      ) {
        throw new NotFoundException('Asset not found');
      }
      const restrictions = [
        ...new Map(
          [...storedRestrictions, ...legacyRestrictions].map((restriction) => [
            `${restriction.type}:${restriction.profileId}:${
              'communityId' in restriction ? restriction.communityId : ''
            }`,
            restriction,
          ])
        ).values(),
      ];
      const stagedRestrictions = restrictions.filter(
        (restriction) => restriction.type === 'guardian-staged'
      );
      const isStaged = asset.originKind === 'guardian-staged';
      if (
        isStaged !== (stagedRestrictions.length === 1) ||
        (isStaged &&
          (!asset.originProfileId ||
            asset.originProfileId !== asset.profileId ||
            !['client-interface', 'local-hub'].includes(
              asset.originAppId ?? ''
            ) ||
            stagedRestrictions[0].profileId !== asset.originProfileId ||
            stagedRestrictions[0].appId !== asset.originAppId ||
            trustedAppId !== asset.originAppId)) ||
        (!isStaged && (asset.originProfileId || asset.originAppId))
      )
        throw new NotFoundException('Asset not found');
      const storedAudienceCommunityIds = new Set(
        Array.isArray(asset.audienceCommunityIds)
          ? asset.audienceCommunityIds
          : []
      );
      const legacyAudiences = await this.getLegacyPrivateAudiences(
        id,
        asset.profileId
      );
      if (legacyAudiences.length) {
        await Promise.all(
          legacyAudiences.map((audience) =>
            firstValueFrom(
              this.assetService
                .send(
                  { cmd: AssetCommands.ADD_COMMUNITY_AUDIENCE },
                  { id, communityId: audience.communityId }
                )
                .pipe(timeout({ first: 5000 }))
            )
          )
        );
      }
      const restrictedCommunityIds = new Set([
        ...legacyAudiences.map((audience) => audience.communityId),
        ...legacyReferences.communityIds,
      ]);
      const newLegacyCommunityIds = [...legacyReferences.communityIds].filter(
        (communityId) => !storedAudienceCommunityIds.has(communityId)
      );
      if (newLegacyCommunityIds.length) {
        await Promise.all(
          newLegacyCommunityIds.map((communityId) =>
            firstValueFrom(
              this.assetService
                .send(
                  { cmd: AssetCommands.ADD_COMMUNITY_AUDIENCE },
                  { id, communityId }
                )
                .pipe(timeout({ first: 5000 }))
            )
          )
        );
      }
      for (const communityId of storedAudienceCommunityIds) {
        const community = await this.findCommunity(communityId);
        if (!community) throw new NotFoundException('Asset not found');
        if (community.isPrivate) restrictedCommunityIds.add(communityId);
      }
      const assetOwner =
        !!user?.userId &&
        !!user.profileId &&
        !!asset.profileId &&
        (user.profileId === asset.profileId ||
          (await this.isProfileOwnedByUser(asset.profileId, user.userId)));
      const pureLegacyGuardianLibrary =
        !isStaged &&
        restrictedCommunityIds.size === 0 &&
        restrictions.length === 1 &&
        restrictions[0].type === 'owner' &&
        restrictions[0].profileId === asset.profileId;
      const guardianRead = pureLegacyGuardianLibrary
        ? await this.assertGuardianAssetRead(asset.profileId, user)
        : undefined;
      const stagedGuardianRead = isStaged
        ? await this.assertGuardianAssetRead(asset.profileId, user)
        : undefined;
      const ordinaryRestrictions = restrictions.filter(
        (restriction) =>
          restriction.type !== 'guardian-staged' && restriction.type !== 'video'
      );
      if (restrictedCommunityIds.size > 0 || ordinaryRestrictions.length > 0) {
        if (!user?.userId || !user.profileId) {
          throw new NotFoundException('Asset not found');
        }
        for (const communityId of restrictedCommunityIds) {
          const legacyOwner = legacyAudiences.some(
            (audience) =>
              audience.communityId === communityId &&
              audience.ownerProfileId === user.profileId
          );
          if (!assetOwner && !legacyOwner) {
            const community = await this.findCommunity(communityId);
            if (!community) {
              throw new NotFoundException('Asset not found');
            }
            if (community.isPrivate) {
              const isMember = await this.isCommunityMember(
                communityId,
                user.userId
              );
              if (!isMember) {
                throw new NotFoundException('Asset not found');
              }
            }
          }
        }
        for (const restriction of ordinaryRestrictions) {
          if (restriction.type === 'owner') {
            if (
              user.profileId !== restriction.profileId &&
              !(await this.isProfileOwnedByUser(
                restriction.profileId,
                user.userId
              )) &&
              !(guardianRead && restriction.profileId === asset.profileId)
            ) {
              throw new NotFoundException('Asset not found');
            }
          } else if (restriction.type === 'community') {
            if (
              restriction.profileId !== asset.profileId ||
              !(await this.isCommunityMember(
                restriction.communityId,
                user.userId
              ))
            ) {
              throw new NotFoundException('Asset not found');
            }
          } else if (
            user.profileId !== restriction.profileId &&
            !(await this.isProfileOwnedByUser(
              restriction.profileId,
              user.userId
            )) &&
            !(await this.isProfileFollowing(
              user.profileId,
              restriction.profileId
            ))
          ) {
            throw new NotFoundException('Asset not found');
          }
        }
      }
      const mediaUrl = this.configService.get<string>(
        'ASSETS_INTERNAL_MEDIA_URL'
      );
      const mediaToken = this.configService.get<string>(
        'ASSETS_INTERNAL_MEDIA_TOKEN'
      );

      if (!mediaUrl || !mediaToken) {
        throw new HttpException(
          {
            message: 'Internal media streaming is unavailable',
            code: 'media-unconfigured',
          },
          502
        );
      }

      const headers: Record<string, string> = {
        'X-Internal-Media-Token': mediaToken,
      };
      if (
        restrictedCommunityIds.size > 0 ||
        restrictions.length > 0 ||
        storedAudienceCommunityIds.size > 0
      ) {
        const timestamp = String(Date.now());
        const viewerProfile = user?.profileId || 'public';
        headers['X-Internal-Media-Viewer'] = viewerProfile;
        headers['X-Internal-Media-Timestamp'] = timestamp;
        headers['X-Internal-Media-Signature'] = this.signViewerAssertion(
          id,
          viewerProfile,
          timestamp,
          mediaToken
        );
      }
      if (guardianRead) {
        const timestamp = String(Date.now());
        const assertion = Buffer.from(
          JSON.stringify({
            actorUserId: user!.userId,
            targetProfileId: asset.profileId,
            appId: user!.appId,
            operation: 'content.view',
          })
        ).toString('base64url');
        headers['X-Internal-Media-Guardian'] = assertion;
        headers['X-Internal-Media-Guardian-Timestamp'] = timestamp;
        headers['X-Internal-Media-Guardian-Signature'] =
          this.signGuardianAssertion(id, timestamp, assertion, mediaToken);
      }
      if (isStaged) {
        const publicPath = request?.originalUrl?.split('?', 1)[0];
        const expectedPublicPath = `/api/asset/${id}`;
        if (
          publicPath !== expectedPublicPath ||
          request?.path !== `/api/asset/${id}`
        ) {
          throw new NotFoundException('Asset not found');
        }
        let accessMode: InternalGuardianMediaAssertion['accessMode'];
        let resourceType: InternalGuardianMediaAssertion['resourceType'] = null;
        let resourceId: string | null = null;
        if (assetOwner) {
          accessMode = 'dependent-owner';
        } else if (stagedGuardianRead) {
          accessMode = 'guardian-library';
        } else {
          if (!this.socialService || !trustedAppId)
            throw new NotFoundException('Asset not found');
          const context = await firstValueFrom(
            this.socialService
              .send<{
                assetId: string;
                dependentProfileId: string;
                appId: string;
                resourceType: 'post' | 'comment';
                resourceId: string;
              } | null>(
                { cmd: GuardianContentCommands.ResolvePublishedAssetGrant },
                {
                  assetId: id,
                  appId: trustedAppId,
                  viewerProfileId: user?.profileId,
                  viewerUserId: user?.userId,
                }
              )
              .pipe(timeout({ first: 3000 }))
          );
          if (
            !context ||
            context.assetId !== id ||
            context.dependentProfileId !== asset.originProfileId ||
            context.appId !== asset.originAppId ||
            !['post', 'comment'].includes(context.resourceType) ||
            !context.resourceId
          )
            throw new NotFoundException('Asset not found');
          accessMode = 'published';
          resourceType = context.resourceType;
          resourceId = context.resourceId;
        }
        const assertion: InternalGuardianMediaAssertion = {
          version: 1,
          assetId: id,
          viewerUserId: user?.userId ?? null,
          viewerProfileId: user?.profileId ?? null,
          appId: trustedAppId!,
          dependentProfileId: asset.originProfileId!,
          resourceType,
          resourceId,
          path: publicPath,
          internalPath: `/internal/media/${id}`,
          range: range ?? null,
          accessMode,
          issuedAt: Date.now(),
        };
        const payload = Buffer.from(JSON.stringify(assertion)).toString(
          'base64url'
        );
        headers['X-Internal-Media-Authorization'] = payload;
        headers['X-Internal-Media-Authorization-Signature'] = createHmac(
          'sha256',
          mediaToken
        )
          .update(`${id}:${payload}`)
          .digest('hex');
      }
      if (range) {
        headers['Range'] = range;
      }

      const upstream = await fetch(
        `${mediaUrl.replace(/\/$/, '')}/internal/media/${encodeURIComponent(
          id
        )}`,
        { headers, signal: abortController.signal }
      );

      for (const [header, responseHeader] of [
        ['accept-ranges', 'Accept-Ranges'],
        ['content-length', 'Content-Length'],
        ['content-range', 'Content-Range'],
        ['content-type', 'Content-Type'],
      ]) {
        const value = upstream.headers.get(header);
        if (value) {
          res.setHeader(responseHeader, value);
        }
      }
      res.status(upstream.status);

      if (!upstream.body) {
        return res.end();
      }

      await pipeline(Readable.fromWeb(upstream.body as never), res);
    } catch (error) {
      if (request?.aborted || res.destroyed) {
        return;
      }
      if (deadlineExpired) {
        if (!res.headersSent) {
          res.status(504).json({ message: 'Media request timed out.' });
        } else {
          res.destroy();
        }
        return;
      }
      if (this.isMissingAssetError(error)) {
        throw new NotFoundException('Asset not found');
      }
      if (error instanceof HttpException) {
        throw error;
      }
      throw new BadGatewayException(
        `Failed to stream asset: ${this.errorMessage(error)}`
      );
    } finally {
      clearTimeout(deadline);
      request?.removeListener('aborted', onRequestAborted);
      res.removeListener?.('close', onResponseClosed);
    }
  }

  private errorMessage(error: unknown): string {
    if (typeof error === 'string') {
      return error;
    }
    if (error && typeof error === 'object' && 'message' in error) {
      return String((error as { message: unknown }).message);
    }
    return 'Unknown asset error';
  }

  private isMissingAssetError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const response = error as {
      statusCode?: unknown;
      message?: unknown;
      error?: { statusCode?: unknown; message?: unknown };
    };
    const statusCode = response.statusCode ?? response.error?.statusCode;
    const message = response.message ?? response.error?.message;
    return statusCode === 404 && message === 'Asset not found';
  }

  @RequirePermissions('asset.read')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Get('/')
  async listAssets(
    @Query('profileId') profileId: string,
    @Query('type') type: AssetType | undefined,
    @User() user: UserDetails
  ) {
    await this.assertProfileOwned(profileId, user);
    const assets = await firstValueFrom(
      this.assetService.send({ cmd: AssetCommands.LIST }, {
        profileId,
        type,
      } as AssetListQuery)
    );
    return assets.map((asset: { id: string }) => ({
      ...asset,
      url: `/api/asset/${asset.id}`,
    }));
  }

  private assetProfileRequest(profileId: string) {
    if (!this.profileService) {
      throw new BadGatewayException('Profile ownership cannot be verified');
    }
    return this.profileService
      .send<{ userId?: string; appScope?: string }>(
        { cmd: ProfileCommands.Get },
        { id: profileId }
      )
      .pipe(timeout({ first: 5000 }));
  }

  private trustedRequestAppId(
    request: Request | undefined,
    user: UserDetails | undefined
  ): string | undefined {
    const allowed = new Set(['client-interface', 'local-hub']);
    const host = request?.headers?.host;
    let hostApp: string | undefined;
    if (host && this.appRegistry) {
      try {
        const normalized = new URL(`http://${host}`).host.toLowerCase();
        const matches = this.appRegistry.apps.filter((app) =>
          [app.uiBaseUrl, app.apiBaseUrl].some((url) => {
            try {
              return new URL(url).host.toLowerCase() === normalized;
            } catch {
              return false;
            }
          })
        );
        if (matches.length === 1) hostApp = matches[0].appId;
      } catch {
        /* invalid Host fails closed below */
      }
    }
    const origin = request?.headers?.origin;
    let originApp: string | undefined;
    if (origin && this.appRegistry) {
      try {
        const normalized = new URL(origin).origin;
        const matches = this.appRegistry.apps.filter((app) => {
          try {
            return new URL(app.uiBaseUrl).origin === normalized;
          } catch {
            return false;
          }
        });
        if (matches.length === 1) originApp = matches[0].appId;
      } catch {
        return undefined;
      }
      if (!originApp || (hostApp && hostApp !== originApp)) return undefined;
    }
    const appId = user?.appId ?? hostApp ?? originApp;
    if (
      !appId ||
      !allowed.has(appId) ||
      (hostApp && hostApp !== appId) ||
      (originApp && originApp !== appId)
    )
      return undefined;
    // Anonymous media reads need a registry-bound Host. Authenticated app IDs
    // were assigned by AuthGuard from the validated application origin/host.
    if (!user?.appId && !hostApp) return undefined;
    return appId;
  }

  private async assertProfileOwned(
    profileId: string,
    user: UserDetails
  ): Promise<void> {
    if (!profileId || !user?.userId) {
      throw new ForbiddenException('Authenticated asset profile is required');
    }
    const profile = await firstValueFrom(this.assetProfileRequest(profileId));
    if (profile?.userId !== user.userId) {
      throw new NotFoundException('Assets not found');
    }
  }

  private async isProfileOwnedByUser(
    profileId: string | undefined,
    userId: string
  ): Promise<boolean> {
    if (!profileId) return false;
    const profile = await firstValueFrom(this.assetProfileRequest(profileId));
    return profile?.userId === userId;
  }

  private async assertGuardianAssetRead(
    profileId: string | undefined,
    user: UserDetails | undefined
  ): Promise<boolean> {
    if (
      !profileId ||
      !user?.userId ||
      !['client-interface', 'local-hub'].includes(user.appId ?? '')
    )
      return false;
    if (!this.authenticationService)
      throw new BadGatewayException(
        'Guardian asset authorization is unavailable'
      );
    const profile = (await firstValueFrom(
      this.assetProfileRequest(profileId)
    )) as { id?: string; userId?: string; appScope?: string };
    if (
      !profile ||
      profile.id !== profileId ||
      profile.appScope !== user.appId ||
      !profile.userId ||
      profile.userId === user.userId
    )
      return false;
    try {
      await firstValueFrom(
        this.authenticationService
          .send(
            { cmd: AuthCommands.AuthorizeGuardianContentOperation },
            {
              actorUserId: user.userId,
              dependentUserId: profile.userId,
              appId: user.appId,
              operation: 'content.view',
            }
          )
          .pipe(timeout({ first: 3000 }))
      );
      return true;
    } catch (error) {
      const nested = error as {
        statusCode?: number;
        code?: string;
        error?: { statusCode?: number; code?: string };
      };
      const detail = nested?.error ?? nested;
      if (
        detail?.statusCode === 403 &&
        detail.code === 'GUARDIAN_CONTENT_ACCESS_DENIED'
      )
        return false;
      throw new BadGatewayException(
        'Guardian asset authorization is unavailable'
      );
    }
  }

  private async assertUploadAudienceRestrictions(
    asset: CreateAssetDto,
    user: UserDetails
  ): Promise<void> {
    const restrictions = asset.audienceRestrictions ?? [];
    if (!Array.isArray(restrictions)) {
      throw new HttpException('Invalid asset audience restriction', 400);
    }
    for (const restriction of restrictions) {
      if (
        !restriction ||
        !['owner', 'followers', 'community'].includes(restriction.type) ||
        (restriction.type === 'community' &&
          restriction.profileId !== asset.profileId) ||
        (restriction.type === 'followers' &&
          (!restriction.profileId ||
            (restriction.profileId !== asset.profileId &&
              !(await this.isProfileFollowing(
                user.profileId,
                restriction.profileId
              ))))) ||
        !user?.userId ||
        !user.profileId
      ) {
        throw new ForbiddenException(
          'Asset audience must match the authenticated asset owner'
        );
      }
      if (
        restriction.type === 'community' &&
        (!restriction.communityId ||
          !(await this.isCommunityMember(restriction.communityId, user.userId)))
      ) {
        throw new ForbiddenException(
          'Asset audience requires approved community membership'
        );
      }
    }
  }

  private async getLegacyAssetAudienceReferences(
    assetId: string,
    assetProfileId: string | undefined,
    appScope?: string
  ): Promise<{
    restrictions: AssetAudienceRestriction[];
    communityIds: string[];
  }> {
    if (!this.socialService || !this.forumService) {
      throw new BadGatewayException(
        'Content audience authorization is unavailable'
      );
    }
    if (!assetProfileId) throw new NotFoundException('Asset not found');
    const [socialReferences, forumReferences] = await Promise.all([
      firstValueFrom(
        this.socialService
          .send<{
            restrictions?: AssetAudienceRestriction[];
            communityIds?: string[];
          }>(
            { cmd: PostCommands.FIND_ASSET_AUDIENCES },
            { assetId, assetProfileId }
          )
          .pipe(timeout({ first: 5000 }))
      ),
      firstValueFrom(
        this.forumService
          .send<{ restrictions?: AssetAudienceRestriction[] }>(
            { cmd: ForumPostCommands.FIND_ASSET_AUDIENCES },
            { assetId, appScope }
          )
          .pipe(timeout({ first: 5000 }))
      ),
    ]);
    return {
      restrictions: [
        ...(socialReferences?.restrictions ?? []),
        ...(forumReferences?.restrictions ?? []),
      ],
      communityIds: [...new Set(socialReferences?.communityIds ?? [])],
    };
  }

  private async isProfileFollowing(
    viewerProfileId: string,
    ownerProfileId: string
  ): Promise<boolean> {
    if (!this.socialService) {
      throw new BadGatewayException('Follower access cannot be verified');
    }
    const following = await firstValueFrom(
      this.socialService
        .send<Array<{ followeeId: string }>>(
          { cmd: FollowCommands.GET_FOLLOWING },
          { followerId: viewerProfileId }
        )
        .pipe(timeout({ first: 5000 }))
    );
    return (
      Array.isArray(following) &&
      following.some((entry) => entry.followeeId === ownerProfileId)
    );
  }

  private async assertUploadAudience(
    communityId: string,
    appScope: string | null,
    userId: string,
    profileId: string,
    classifiedId?: string
  ): Promise<{ id: string; appScope: string; isPrivate: boolean }> {
    if (!appScope || !this.socialService) {
      throw new BadGatewayException('Community audience cannot be verified');
    }
    const community = await firstValueFrom(
      this.socialService
        .send<{
          id: string;
          appScope?: string;
          isPrivate?: boolean;
        }>({ cmd: CommunityCommands.FIND }, { id: communityId })
        .pipe(timeout({ first: 5000 }))
    );
    if (
      !community ||
      community.id !== communityId ||
      community.appScope !== appScope
    ) {
      throw new NotFoundException('Community not found in this app');
    }
    if (!(await this.isCommunityMember(communityId, userId))) {
      if (
        !classifiedId ||
        !(await this.ownsClassifiedUploadContext(
          classifiedId,
          communityId,
          appScope,
          userId,
          profileId
        ))
      ) {
        throw new ForbiddenException(
          'Community membership is required for this upload'
        );
      }
    }
    return {
      id: community.id,
      appScope: community.appScope,
      isPrivate: community.isPrivate === true,
    };
  }

  private async ownsClassifiedUploadContext(
    classifiedId: string,
    communityId: string,
    appScope: string,
    userId: string,
    profileId: string
  ): Promise<boolean> {
    if (!this.classifiedsService) {
      throw new BadGatewayException('Classified ownership cannot be verified');
    }
    const classified = await firstValueFrom(
      this.classifiedsService
        .send<{
          id: string;
          communityId?: string;
          userId?: string;
          profileId?: string;
          appScope?: string;
        }>(
          { cmd: ClassifiedCommands.FIND_BY_ID },
          { id: classifiedId, appScope, requestingUserId: userId }
        )
        .pipe(timeout({ first: 5000 }))
    );
    return (
      classified?.id === classifiedId &&
      classified.communityId === communityId &&
      classified.appScope === appScope &&
      classified.userId === userId &&
      classified.profileId === profileId
    );
  }

  private async findCommunity(communityId: string): Promise<
    | {
        id: string;
        appScope?: string;
        isPrivate?: boolean;
      }
    | undefined
  > {
    if (!this.socialService) {
      throw new BadGatewayException('Community audience cannot be verified');
    }
    const community = await firstValueFrom(
      this.socialService
        .send<{ id: string; appScope?: string; isPrivate?: boolean }>(
          { cmd: CommunityCommands.FIND },
          { id: communityId }
        )
        .pipe(timeout({ first: 5000 }))
    );
    return community?.id === communityId ? community : undefined;
  }

  private async isCommunityMember(
    communityId: string,
    userId: string
  ): Promise<boolean> {
    if (!this.socialService) {
      throw new BadGatewayException('Community membership cannot be verified');
    }
    return (
      (await firstValueFrom(
        this.socialService
          .send<boolean>(
            { cmd: 'IS_COMMUNITY_MEMBER' },
            { communityId, userId }
          )
          .pipe(timeout({ first: 5000 }))
      )) === true
    );
  }

  private async getLegacyPrivateAudiences(
    assetId: string,
    assetOwnerProfileId?: string
  ): Promise<Array<{ communityId: string; ownerProfileId: string }>> {
    if (!this.classifiedsService) {
      throw new BadGatewayException(
        'Classified asset audience cannot be verified'
      );
    }
    const references = await firstValueFrom(
      this.classifiedsService
        .send<
          Array<{
            communityId: string;
            appScope: string;
            ownerProfileId: string;
          }>
        >({ cmd: ClassifiedCommands.FIND_ASSET_AUDIENCES }, { assetId })
        .pipe(timeout({ first: 5000 }))
    );
    const privateAudiences: Array<{
      communityId: string;
      ownerProfileId: string;
    }> = [];
    for (const reference of references || []) {
      // Legacy simple-array links are user-authored. Only latch a previously
      // public asset when the classified owner also owns the asset; otherwise
      // a forged/foreign URL could make someone else's public media private.
      if (
        !assetOwnerProfileId ||
        reference.ownerProfileId !== assetOwnerProfileId
      ) {
        continue;
      }
      const community = await this.findCommunity(reference.communityId);
      if (!community || community.appScope !== reference.appScope) {
        throw new BadGatewayException(
          'Classified asset audience cannot be verified'
        );
      }
      // A reference in any private community latches the asset. Public content
      // elsewhere cannot broaden a URL that has a private audience.
      if (community.isPrivate) {
        privateAudiences.push({
          communityId: reference.communityId,
          ownerProfileId: reference.ownerProfileId,
        });
      }
    }
    return privateAudiences;
  }

  private signViewerAssertion(
    assetId: string,
    profileId: string,
    timestamp: string,
    token: string
  ): string {
    return createHmac('sha256', token)
      .update(`${assetId}:${profileId}:${timestamp}`)
      .digest('hex');
  }

  private signGuardianAssertion(
    assetId: string,
    timestamp: string,
    assertion: string,
    token: string
  ): string {
    return createHmac('sha256', token)
      .update(`${assetId}:${timestamp}:${assertion}`)
      .digest('hex');
  }
}
