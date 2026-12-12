jest.mock('uuid', () => ({ v4: () => require('node:crypto').randomUUID() }));
import { of, throwError } from 'rxjs';
import { Repository } from 'typeorm';
import { ClientProxy } from '@nestjs/microservices';
import { AssetCommands } from '@optimistic-tanuki/constants';
import { VideoProcessingService } from './video-processing.service';
import { Video } from '../../entities/video.entity';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

describe('VideoProcessingService', () => {
  afterEach(() => jest.restoreAllMocks());
  const createService = (assetStorageRoot = '/asset-root') => {
    const videoRepository = {
      find: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    } as unknown as jest.Mocked<Repository<Video>>;
    const assetsClient = {
      send: jest.fn(),
    } as unknown as jest.Mocked<ClientProxy>;
    const transcodeClient = {
      transcode: jest.fn(),
    };

    const service = new VideoProcessingService(
      videoRepository,
      assetsClient,
      transcodeClient as never,
      {
        assetStorageRoot,
        mediaUrl: 'http://assets:3006',
        mediaToken: 'test-only',
      }
    );
    Object.defineProperty(service, 'deletionFence', {
      value: {
        run: jest.fn(
          async (_id: string, work: (profile: string) => Promise<void>) =>
            work('profile-1')
        ),
      },
    });

    return { service, videoRepository, assetsClient, transcodeClient };
  };

  it('recovers pending and interrupted processing jobs through the bounded queue', async () => {
    const { service, videoRepository } = createService();
    const finishJobs: Array<() => void> = [];
    jest.spyOn(service, 'processVideo').mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishJobs.push(resolve);
        })
    );
    videoRepository.find.mockResolvedValue([
      { id: 'pending-1' },
      { id: 'processing-1' },
      { id: 'pending-2' },
    ] as Video[]);

    await service.onApplicationBootstrap();
    service.onModuleDestroy();

    expect(videoRepository.find).toHaveBeenCalledWith({
      where: [
        { processingStatus: 'pending' },
        { processingStatus: 'processing' },
      ],
      select: { id: true },
      take: 33,
      order: { id: 'ASC' },
    });
    expect(service.processVideo).toHaveBeenCalledTimes(2);
    expect(service.getQueueMetrics()).toEqual({
      activeJobs: 2,
      queuedJobs: 1,
      maxConcurrentJobs: 2,
    });

    for (const finish of finishJobs) {
      finish();
    }
    await new Promise((resolve) => setImmediate(resolve));
    expect(service.processVideo).toHaveBeenCalledTimes(3);
  });

  it('drains an oversized legacy backlog in bounded batches', async () => {
    const { service, videoRepository } = createService();
    const processJob = jest
      .spyOn(service, 'processVideo')
      .mockResolvedValue(undefined);
    const rows = Array.from(
      { length: 33 },
      (_, i) => ({ id: String(i) } as Video)
    );
    videoRepository.find
      .mockResolvedValueOnce(rows)
      .mockResolvedValueOnce(rows.slice(32));
    await service.onApplicationBootstrap();
    service.onModuleDestroy();
    await new Promise((resolve) => setImmediate(resolve));
    expect(processJob).toHaveBeenCalledTimes(33);
    expect(videoRepository.find).toHaveBeenCalledTimes(2);
  });
  it('prunes only stale plaintext directories after obtaining the job lock', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'v4-staging-'));
    try {
      const { service, videoRepository } = createService(root);
      const dir = path.join(
        root,
        '.video-processing-imports',
        '00000000-0000-4000-8000-000000000001'
      );
      await fs.mkdir(path.join(dir, 'source-123abc'), { recursive: true });
      const query = jest
        .fn()
        .mockResolvedValueOnce([{ acquired: false }])
        .mockResolvedValue([{ acquired: true }]);
      Object.defineProperty(videoRepository, 'manager', {
        value: {
          transaction: (
            work: (manager: { query: typeof query }) => Promise<void>
          ) => work({ query }),
        },
      });
      await service.pruneStaging(Date.now() - 3600000);
      expect(query).not.toHaveBeenCalled();
      await service.pruneStaging(Date.now() + 1000);
      await expect(fs.stat(dir)).resolves.toBeDefined();
      await service.pruneStaging(Date.now() + 1000);
      await expect(fs.stat(dir)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('ignores duplicate work after a video reaches a terminal state', async () => {
    const { service, videoRepository, assetsClient, transcodeClient } =
      createService();
    for (const processingStatus of ['ready', 'failed'] as const) {
      videoRepository.findOne.mockResolvedValue({ processingStatus } as Video);
      await service.processVideo('a7f11775-b96d-4fc3-848d-86bd37d88488');
    }
    expect(videoRepository.update).not.toHaveBeenCalled();
    expect(assetsClient.send).not.toHaveBeenCalled();
    expect(transcodeClient.transcode).not.toHaveBeenCalled();
  });

  it('transcodes a source asset and persists mp4 plus hls playback assets', async () => {
    const workingDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'video-processing-spec-')
    );
    const assetStorageRoot = path.join(workingDir, 'asset-storage');
    const playbackPath = path.join(workingDir, 'playback.mp4');
    const manifestPath = path.join(workingDir, 'stream.m3u8');
    const segmentPath = path.join(workingDir, 'segment-000.ts');
    const { service, videoRepository, assetsClient, transcodeClient } =
      createService(assetStorageRoot);

    await fs.mkdir(assetStorageRoot, { recursive: true });
    await fs.writeFile(playbackPath, Buffer.from('mp4'));
    await fs.writeFile(
      manifestPath,
      '#EXTM3U\n#EXTINF:6.0,\nsegment-000.ts\n#EXT-X-ENDLIST\n'
    );
    await fs.writeFile(segmentPath, Buffer.from('ts'));

    videoRepository.findOne.mockResolvedValue({
      id: 'a7f11775-b96d-4fc3-848d-86bd37d88488',
      title: 'Demo',
      processingStatus: 'pending',
      assetId: 'source-asset',
      sourceAssetId: 'source-asset',
    } as Video);
    assetsClient.send.mockImplementation(
      (pattern: { cmd: string }, payload) => {
        if (pattern.cmd === AssetCommands.RETRIEVE) {
          return of({
            id: 'source-asset',
            name: 'upload.mkv',
            profileId: 'profile-1',
            storagePath: 'assets/source-asset/upload.mkv',
          });
        }

        if (pattern.cmd === AssetCommands.CREATE_VIDEO_MEDIA) {
          return of({
            id: `created-${(payload as { name: string }).name}`,
          });
        }

        throw new Error(`Unexpected asset command ${pattern.cmd}`);
      }
    );
    const fetchSource = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('clear media'));
    transcodeClient.transcode.mockImplementation(async ({ sourcePath }) => {
      expect(await fs.readFile(sourcePath, 'utf8')).toBe('clear media');
      return {
        playbackPath,
        hlsManifestPath: manifestPath,
        hlsSegmentPaths: [segmentPath],
        durationSeconds: 95,
        resolution: '1920x1080',
        encoding: 'h264+aac',
      };
    });

    await service.processVideo('a7f11775-b96d-4fc3-848d-86bd37d88488');

    expect(fetchSource).toHaveBeenCalledWith(
      new URL('http://assets:3006/internal/media/source-asset'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-Internal-Media-Token': 'test-only',
          'X-Internal-Media-Viewer': 'profile-1',
          'X-Internal-Media-Signature': expect.any(String),
        }),
        redirect: 'error',
      })
    );
    await expect(
      fs.stat(transcodeClient.transcode.mock.calls[0][0].sourcePath)
    ).rejects.toMatchObject({ code: 'ENOENT' });
    expect(transcodeClient.transcode).toHaveBeenCalledWith({
      videoId: 'a7f11775-b96d-4fc3-848d-86bd37d88488',
      sourcePath: expect.stringContaining('.video-processing-imports'),
    });
    expect(assetsClient.send).toHaveBeenCalledWith(
      { cmd: AssetCommands.CREATE_VIDEO_MEDIA },
      expect.objectContaining({
        name: 'playback.mp4',
        type: 'video',
        sourcePath: expect.stringMatching(
          new RegExp(
            `^${assetStorageRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
          )
        ),
      })
    );
    expect(assetsClient.send).toHaveBeenCalledWith(
      { cmd: AssetCommands.CREATE_VIDEO_MEDIA },
      expect.not.objectContaining({
        name: 'playback.mp4',
        content: expect.any(String),
      })
    );
    expect(assetsClient.send).toHaveBeenCalledWith(
      { cmd: AssetCommands.CREATE_VIDEO_MEDIA },
      expect.objectContaining({
        name: 'stream.m3u8',
        type: 'video',
      })
    );
    expect(videoRepository.update).toHaveBeenCalledWith(
      'a7f11775-b96d-4fc3-848d-86bd37d88488',
      expect.objectContaining({
        assetId: 'created-playback.mp4',
        playbackAssetId: 'created-playback.mp4',
        hlsManifestAssetId: 'created-stream.m3u8',
        processingStatus: 'ready',
      })
    );
    await fs.rm(workingDir, { recursive: true, force: true });
  });

  it('does not hand a rejected media response to the worker', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'video-rejected-'));
    const { service, videoRepository, assetsClient, transcodeClient } =
      createService(root);
    const id = 'a7f11775-b96d-4fc3-848d-86bd37d88488';
    videoRepository.findOne.mockResolvedValue({
      id,
      processingStatus: 'pending',
      assetId: 'source',
    } as Video);
    assetsClient.send.mockReturnValue(
      of({ id: 'source', profileId: 'profile-1' })
    );
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('denied', { status: 403 }));
    await service.processVideo(id);
    expect(transcodeClient.transcode).not.toHaveBeenCalled();
    expect(videoRepository.update).toHaveBeenLastCalledWith(
      id,
      expect.objectContaining({
        processingStatus: 'failed',
        processingError: 'VIDEO_SOURCE_UNAVAILABLE',
      })
    );
    expect(
      await fs.readdir(path.join(root, '.video-processing-imports', id))
    ).toEqual([]);
    await fs.rm(root, { recursive: true, force: true });
  });

  it('marks the video as failed when the worker errors', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'video-failure-'));
    const { service, videoRepository, assetsClient, transcodeClient } =
      createService(root);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('clear media'));

    videoRepository.findOne.mockResolvedValue({
      id: 'a7f11775-b96d-4fc3-848d-86bd37d88488',
      processingStatus: 'pending',
      assetId: 'source-asset',
      sourceAssetId: 'source-asset',
    } as Video);
    assetsClient.send.mockReturnValue(
      of({
        id: 'source-asset',
        name: 'upload.mov',
        profileId: 'profile-1',
        storagePath: 'assets/source-asset/upload.mov',
      })
    );
    transcodeClient.transcode.mockRejectedValue(new Error('ffmpeg failed'));

    await service.processVideo('a7f11775-b96d-4fc3-848d-86bd37d88488');

    await expect(
      fs.stat(transcodeClient.transcode.mock.calls[0][0].sourcePath)
    ).rejects.toMatchObject({ code: 'ENOENT' });
    await fs.rm(root, { recursive: true, force: true });
    expect(videoRepository.update).toHaveBeenCalledWith(
      'a7f11775-b96d-4fc3-848d-86bd37d88488',
      expect.objectContaining({
        processingStatus: 'failed',
        processingError: 'ffmpeg failed',
      })
    );
  });
});
