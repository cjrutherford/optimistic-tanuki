import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { VideoCommands } from '@optimistic-tanuki/constants';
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
  CompleteVideoProcessingDto,
  FailVideoProcessingDto,
  VideoProcessingStatus,
} from '@optimistic-tanuki/models';
import { ChannelService } from './services/channel.service';
import { VideoService } from './services/video.service';
import { SubscriptionService } from './services/subscription.service';
import { VideoViewService } from './services/video-view.service';
import { BroadcastService } from './services/broadcast.service';

@Controller()
export class AppController {
  constructor(
    private readonly channelService: ChannelService,
    private readonly videoService: VideoService,
    private readonly subscriptionService: SubscriptionService,
    private readonly videoViewService: VideoViewService,
    private readonly broadcastService: BroadcastService
  ) {}

  // Channel endpoints
  @MessagePattern({ cmd: VideoCommands.CREATE_CHANNEL })
  async createChannel(@Payload() createChannelDto: CreateChannelDto) {
    return this.channelService.create(createChannelDto);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_ALL_CHANNELS })
  async findAllChannels() {
    return this.channelService.findAll();
  }

  @MessagePattern({ cmd: VideoCommands.FIND_ONE_CHANNEL })
  async findOneChannel(@Payload() id: string) {
    return this.channelService.findOne(id);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_CHANNEL_BY_SLUG_OR_ID })
  async findChannelBySlugOrId(@Payload() slugOrId: string) {
    return this.channelService.findBySlugOrId(slugOrId);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_CHANNELS_BY_USER })
  async findChannelsByUser(@Payload() userId: string) {
    return this.channelService.findByUser(userId);
  }

  @MessagePattern({ cmd: VideoCommands.UPDATE_CHANNEL })
  async updateChannel(
    @Payload() payload: { id: string; updateChannelDto: UpdateChannelDto }
  ) {
    return this.channelService.update(payload.id, payload.updateChannelDto);
  }

  @MessagePattern({ cmd: VideoCommands.DELETE_CHANNEL })
  async deleteChannel(@Payload() id: string) {
    await this.channelService.remove(id);
    return { deleted: true };
  }

  // Video endpoints
  @MessagePattern({ cmd: VideoCommands.CREATE_VIDEO })
  async createVideo(@Payload() createVideoDto: CreateVideoDto) {
    return this.videoService.create(createVideoDto);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_ALL_VIDEOS })
  async findAllVideos() {
    return this.videoService.findAll();
  }

  @MessagePattern({ cmd: VideoCommands.AUTHORIZE_MEDIA })
  authorizeMedia(
    @Payload() input: Parameters<VideoService['authorizeMedia']>[0]
  ) {
    return this.videoService.authorizeMedia(input);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_ONE_VIDEO })
  async findOneVideo(
    @Payload() payload: string | { id: string; viewerProfileId?: string }
  ) {
    const { id, viewerProfileId } =
      typeof payload === 'string'
        ? { id: payload, viewerProfileId: undefined }
        : payload;
    return this.videoService.findOneVisible(id, viewerProfileId);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_VIDEOS_BY_CHANNEL })
  async findVideosByChannel(
    @Payload() data: string | { channelId: string; viewerProfileId?: string }
  ) {
    return typeof data === 'string'
      ? this.videoService.findByChannel(data)
      : this.videoService.findByChannel(data.channelId, data.viewerProfileId);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_RECOMMENDED_VIDEOS })
  async findRecommendedVideos(@Payload() limit?: number) {
    return this.videoService.findRecommended(
      this.normalizeOptionalLimit(limit)
    );
  }

  @MessagePattern({ cmd: VideoCommands.FIND_TRENDING_VIDEOS })
  async findTrendingVideos(@Payload() limit?: number) {
    return this.videoService.findTrending(this.normalizeOptionalLimit(limit));
  }

  @MessagePattern({ cmd: VideoCommands.UPDATE_VIDEO })
  async updateVideo(
    @Payload()
    payload: {
      id: string;
      updateVideoDto: UpdateVideoDto;
      profileId: string;
    }
  ) {
    return this.videoService.update(
      payload.id,
      payload.updateVideoDto,
      payload.profileId
    );
  }

  @MessagePattern({ cmd: VideoCommands.INCREMENT_VIEW_COUNT })
  async incrementViewCount(@Payload() id: string) {
    await this.videoService.incrementViewCount(id);
    // A void result closes the TCP observable without acknowledging the write.
    return { recorded: true };
  }

  @MessagePattern({ cmd: VideoCommands.INCREMENT_LIKE_COUNT })
  async incrementLikeCount(@Payload() id: string) {
    return this.videoService.incrementLikeCount(id);
  }

  @MessagePattern({ cmd: VideoCommands.DECREMENT_LIKE_COUNT })
  async decrementLikeCount(@Payload() id: string) {
    return this.videoService.decrementLikeCount(id);
  }

  @MessagePattern({ cmd: VideoCommands.DELETE_VIDEO })
  async deleteVideo(@Payload() data: { id: string; profileId: string }) {
    return this.videoService.remove(data.id, data.profileId);
  }

  @MessagePattern({ cmd: VideoCommands.MARK_VIDEO_PROCESSING })
  async markVideoProcessing(@Payload() id: string) {
    return this.videoService.markProcessing(id);
  }

  @MessagePattern({ cmd: VideoCommands.COMPLETE_VIDEO_PROCESSING })
  async completeVideoProcessing(
    @Payload() payload: CompleteVideoProcessingDto
  ) {
    return this.videoService.completeProcessing(payload.id, {
      ...payload.result,
      processingStatus:
        payload.result.processingStatus ?? VideoProcessingStatus.READY,
    });
  }

  @MessagePattern({ cmd: VideoCommands.FAIL_VIDEO_PROCESSING })
  async failVideoProcessing(@Payload() payload: FailVideoProcessingDto) {
    return this.videoService.failProcessing(payload.id, payload.error);
  }

  @MessagePattern({ cmd: VideoCommands.GET_VIDEO_PROCESSING_OVERVIEW })
  async getVideoProcessingOverview(@Payload() data: { profileId: string }) {
    return this.videoService.getProcessingOverview(data.profileId);
  }

  @MessagePattern({ cmd: VideoCommands.RETRY_VIDEO_PROCESSING })
  async retryVideoProcessing(
    @Payload() data: { id: string; profileId: string }
  ) {
    return this.videoService.retryProcessing(data.id, data.profileId);
  }

  @MessagePattern({ cmd: VideoCommands.RETRY_FAILED_VIDEO_PROCESSING })
  async retryFailedVideoProcessing(@Payload() data: { profileId: string }) {
    return this.videoService.retryFailedProcessing(data.profileId);
  }

  // Subscription endpoints
  @MessagePattern({ cmd: VideoCommands.SUBSCRIBE_TO_CHANNEL })
  async subscribeToChannel(
    @Payload() createSubscriptionDto: CreateChannelSubscriptionDto
  ) {
    return this.subscriptionService.subscribe(createSubscriptionDto);
  }

  @MessagePattern({ cmd: VideoCommands.UNSUBSCRIBE_FROM_CHANNEL })
  async unsubscribeFromChannel(
    @Payload() payload: { channelId: string; userId: string; profileId: string }
  ) {
    await this.subscriptionService.unsubscribe(
      payload.channelId,
      payload.userId,
      payload.profileId
    );
    return { subscribed: false };
  }

  @MessagePattern({ cmd: VideoCommands.FIND_USER_SUBSCRIPTIONS })
  async findUserSubscriptions(
    @Payload() data: { userId: string; profileId: string }
  ) {
    return this.subscriptionService.findUserSubscriptions(
      data.userId,
      data.profileId
    );
  }

  @MessagePattern({ cmd: VideoCommands.FIND_CHANNEL_SUBSCRIBERS })
  async findChannelSubscribers(@Payload() channelId: string) {
    return this.subscriptionService.findChannelSubscribers(channelId);
  }

  // Feed and scheduling endpoints
  @MessagePattern({ cmd: VideoCommands.GET_CHANNEL_FEED })
  async getChannelFeed(@Payload() communityId: string) {
    return this.broadcastService.getFeedByCommunityId(communityId);
  }

  @MessagePattern({ cmd: VideoCommands.GET_CHANNEL_SCHEDULE })
  async getChannelSchedule(@Payload() communityId: string) {
    return this.broadcastService.getScheduleByCommunityId(communityId);
  }

  @MessagePattern({ cmd: VideoCommands.CREATE_PROGRAM_BLOCK })
  async createProgramBlock(@Payload() dto: CreateProgramBlockDto) {
    return this.broadcastService.createProgramBlock(dto);
  }

  @MessagePattern({ cmd: VideoCommands.START_LIVE_SESSION })
  async startLiveSession(@Payload() dto: StartLiveSessionDto) {
    return this.broadcastService.startLiveSession(dto);
  }

  @MessagePattern({ cmd: VideoCommands.STOP_LIVE_SESSION })
  async stopLiveSession(@Payload() dto: StopLiveSessionDto) {
    return this.broadcastService.stopLiveSession(dto.communityId);
  }

  // Video view endpoints
  @MessagePattern({ cmd: VideoCommands.RECORD_VIDEO_VIEW })
  async recordVideoView(
    @Payload() payload: { dto: RecordVideoViewDto; ipAddress?: string }
  ) {
    return this.videoViewService.recordView(payload.dto, payload.ipAddress);
  }

  @MessagePattern({ cmd: VideoCommands.FIND_VIDEO_VIEWS })
  async findVideoViews(@Payload() videoId: string) {
    return this.videoViewService.findVideoViews(videoId);
  }

  private normalizeOptionalLimit(limit?: number): number | undefined {
    if (typeof limit === 'number' && Number.isFinite(limit)) {
      return limit;
    }

    if (typeof limit === 'string') {
      const parsedLimit = Number.parseInt(limit, 10);
      return Number.isNaN(parsedLimit) ? undefined : parsedLimit;
    }

    return undefined;
  }
}
