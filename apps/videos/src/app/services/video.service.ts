import { RpcException } from '@nestjs/microservices';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, MoreThan, And, IsNull, Not } from 'typeorm';
import {
  CreateVideoDto,
  UpdateVideoDto,
  VideoProcessingStatus,
  CompleteVideoProcessingResultDto,
} from '@optimistic-tanuki/models';
import { VideoView } from '../../entities/video-view.entity';
import { Video } from '../../entities/video.entity';
import { Channel } from '../../entities/channel.entity';
import {
  VideoProcessingService,
  processingCapacity,
} from './video-processing.service';

@Injectable()
export class VideoService {
  constructor(
    @InjectRepository(Video)
    private readonly videoRepository: Repository<Video>,
    @InjectRepository(Channel)
    private readonly channelRepository: Repository<Channel>,
    private readonly videoProcessingService?: VideoProcessingService
  ) {}

  // Serialize the capacity check and pending write across all Videos processes.
  // Release this short lock before starting the much longer per-video lease.
  private async admit<T>(
    write: (repo: Repository<Video>) => Promise<T>
  ): Promise<T | null> {
    return this.videoRepository.manager.transaction(async (manager) => {
      await manager.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('ot-video-capacity-v1',0))"
      );
      const repo = manager.getRepository(Video);
      const count = await repo.count({
        where: [
          { processingStatus: VideoProcessingStatus.PENDING },
          { processingStatus: VideoProcessingStatus.PROCESSING },
        ],
      });
      return count >= processingCapacity() ? null : write(repo);
    });
  }

  async create(createVideoDto: CreateVideoDto): Promise<Video | null> {
    const channel = await this.channelRepository.findOne({
      where: { id: createVideoDto.channelId },
    });
    const video = this.videoRepository.create({
      ...createVideoDto,
      sourceAssetId: createVideoDto.sourceAssetId ?? createVideoDto.assetId,
      processingStatus:
        createVideoDto.processingStatus ?? VideoProcessingStatus.PENDING,
      communityId: createVideoDto.communityId ?? channel?.communityId,
    });
    const savedVideo = await this.admit(async (repo) => {
      if (
        await repo.exists({
          where: {
            visibility: 'held',
            sourceAssetId: video.sourceAssetId ?? createVideoDto.assetId,
          },
        })
      ) {
        throw new RpcException({
          code: 'VIDEO_SOURCE_HELD',
          message: 'Source unavailable',
        });
      }
      return repo.save(video);
    });
    if (!savedVideo) return null;
    this.videoProcessingService?.enqueue(savedVideo.id);
    return savedVideo;
  }

  async findAll(): Promise<Video[]> {
    return this.videoRepository.find({
      where: this.publicReadyVideoWhere(),
      relations: ['channel'],
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Video> {
    return this.videoRepository.findOne({
      where: { id },
      relations: ['channel'],
    });
  }

  async authorizeMedia(input: {
    assetId: string;
    profileId: string;
    viewerProfileId?: string;
    videoId?: string;
    segmentOf?: string;
  }): Promise<boolean> {
    const { assetId, profileId, viewerProfileId, videoId, segmentOf } = input;
    if (!assetId || !profileId || (segmentOf && !videoId)) return false;
    const matches = await this.videoRepository.find({
      where: videoId
        ? { id: videoId }
        : [
            { sourceAssetId: assetId },
            { assetId },
            { playbackAssetId: assetId },
            { thumbnailAssetId: assetId },
            { hlsManifestAssetId: assetId },
          ],
      relations: ['channel'],
    });
    // If an upload was reused, the most restrictive reference wins.
    return (
      matches.length > 0 &&
      matches.every((video) => {
        if (
          video.visibility === 'held' ||
          video.channel?.profileId !== profileId
        )
          return false;
        const owner = profileId === viewerProfileId;
        if (
          video.sourceAssetId === assetId ||
          (!video.sourceAssetId &&
            video.assetId === assetId &&
            !video.playbackAssetId)
        )
          return owner;
        if (
          video.processingStatus !== 'ready' ||
          !video.playbackAssetId ||
          (!owner && !['public', 'unlisted'].includes(video.visibility))
        )
          return false;
        if (segmentOf)
          return (
            !!video.hlsManifestAssetId && segmentOf === video.playbackAssetId
          );
        return [
          video.playbackAssetId,
          video.hlsManifestAssetId,
          video.thumbnailAssetId,
        ].includes(assetId);
      })
    );
  }

  /**
   * Viewer-scoped single-video lookup for the public `GET videos/:id` route.
   *
   * `public` and `unlisted` videos are fetchable by anyone who has the id
   * (unlisted-by-direct-link is intentional). `private` videos are only
   * returned to their owner — the profile that owns the video's channel.
   * A private video requested by anyone else resolves to `null`, which the
   * gateway surfaces as a 404 so a private id is indistinguishable from a
   * non-existent one (no existence oracle).
   *
   * `viewerProfileId` MUST come from the gateway's signature-verified auth
   * context, never from an unverified token claim.
   */
  async findOneVisible(
    id: string,
    viewerProfileId?: string
  ): Promise<Video | null> {
    const video = await this.videoRepository.findOne({
      where: { id },
      relations: ['channel'],
    });

    if (!video) {
      return null;
    }

    if (
      video.processingStatus !== VideoProcessingStatus.READY ||
      !video.playbackAssetId
    ) {
      return null;
    }

    if (
      video.visibility === 'held' ||
      (!['public', 'unlisted'].includes(video.visibility) &&
        (!viewerProfileId || video.channel?.profileId !== viewerProfileId))
    ) {
      return null;
    }

    return video;
  }

  async findByChannel(
    channelId: string,
    viewerProfileId?: string
  ): Promise<Video[]> {
    const listed = { ...this.publicReadyVideoWhere(), channelId };
    return this.videoRepository.find({
      where: viewerProfileId
        ? [
            listed,
            {
              channelId,
              channel: { profileId: viewerProfileId },
              visibility: In(['private', 'unlisted']),
              processingStatus: VideoProcessingStatus.READY,
              playbackAssetId: listed.playbackAssetId,
            },
          ]
        : listed,
      relations: ['channel'],
      order: { createdAt: 'DESC' },
    });
  }

  async findRecommended(limit = 20): Promise<Video[]> {
    // Basic recommendation: most viewed videos from the last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    return this.videoRepository.find({
      where: {
        ...this.publicReadyVideoWhere(),
        createdAt: MoreThan(thirtyDaysAgo),
      },
      relations: ['channel'],
      order: { viewCount: 'DESC', likeCount: 'DESC' },
      take: limit,
    });
  }

  async findTrending(limit = 20): Promise<Video[]> {
    // Trending: videos with high view count in the last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    return this.videoRepository.find({
      where: {
        ...this.publicReadyVideoWhere(),
        createdAt: MoreThan(sevenDaysAgo),
      },
      relations: ['channel'],
      order: { viewCount: 'DESC', createdAt: 'DESC' },
      take: limit,
    });
  }

  async update(
    id: string,
    dto: UpdateVideoDto,
    profileId: string
  ): Promise<Video | null> {
    if (!profileId || !id) return null;
    const video = await this.videoRepository.findOne({
      where: { id, channel: { profileId } },
    });
    if (!video || video.visibility === 'held') return null;
    const { title, description, visibility, publishedAt, thumbnailAssetId } =
      dto;
    const result = await this.videoRepository.update(
      { id, channelId: video.channelId, visibility: Not('held') },
      {
        title,
        description,
        visibility,
        publishedAt,
        thumbnailAssetId,
        updatedAt: new Date(),
      }
    );
    return result.affected === 1 ? this.findOne(id) : null;
  }

  private publicReadyVideoWhere() {
    return {
      visibility: 'public' as const,
      processingStatus: VideoProcessingStatus.READY,
      playbackAssetId: And(Not(IsNull()), Not('')),
    };
  }

  async incrementViewCount(id: string): Promise<void> {
    await this.videoRepository.increment({ id }, 'viewCount', 1);
  }

  async incrementLikeCount(id: string): Promise<void> {
    await this.videoRepository.increment({ id }, 'likeCount', 1);
  }

  async decrementLikeCount(id: string): Promise<void> {
    await this.videoRepository.decrement({ id }, 'likeCount', 1);
  }

  async remove(id: string, profileId: string): Promise<boolean> {
    if (!profileId || !id) return false;
    return this.videoRepository.manager.transaction(async (manager) => {
      const owned = await manager.findOne(Video, {
        where: { id, channel: { profileId } },
      });
      if (!owned) return false;
      await manager.delete(VideoView, { videoId: id });
      const result = await manager.delete(Video, {
        id,
        channelId: owned.channelId,
      });
      return result.affected === 1;
    });
  }

  async markProcessing(id: string): Promise<void> {
    await this.findOneOrFail(id);
    await this.videoRepository.update(id, {
      processingStatus: VideoProcessingStatus.PROCESSING,
      processingError: null,
      updatedAt: new Date(),
    });
  }

  async retryProcessing(
    id: string,
    profileId: string
  ): Promise<{ queued: boolean }> {
    if (!profileId || !id) return { queued: false };
    const video = await this.videoRepository.findOne({
      where: {
        id,
        channel: { profileId },
        processingStatus: VideoProcessingStatus.FAILED,
      },
    });
    if (!video) return { queued: false };
    const result = await this.admit((repo) =>
      repo.update(
        {
          id,
          channelId: video.channelId,
          processingStatus: VideoProcessingStatus.FAILED,
        },
        {
          processingStatus: VideoProcessingStatus.PENDING,
          processingError: null,
          updatedAt: new Date(),
        }
      )
    );
    if (result?.affected !== 1) return { queued: false };
    this.videoProcessingService?.enqueue(id, true);
    return { queued: true };
  }

  async getProcessingOverview(profileId: string): Promise<{
    totals: Record<VideoProcessingStatus, number>;
    queue: {
      activeJobs: number;
      queuedJobs: number;
      maxConcurrentJobs: number;
    };
    jobs: Array<{
      id: string;
      title: string;
      processingStatus: VideoProcessingStatus;
      processingError: string | null;
      updatedAt: Date;
    }>;
  }> {
    if (!profileId) throw new Error('Creator profile required');
    const videos = await this.videoRepository.find({
      where: { channel: { profileId } },
      order: { updatedAt: 'DESC' },
    });
    const totals: Record<VideoProcessingStatus, number> = {
      [VideoProcessingStatus.PENDING]: 0,
      [VideoProcessingStatus.PROCESSING]: 0,
      [VideoProcessingStatus.READY]: 0,
      [VideoProcessingStatus.FAILED]: 0,
    };

    for (const video of videos) {
      totals[video.processingStatus as VideoProcessingStatus] += 1;
    }

    return {
      totals,
      queue: this.videoProcessingService?.getQueueMetrics() ?? {
        activeJobs: 0,
        queuedJobs: 0,
        maxConcurrentJobs: 0,
      },
      jobs: videos.slice(0, 50).map((video) => ({
        id: video.id,
        title: video.title,
        processingStatus: video.processingStatus as VideoProcessingStatus,
        processingError:
          video.processingStatus === VideoProcessingStatus.FAILED
            ? 'Video processing failed'
            : null,
        updatedAt: video.updatedAt,
      })),
    };
  }

  async retryFailedProcessing(profileId: string): Promise<{ queued: number }> {
    if (!profileId) return { queued: 0 };
    const failedVideos = await this.videoRepository.find({
      take: processingCapacity(),
      where: {
        channel: { profileId },
        processingStatus: VideoProcessingStatus.FAILED,
      },
      order: { updatedAt: 'ASC' },
    });

    let queued = 0;
    for (const video of failedVideos) {
      if ((await this.retryProcessing(video.id, profileId)).queued) queued++;
    }

    return { queued };
  }

  async completeProcessing(
    id: string,
    result: CompleteVideoProcessingResultDto
  ): Promise<void> {
    const video = await this.findOneOrFail(id);

    await this.videoRepository.update(id, {
      assetId: result.playbackAssetId,
      playbackAssetId: result.playbackAssetId,
      hlsManifestAssetId: result.hlsManifestAssetId,
      durationSeconds: result.durationSeconds ?? video.durationSeconds,
      resolution: result.resolution ?? video.resolution,
      encoding: result.encoding ?? video.encoding,
      processingStatus: result.processingStatus,
      processingError: null,
      updatedAt: new Date(),
    });
  }

  async failProcessing(id: string, error: string): Promise<void> {
    await this.findOneOrFail(id);
    await this.videoRepository.update(id, {
      processingStatus: VideoProcessingStatus.FAILED,
      processingError: error,
      updatedAt: new Date(),
    });
  }

  private async findOneOrFail(id: string): Promise<Video> {
    const video = await this.videoRepository.findOne({
      where: { id },
      relations: ['channel'],
    });
    if (!video) {
      throw new Error(`Video with ID ${id} not found`);
    }
    return video;
  }
}
