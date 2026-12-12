import {
  Body,
  ForbiddenException,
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
import { VideoCommands, ServiceTokens } from '@optimistic-tanuki/constants';
import {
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
    private readonly videosService: ClientProxy
  ) {}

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
    @Body() updateChannelDto: UpdateChannelDto
  ) {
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
  async deleteChannel(@Param('id') id: string) {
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
    return await firstValueFrom(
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
    );
  }

  @Public()
  @Get('/')
  async findAllVideos() {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.FIND_ALL_VIDEOS }, {})
    );
  }

  @Public()
  @Get('recommended')
  async findRecommendedVideos(@Query('limit') limit?: number) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_RECOMMENDED_VIDEOS },
        limit ?? {}
      )
    );
  }

  @Public()
  @Get('trending')
  async findTrendingVideos(@Query('limit') limit?: number) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_TRENDING_VIDEOS },
        limit ?? {}
      )
    );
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
  @Get('channel/:channelId')
  async findVideosByChannel(@Param('channelId') channelId: string) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_VIDEOS_BY_CHANNEL },
        channelId
      )
    );
  }

  // Public so anonymous viewers and unlisted-by-link work, but AuthGuard still
  // runs to OPTIONALLY attach a signature-verified `request.user` when a valid
  // token is present. We read the viewer id from that guard-verified context —
  // never from the `@User()` decorator, which decodes the token WITHOUT
  // verifying its signature and would let a forged `profileId` unlock another
  // owner's private video. Private videos are filtered server-side by owner.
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

    return video;
  }

  @RequirePermissions('videos.video.update')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Put(':id')
  async updateVideo(
    @Param('id') id: string,
    @Body() updateVideoDto: UpdateVideoDto
  ) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.UPDATE_VIDEO },
        { id, updateVideoDto }
      )
    );
  }

  @Public()
  @Post(':id/view')
  async incrementViewCount(@Param('id') id: string) {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.INCREMENT_VIEW_COUNT }, id)
    );
  }

  @UseGuards(AuthGuard)
  @Post(':id/like')
  async incrementLikeCount(@Param('id') id: string) {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.INCREMENT_LIKE_COUNT }, id)
    );
  }

  @UseGuards(AuthGuard)
  @Delete(':id/like')
  async decrementLikeCount(@Param('id') id: string) {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.DECREMENT_LIKE_COUNT }, id)
    );
  }

  @RequirePermissions('videos.video.delete')
  @UseGuards(AuthGuard, PermissionsGuard)
  @Delete(':id')
  async deleteVideo(@Param('id') id: string) {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.DELETE_VIDEO }, id)
    );
  }

  // The Videos service publishes processed assets after importing worker output.
  // HTTP callers must not be able to assert a completed job.

  // ===== Subscription Endpoints =====

  @UseGuards(AuthGuard)
  @Post('subscriptions')
  async subscribeToChannel(
    @Body() createSubscriptionDto: CreateChannelSubscriptionDto
  ) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.SUBSCRIBE_TO_CHANNEL },
        createSubscriptionDto
      )
    );
  }

  @UseGuards(AuthGuard)
  @Delete('subscriptions/:channelId')
  async unsubscribeFromChannel(
    @Param('channelId') channelId: string,
    @Body() body: { userId: string }
  ) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.UNSUBSCRIBE_FROM_CHANNEL },
        { channelId, userId: body.userId }
      )
    );
  }

  @UseGuards(AuthGuard)
  @Get('subscriptions/user/:userId')
  async findUserSubscriptions(@Param('userId') userId: string) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_USER_SUBSCRIPTIONS },
        userId
      )
    );
  }

  @Public()
  @Get('subscriptions/channel/:channelId')
  async findChannelSubscribers(@Param('channelId') channelId: string) {
    return await firstValueFrom(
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
    @Body() createProgramBlockDto: CreateProgramBlockDto
  ) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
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
    @Body() startLiveSessionDto: StartLiveSessionDto
  ) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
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
  async stopLiveSession(@Param('slugOrId') slugOrId: string) {
    const channel = await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID },
        slugOrId
      )
    );
    const payload: StopLiveSessionDto = {
      communityId: channel.communityId,
    };
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.STOP_LIVE_SESSION }, payload)
    );
  }

  // ===== Video View Endpoints =====

  @Public()
  @Post('views')
  async recordVideoView(@Body() recordVideoViewDto: RecordVideoViewDto) {
    return await firstValueFrom(
      this.videosService.send(
        { cmd: VideoCommands.RECORD_VIDEO_VIEW },
        { dto: recordVideoViewDto }
      )
    );
  }

  @Public()
  @Get('views/:videoId')
  async findVideoViews(@Param('videoId') videoId: string) {
    return await firstValueFrom(
      this.videosService.send({ cmd: VideoCommands.FIND_VIDEO_VIEWS }, videoId)
    );
  }
}
