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
          provide: ServiceTokens.ASSETS_SERVICE,
          useValue: {
            send: jest.fn(() =>
              of({
                type: 'video',
                profileId: 'profile',
                originKind: 'ordinary',
                audienceRestrictions: [{ type: 'video', profileId: 'profile' }],
              })
            ),
          },
        },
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

    videosService.send.mockReturnValueOnce(
      of({
        id: 'video-1',
        sourceAssetId: 'original',
        processingError: 'internal',
        views: [{}],
      })
    );
    await expect(controller.findOneVideo(req, 'video-1')).resolves.toEqual({
      id: 'video-1',
    });

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.FIND_ONE_VIDEO },
      { id: 'video-1', viewerProfileId: 'viewer-9' }
    );
  });

  it('forwards an undefined viewer id for anonymous single-video lookup', async () => {
    const req = {} as any;

    videosService.send.mockReturnValueOnce(
      of({
        id: 'video-1',
        sourceAssetId: 'original',
        processingError: 'internal',
        views: [{}],
      })
    );
    await expect(controller.findOneVideo(req, 'video-1')).resolves.toEqual({
      id: 'video-1',
    });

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

  const creator = { user: { profileId: 'mine' } };
  it('requires a profile for processing requests', async () => {
    await expect(controller.retryProcessing('video-1', {})).rejects.toThrow(
      'creator profile'
    );
    expect(videosService.send).not.toHaveBeenCalled();
  });
  it('forwards processing overview requests to the videos service', async () => {
    await expect(controller.getProcessingOverview(creator)).resolves.toEqual(
      []
    );

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.GET_VIDEO_PROCESSING_OVERVIEW },
      { profileId: 'mine' }
    );
  });

  it('forwards an individual processing retry to the videos service', async () => {
    await expect(
      controller.retryProcessing('video-1', creator)
    ).resolves.toEqual([]);

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.RETRY_VIDEO_PROCESSING },
      { id: 'video-1', profileId: 'mine' }
    );
  });

  it('forwards retrying all failed processing jobs to the videos service', async () => {
    await expect(controller.retryFailedProcessing(creator)).resolves.toEqual(
      []
    );

    expect(videosService.send).toHaveBeenCalledWith(
      { cmd: VideoCommands.RETRY_FAILED_VIDEO_PROCESSING },
      { profileId: 'mine' }
    );
  });

  it('does not expose a client-controlled completion callback', () => {
    expect(controller).not.toHaveProperty('completeVideoProcessing');
  });
});
