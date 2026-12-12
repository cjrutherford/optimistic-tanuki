import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { of } from 'rxjs';
import { ServiceTokens, VideoCommands } from '@optimistic-tanuki/constants';
import { VideosController } from './videos.controller';
import { AuthGuard } from '../../auth/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { VideoProcessingStatus } from '@optimistic-tanuki/models';

describe('VideosController', () => {
  let controller: VideosController;
  let videosService: jest.Mocked<ClientProxy>;

  beforeEach(async () => {
    videosService = {
      send: jest.fn().mockReturnValue(of([])),
      connect: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ClientProxy>;

    const module: TestingModule = await Test.createTestingModule({
      controllers: [VideosController],
      providers: [
        {
          provide: ServiceTokens.VIDEOS_SERVICE,
          useValue: videosService,
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<VideosController>(VideosController);
  });

  it('rejects a different creator for channel creation and upload', async () => {
    const req = { user: { profileId: 'own', userId: 'user' } };
    await expect(
      controller.createChannel(
        { name: 'other', profileId: 'other', userId: 'user' },
        req
      )
    ).rejects.toThrow('signed-in profile');
    videosService.send.mockReturnValueOnce(
      of({ profileId: 'other', userId: 'user' })
    );
    await expect(
      controller.createVideo(
        { title: 'video', channelId: 'channel', assetId: 'asset' },
        req
      )
    ).rejects.toThrow('signed-in profile');
    expect(videosService.send).toHaveBeenCalledTimes(1);
  });

  it('queues the uploaded source regardless of client processing fields', async () => {
    const user = { profileId: 'profile', userId: 'user' };
    videosService.send.mockReturnValueOnce(of({ ...user, id: 'channel' }));
    await controller.createVideo(
      {
        title: 'video',
        channelId: 'channel',
        assetId: 'asset',
        sourceAssetId: 'different',
        processingStatus: VideoProcessingStatus.READY,
      },
      { user }
    );
    const payload = videosService.send.mock.calls[1][1];
    expect(payload).toMatchObject({
      assetId: 'asset',
      processingStatus: 'pending',
    });
    expect(payload).not.toHaveProperty('sourceAssetId');
  });

  it('sends a defined payload for recommended videos when limit is omitted', async () => {
    await expect(controller.findRecommendedVideos(undefined)).resolves.toEqual(
      []
    );

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_RECOMMENDED_VIDEOS },
      {}
    );
  });

  it('sends a defined payload for trending videos when limit is omitted', async () => {
    await expect(controller.findTrendingVideos(undefined)).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_TRENDING_VIDEOS },
      {}
    );
  });

  it('forwards provided recommended limit values', async () => {
    await expect(controller.findRecommendedVideos(10 as any)).resolves.toEqual(
      []
    );

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_RECOMMENDED_VIDEOS },
      10
    );
  });

  it('forwards provided trending limit values', async () => {
    await expect(controller.findTrendingVideos(10 as any)).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_TRENDING_VIDEOS },
      10
    );
  });

  it('forwards the guard-verified viewer profile id on single-video lookup', async () => {
    const req = { user: { profileId: 'viewer-9' } } as any;

    await expect(controller.findOneVideo(req, 'video-1')).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_ONE_VIDEO },
      { id: 'video-1', viewerProfileId: 'viewer-9' }
    );
  });

  it('forwards an undefined viewer id for anonymous single-video lookup', async () => {
    const req = {} as any;

    await expect(controller.findOneVideo(req, 'video-1')).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_ONE_VIDEO },
      { id: 'video-1', viewerProfileId: undefined }
    );
  });

  it('returns not found when the videos service hides an unavailable video', async () => {
    videosService.send.mockReturnValueOnce(of(null));

    await expect(
      controller.findOneVideo({}, 'processing-video')
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('forwards processing overview requests to the videos service', async () => {
    await expect(controller.getProcessingOverview()).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.GET_VIDEO_PROCESSING_OVERVIEW },
      {}
    );
  });

  it('forwards an individual processing retry to the videos service', async () => {
    await expect(controller.retryProcessing('video-1')).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.RETRY_VIDEO_PROCESSING },
      'video-1'
    );
  });

  it('forwards retrying all failed processing jobs to the videos service', async () => {
    await expect(controller.retryFailedProcessing()).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.RETRY_FAILED_VIDEO_PROCESSING },
      {}
    );
  });

  it('forwards processing-complete updates for internal worker callbacks', async () => {
    await expect(
      controller.completeVideoProcessing('video-1', {
        playbackAssetId: 'asset-mp4',
        hlsManifestAssetId: 'asset-hls',
        durationSeconds: 90,
        resolution: '1280x720',
        encoding: 'h264+aac',
      } as any)
    ).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.COMPLETE_VIDEO_PROCESSING },
      {
        id: 'video-1',
        result: {
          playbackAssetId: 'asset-mp4',
          hlsManifestAssetId: 'asset-hls',
          durationSeconds: 90,
          resolution: '1280x720',
          encoding: 'h264+aac',
          processingStatus: VideoProcessingStatus.READY,
        },
      }
    );
  });
});
