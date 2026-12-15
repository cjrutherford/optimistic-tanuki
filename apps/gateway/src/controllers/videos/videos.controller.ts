import {
  Body,
  Header,
  ForbiddenException,
  ServiceUnavailableException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  AssetCommands,
  VideoCommands,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import {
  AssetType,
  CreateChannelDto,
  UpdateChannelDto,
  CreateVideoDto,
  UpdateVideoDto,
  CreateChannelSubscriptionDto,
  RecordVideoViewDto,
  CreateProgramBlockDto,
  StartLiveSessionDto,
  StopLiveSessionDto,
  VideoProcessingStatus,
} from '@optimistic-tanuki/models';
import { firstValueFrom } from 'rxjs';
import { RequirePermissions } from '../../decorators/permissions.decorator';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { AuthGuard } from '../../auth/auth.guard';
import { Public } from '../../decorators/public.decorator';

type CreatorRequest = { user?: { profileId?: string; userId?: string } };

@Controller('videos')
export class VideosController {
  constructor(
    @Inject(ServiceTokens.VIDEOS_SERVICE)
    private readonly videosService: ClientProxy,
    @Inject(ServiceTokens.ASSETS_SERVICE) private readonly assets: ClientProxy
  ) {}

  private assertChannelOwner(
    channel: { profileId: string; userId: string },
    req: CreatorRequest
  ) {
    if (
      !req.user?.profileId ||
      !req.user.userId ||
      channel?.profileId !== req.user.profileId ||
      channel.userId !== req.user.userId
    )
      throw new NotFoundException('Channel not found');
  }

  private async assertUpload(id: string, profileId: string, type: AssetType) {
    const asset = await firstValueFrom(
      this.assets.send({ cmd: AssetCommands.RETRIEVE }, { id })
    ).catch(() => null);
    const restrictions = asset?.audienceRestrictions;
    if (
      asset?.profileId !== profileId ||
      asset.type !== type ||
      asset.originKind !== 'ordinary' ||
      asset.audienceCommunityIds?.length ||
      !Array.isArray(restrictions) ||
      restrictions.length !== 1 ||
      restrictions[0]?.type !== 'video' ||
      restrictions[0].profileId !== profileId ||
      restrictions[0].videoId ||
      restrictions[0].segmentOf
    )
      throw new NotFoundException('Upload not found');
  }

  private publicMetadata(row: Record<string, unknown>) {
    const { sourceAssetId, processingError, views, ...visible } = row;
    return visible;
  }

  // ===== Channel Endpoints =====

  @RequirePermissions('videos.channel.create')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('channels')
  async createChannel(
    @Body() createChannelDto: CreateChannelDto,
    @Req() req: CreatorRequest
  ) {
    if (
      !req.user?.profileId ||
      !req.user.userId ||
      req.user.profileId !== createChannelDto.profileId ||
      req.user.userId !== createChannelDto.userId
    ) {
      throw new ForbiddenException(
        'Channel must belong to the signed-in profile'
      );
    }
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.CREATE_CHANNEL },
        createChannelDto
      )
    );
  }

  @Public()
  @Get('channels')
  async findAllChannels() {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.FIND_ALL_CHANNELS }, {})
    );
  }

  @Public()
  @Get('channels/:slugOrId')
  async findOneChannel(@Param('slugOrId') slugOrId: string) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
  }

  @UseGuards(AuthGuard)
  @Get('channels/user/:userId')
  async findChannelsByUser(@Param('userId') userId: string) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNELS_BY_USER },
        userId
      )
    );
  }

  @RequirePermissions('videos.channel.update')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Put('channels/:id')
  async updateChannel(
    @Param('id') id: string,
    @Body() updateChannelDto: UpdateChannelDto,
    @Req() req: CreatorRequest
  ) {
    this.assertChannelOwner(
      await firstValueFrom(
        this.videosService.send({ cmd: VideoCommands.FIND_ONE_CHANNEL }, id)
      ),
      req
    );
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.UPDATE_CHANNEL },
        { id, updateChannelDto }
      )
    );
  }

  @RequirePermissions('videos.channel.delete')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Delete('channels/:id')
  async deleteChannel(@Param('id') id: string, @Req() req: CreatorRequest) {
    this.assertChannelOwner(
      await firstValueFrom(
        this.videosService.send({ cmd: VideoCommands.FIND_ONE_CHANNEL }, id)
      ),
      req
    );
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.DELETE_CHANNEL }, id)
    );
  }

  // ===== Video Endpoints =====

  @RequirePermissions('videos.video.create')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('/')
  async createVideo(
    @Body() createVideoDto: CreateVideoDto,
    @Req() req: CreatorRequest
  ) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_ONE_CHANNEL },
        createVideoDto.channelId
      )
    );
    if (
      !req.user?.profileId ||
      !req.user.userId ||
      channel?.profileId !== req.user.profileId ||
      channel.userId !== req.user.userId
    ) {
      throw new ForbiddenException(
        'Select a channel owned by the signed-in profile'
      );
    }
    await this.assertUpload(
      createVideoDto.assetId,
      channel.profileId,
      AssetType.VIDEO
    );
    if (createVideoDto.thumbnailAssetId)
      await this.assertUpload(
        createVideoDto.thumbnailAssetId,
        channel.profileId,
        AssetType.IMAGE
      );
    const created = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.CREATE_VIDEO },
        {
          title: createVideoDto.title,
          description: createVideoDto.description,
          channelId: channel.id,
          assetId: createVideoDto.assetId,
          thumbnailAssetId: createVideoDto.thumbnailAssetId,
          visibility: createVideoDto.visibility,
          processingStatus: VideoProcessingStatus.PENDING,
        }
      )
    ).catch((error) => {
      if (error?.code === 'VIDEO_SOURCE_HELD')
        throw new ForbiddenException('Source unavailable');
      throw error;
    });
    if (!created)
      throw new ServiceUnavailableException(
        'Video processing queue is full. Try again later.'
      );
    return created;
  }

  @Public()
  @Get('/')
  async findAllVideos() {
    const rows = await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.FIND_ALL_VIDEOS }, {})
    );
    return rows.map(this.publicMetadata);
  }

  @Public()
  @Get('recommended')
  async findRecommendedVideos(@Query('limit') limit?: number) {
    const rows = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_RECOMMENDED_VIDEOS },
        limit ?? {}
      )
    );
    return rows.map(this.publicMetadata);
  }

  @Public()
  @Get('trending')
  async findTrendingVideos(@Query('limit') limit?: number) {
    const rows = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_TRENDING_VIDEOS },
        limit ?? {}
      )
    );
    return rows.map(this.publicMetadata);
  }

  private processingProfile(req: CreatorRequest) {
    if (!req.user?.profileId)
      throw new ForbiddenException('Select a creator profile');
    return req.user.profileId;
  }

  @RequirePermissions('videos.video.update')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Get('processing/overview')
  async getProcessingOverview(@Req() req: CreatorRequest) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.GET_VIDEO_PROCESSING_OVERVIEW },
        { profileId: this.processingProfile(req) }
      )
    );
  }

  @RequirePermissions('videos.video.update')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('processing/retry-failed')
  async retryFailedProcessing(@Req() req: CreatorRequest) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.RETRY_FAILED_VIDEO_PROCESSING },
        { profileId: this.processingProfile(req) }
      )
    );
  }

  @RequirePermissions('videos.video.update')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post(':id/retry-processing')
  async retryProcessing(@Param('id') id: string, @Req() req: CreatorRequest) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.RETRY_VIDEO_PROCESSING },
        { id, profileId: this.processingProfile(req) }
      )
    );
  }

  @Public()
  @UseGuards(AuthGuard)
  @Header('Cache-Control', 'private, no-store')
  @Get('channel/:channelId')
  async findVideosByChannel(
    @Param('channelId') channelId: string,
    @Req() req: CreatorRequest
  ) {
    const rows = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_VIDEOS_BY_CHANNEL },
        { channelId, viewerProfileId: req.user?.profileId }
      )
    );
    return rows.map(this.publicMetadata);
  }

  // AuthGuard optionally attaches the verified viewer to this public lookup.
  @Header('Cache-Control', 'private, no-store')
  @Public()
  @UseGuards(AuthGuard)
  @Get(':id')
  async findOneVideo(
    @Req() req: { user?: { profileId?: string } },
    @Param('id') id: string
  ) {
    const video = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_ONE_VIDEO },
        { id, viewerProfileId: req.user?.profileId }
      )
    );

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    return this.publicMetadata(video);
  }

  @RequirePermissions('videos.video.update')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Put(':id')
  async updateVideo(
    @Param('id') id: string,
    @Body() updateVideoDto: UpdateVideoDto,
    @Req() req: CreatorRequest
  ) {
    const profileId = this.processingProfile(req);
    if (updateVideoDto.thumbnailAssetId)
      await this.assertUpload(
        updateVideoDto.thumbnailAssetId,
        profileId,
        AssetType.IMAGE
      );
    const video = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.UPDATE_VIDEO },
        { id, updateVideoDto, profileId }
      )
    );
    if (!video) throw new NotFoundException('Video not found');
    return this.publicMetadata(video);
  }

  @Public()
  @UseGuards(AuthGuard)
  @Post(':id/view')
  async incrementViewCount(
    @Param('id') id: string,
    @Req() req: CreatorRequest
  ) {
    await this.findOneVideo(req, id);
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.INCREMENT_VIEW_COUNT }, id)
    );
  }

  @UseGuards(AuthGuard)
  @Post(':id/like')
  async incrementLikeCount(
    @Param('id') id: string,
    @Req() req: CreatorRequest
  ) {
    await this.findOneVideo(req, id);
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.INCREMENT_LIKE_COUNT }, id)
    );
  }

  @UseGuards(AuthGuard)
  @Delete(':id/like')
  async decrementLikeCount(
    @Param('id') id: string,
    @Req() req: CreatorRequest
  ) {
    await this.findOneVideo(req, id);
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.DECREMENT_LIKE_COUNT }, id)
    );
  }

  @RequirePermissions('videos.video.delete')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Delete(':id')
  async deleteVideo(@Param('id') id: string, @Req() req: CreatorRequest) {
    const deleted = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.DELETE_VIDEO },
        { id, profileId: this.processingProfile(req) }
      )
    );
    if (deleted !== true) throw new NotFoundException('Video not found');
    return { deleted: true };
  }

  // The Videos service publishes processed assets after importing worker output.
  // HTTP callers must not be able to assert a completed job.

  // ===== Subscription Endpoints =====

  @UseGuards(AuthGuard)
  @Post('subscriptions')
  async subscribeToChannel(
    @Body() dto: CreateChannelSubscriptionDto,
    @Req() req: CreatorRequest
  ) {
    const { userId, profileId } = req.user ?? {};
    if (
      !userId ||
      !profileId ||
      dto.userId !== userId ||
      dto.profileId !== profileId
    )
      throw new ForbiddenException();
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_ONE_CHANNEL },
        dto.channelId
      )
    );
    if (!channel) throw new NotFoundException();
    if (channel.userId === userId)
      throw new ForbiddenException('Cannot subscribe to your own channel');
    return firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.SUBSCRIBE_TO_CHANNEL },
        { channelId: channel.id, userId, profileId }
      )
    );
  }

  @UseGuards(AuthGuard)
  @Delete('subscriptions/:channelId')
  async unsubscribeFromChannel(
    @Param('channelId') channelId: string,
    @Req() req: CreatorRequest
  ) {
    const { userId, profileId } = req.user ?? {};
    if (!userId || !profileId) throw new ForbiddenException();
    return firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.UNSUBSCRIBE_FROM_CHANNEL },
        { channelId, userId, profileId }
      )
    );
  }

  @UseGuards(AuthGuard)
  @Header('Cache-Control', 'private, no-store')
  @Get('subscriptions/user/:userId')
  async findUserSubscriptions(
    @Param('userId') userId: string,
    @Req() req: CreatorRequest
  ) {
    if (!req.user?.profileId || req.user.userId !== userId)
      throw new ForbiddenException();
    return firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_USER_SUBSCRIPTIONS },
        { userId, profileId: req.user.profileId }
      )
    );
  }

  @UseGuards(AuthGuard)
  @Header('Cache-Control', 'private, no-store')
  @Get('subscriptions/channel/:channelId')
  async findChannelSubscribers(
    @Param('channelId') channelId: string,
    @Req() req: CreatorRequest
  ) {
    this.assertChannelOwner(
      await firstValueFrom(
        this.videosService.send(
          { cmd: VideoCommands.FIND_ONE_CHANNEL },
          channelId
        )
      ),
      req
    );
    return firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_SUBSCRIBERS },
        channelId
      )
    );
  }

  @Public()
  @Get('channels/:slugOrId/feed')
  async getChannelFeed(@Param('slugOrId') slugOrId: string) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.GET_CHANNEL_FEED },
        channel.communityId
      )
    );
  }

  @Public()
  @Get('channels/:slugOrId/schedule')
  async getChannelSchedule(@Param('slugOrId') slugOrId: string) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.GET_CHANNEL_SCHEDULE },
        channel.communityId
      )
    );
  }

  @RequirePermissions('videos.schedule.create')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('channels/:slugOrId/schedule')
  async createProgramBlock(
    @Param('slugOrId') slugOrId: string,
    @Body() createProgramBlockDto: CreateProgramBlockDto,
    @Req() req: CreatorRequest
  ) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
    this.assertChannelOwner(channel, req);
    if (createProgramBlockDto.videoId) {
      const video = await this.findOneVideo({}, createProgramBlockDto.videoId);
      if (video.visibility !== 'public' || video.channelId !== channel.id)
        throw new NotFoundException('Video not found');
    }
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.CREATE_PROGRAM_BLOCK },
        {
          ...createProgramBlockDto,
          communityId: channel.communityId,
          channelId: channel.id,
        }
      )
    );
  }

  @RequirePermissions('videos.live.start')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('channels/:slugOrId/live/start')
  async startLiveSession(
    @Param('slugOrId') slugOrId: string,
    @Body() startLiveSessionDto: StartLiveSessionDto,
    @Req() req: CreatorRequest
  ) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
    this.assertChannelOwner(channel, req);
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.START_LIVE_SESSION },
        {
          ...startLiveSessionDto,
          communityId: channel.communityId,
          channelId: channel.id,
        }
      )
    );
  }

  @RequirePermissions('videos.live.stop')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Post('channels/:slugOrId/live/stop')
  async stopLiveSession(
    @Param('slugOrId') slugOrId: string,
    @Req() req: CreatorRequest
  ) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
    this.assertChannelOwner(channel, req);
    const payload: StopLiveSessionDto = {
      communityId: channel.communityId,
    };
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.STOP_LIVE_SESSION }, payload)
    );
  }

  // ===== Video View Endpoints =====

  @Public()
  @UseGuards(AuthGuard)
  @Post('views')
  async recordVideoView(
    @Body() recordVideoViewDto: RecordVideoViewDto,
    @Req() req: CreatorRequest
  ) {
    await this.findOneVideo(req, recordVideoViewDto.videoId);
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.RECORD_VIDEO_VIEW },
        {
          dto: {
            ...recordVideoViewDto,
            userId: req.user?.userId,
            profileId: req.user?.profileId,
          },
        }
      )
    );
  }

  @UseGuards(AuthGuard)
  @Get('views/:videoId')
  async findVideoViews(
    @Param('videoId') videoId: string,
    @Req() req: CreatorRequest
  ) {
    const video = await this.findOneVideo(req, videoId);
    this.assertChannelOwner(
      video.channel as { profileId: string; userId: string },
      req
    );
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.FIND_VIDEO_VIEWS }, videoId)
    );
  }
}
