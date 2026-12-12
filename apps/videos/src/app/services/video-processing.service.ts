import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { MoreThan, Repository } from 'typeorm';
import * as path from 'node:path';
import { createHmac } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform } from 'node:stream';
import { createWriteStream, promises as fs } from 'node:fs';
import {
  AssetType,
  CreateAssetDto,
  VideoProcessingStatus,
} from '@optimistic-tanuki/models';
import { AssetCommands, ServiceTokens } from '@optimistic-tanuki/constants';
import { Video } from '../../entities/video.entity';
import {
  VideoTranscodeClientService,
  VideoTranscodeResult,
} from './video-transcode-client.service';
import { VideoDeletionProcessingFenceService } from './video-deletion-processing-fence.service';

type AssetRecord = {
  id: string;
  name: string;
  profileId: string;
  storagePath: string;
  audienceCommunityIds?: string[];
  audienceRestrictions?: {
    type: string;
    profileId: string;
    videoId?: string;
  }[];
  originKind?: string;
};

type ProcessingConfig = {
  assetStorageRoot: string;
  mediaUrl?: string;
  mediaToken?: string;
};

export const VIDEO_PROCESSING_CONFIG = 'VIDEO_PROCESSING_CONFIG';

// Includes running jobs. Never let configuration raise the tested ceilings.
export function processingCapacity() {
  const requested = Number(process.env['VIDEO_PROCESSING_CAPACITY']);
  return Number.isInteger(requested) && requested > 0
    ? Math.min(requested, 32)
    : 32;
}

@Injectable()
export class VideoProcessingService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  @Inject(VideoDeletionProcessingFenceService)
  private readonly deletionFence!: VideoDeletionProcessingFenceService;
  private readonly queuedVideoIds = new Set<string>();
  private readonly queue: string[] = [];
  private activeJobs = 0;
  private readonly capacity = processingCapacity();
  private readonly maxConcurrentJobs = Math.min(
    this.capacity,
    2,
    Math.max(
      1,
      Number.parseInt(process.env['VIDEO_PROCESSING_CONCURRENCY'] || '2', 10) ||
        2
    )
  );
  private refillNeeded = false;
  private recoveryCursor?: string;
  private maintenance?: NodeJS.Timeout;
  private pruning = false;
  constructor(
    @InjectRepository(Video)
    private readonly videoRepository: Repository<Video>,
    @Inject(ServiceTokens.ASSETS_SERVICE)
    private readonly assetsClient: ClientProxy,
    private readonly transcodeClient: VideoTranscodeClientService,
    @Optional()
    @Inject(VIDEO_PROCESSING_CONFIG)
    private readonly config: ProcessingConfig = {
      assetStorageRoot:
        process.env['LOCAL_STORAGE_PATH'] || '/usr/src/app/storage',
    }
  ) {}

  /**
   * Resume work that was in-memory when this service last stopped. The queue
   * enforces the normal concurrency limit, so a restart cannot flood the
   * transcoder with every pending upload at once.
   */
  async onApplicationBootstrap(): Promise<void> {
    await this.recoverBatch();
    this.maintenance = setInterval(() => this.maintainStaging(), 600000);
    this.maintenance.unref();
    void this.maintainStaging();
  }

  onModuleDestroy() {
    clearInterval(this.maintenance);
  }

  private async maintainStaging() {
    if (this.pruning) return;
    this.pruning = true;
    try {
      await this.pruneStaging(Date.now() - 3600000);
      if (this.refillNeeded && !this.queuedVideoIds.size)
        await this.recoverBatch();
    } catch {
      Logger.warn('Video workspace maintenance failed');
    } finally {
      this.pruning = false;
    }
  }

  // Staged plaintext belongs to Videos. Only remove a stale job directory
  // after acquiring the exact same database lease used for processing.
  async pruneStaging(cutoff: number) {
    const root = path.resolve(
      this.config.assetStorageRoot,
      '.video-processing-imports'
    );
    let entries;
    try {
      entries = await fs.opendir(root);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    for await (const entry of entries) {
      if (
        !entry.isDirectory() ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
          entry.name
        )
      )
        continue;
      const directory = this.importDirectory(entry.name);
      try {
        if ((await fs.lstat(directory)).mtimeMs > cutoff) continue;
        await this.videoRepository.manager.transaction(async (manager) => {
          const [lock] = await manager.query(
            'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired',
            ['ot-video-job:' + entry.name]
          );
          if (!lock?.acquired) return;
          await this.assertImportDirectory(directory);
          if ((await fs.lstat(directory)).mtimeMs > cutoff) return;
          const files = await fs.readdir(directory, { withFileTypes: true });
          if (
            files.every(
              (file) =>
                file.isDirectory() &&
                /^(source|attempt)-[a-zA-Z0-9]{6}$/.test(file.name)
            )
          ) {
            await fs.rm(directory, { recursive: true, force: true });
          }
        });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }

  private async recoverBatch() {
    const after = this.recoveryCursor
      ? { id: MoreThan(this.recoveryCursor) }
      : {};
    const recoverableVideos = await this.videoRepository.find({
      where: [
        { ...after, processingStatus: VideoProcessingStatus.PENDING },
        { ...after, processingStatus: VideoProcessingStatus.PROCESSING },
      ],
      select: { id: true },
      take: this.capacity + 1,
      order: { id: 'ASC' },
    });

    this.recoveryCursor =
      recoverableVideos.length > this.capacity
        ? recoverableVideos[this.capacity - 1].id
        : undefined;
    this.refillNeeded = false;
    for (const video of recoverableVideos) {
      this.enqueue(video.id);
    }
  }

  getQueueMetrics(): {
    activeJobs: number;
    queuedJobs: number;
    maxConcurrentJobs: number;
  } {
    return {
      activeJobs: this.activeJobs,
      queuedJobs: this.queue.length,
      maxConcurrentJobs: this.maxConcurrentJobs,
    };
  }

  private readonly retries = new Set<string>();

  enqueue(videoId: string, retry = false): void {
    if (this.queuedVideoIds.has(videoId)) {
      if (retry) this.retries.add(videoId);
      return;
    }

    if (this.queuedVideoIds.size >= this.capacity) {
      // Older installations can have a backlog above the current ceiling.
      this.refillNeeded = true;
      return;
    }
    this.queuedVideoIds.add(videoId);
    this.queue.push(videoId);
    this.drainQueue();
  }

  private drainQueue(): void {
    while (this.activeJobs < this.maxConcurrentJobs && this.queue.length > 0) {
      const videoId = this.queue.shift();
      if (!videoId) {
        continue;
      }

      this.activeJobs += 1;
      void this.processVideo(videoId)
        .catch(() => undefined)
        .finally(() => {
          this.activeJobs -= 1;
          this.queuedVideoIds.delete(videoId);
          if (this.retries.delete(videoId)) this.enqueue(videoId);
          this.drainQueue();
          if (this.refillNeeded && !this.queuedVideoIds.size) {
            this.refillNeeded = false;
            void this.recoverBatch().catch(() => {
              this.refillNeeded = true;
            });
          }
        });
    }
  }

  async processVideo(videoId: string): Promise<void> {
    await this.deletionFence.run(videoId, (profileId) =>
      this.processAdmittedVideo(videoId, profileId)
    );
  }

  private async processAdmittedVideo(
    videoId: string,
    profileId: string
  ): Promise<void> {
    const video = await this.videoRepository.findOne({
      where: { id: videoId },
    });

    if (
      !video ||
      ![
        VideoProcessingStatus.PENDING,
        VideoProcessingStatus.PROCESSING,
      ].includes(video.processingStatus as VideoProcessingStatus)
    ) {
      return;
    }

    const sourceAssetId = video.sourceAssetId || video.assetId;

    try {
      await this.videoRepository.update(videoId, {
        processingStatus: VideoProcessingStatus.PROCESSING,
        processingError: null,
        updatedAt: new Date(),
      });

      const sourceAsset = await this.retrieveAsset(sourceAssetId);
      if (
        sourceAsset.profileId !== profileId ||
        sourceAsset.audienceCommunityIds?.length ||
        (sourceAsset.originKind && sourceAsset.originKind !== 'ordinary') ||
        sourceAsset.audienceRestrictions?.some(
          (r) => r.type !== 'video' || r.profileId !== profileId || r.videoId
        )
      )
        throw new Error('VIDEO_SOURCE_PROFILE_BINDING_INVALID');
      const result = await this.transcodeSource(
        videoId,
        sourceAsset.id,
        profileId
      );

      const deadline = Date.now() + 120000;
      let publication: Partial<Video>;
      try {
        if (result.hlsSegmentPaths.length > 128)
          throw new Error('VIDEO_SEGMENT_LIMIT');
        const playbackAsset = await this.createFileAsset(
          deadline,
          videoId,
          sourceAsset.profileId,
          result.playbackPath,
          AssetType.VIDEO
        );
        const segmentAssets: { id: string }[] = [];
        for (const segmentPath of result.hlsSegmentPaths) {
          segmentAssets.push(
            await this.createFileAsset(
              deadline,
              videoId,
              profileId,
              segmentPath,
              AssetType.VIDEO,
              playbackAsset.id
            )
          );
        }
        const thumbnailAssetId =
          video.thumbnailAssetId ||
          (result.thumbnailPath
            ? (
                await this.createFileAsset(
                  deadline,
                  videoId,
                  profileId,
                  result.thumbnailPath,
                  AssetType.IMAGE
                )
              ).id
            : undefined);
        const manifestAsset = await this.createManifestAsset(
          deadline,
          videoId,
          sourceAsset.profileId,
          result,
          segmentAssets
        );

        publication = {
          assetId: playbackAsset.id,
          playbackAssetId: playbackAsset.id,
          thumbnailAssetId,
          hlsManifestAssetId: manifestAsset.id,
          durationSeconds: result.durationSeconds ?? video.durationSeconds,
          resolution: result.resolution ?? video.resolution,
          encoding: result.encoding ?? video.encoding,
          processingStatus: VideoProcessingStatus.READY,
          processingError: null,
          updatedAt: new Date(),
        };
      } finally {
        // Only remove the fixed job directory, never a path supplied by a worker.
        const output = path.join('/tmp/video-processing', videoId);
        if (path.dirname(result.playbackPath) === output)
          await fs.rm(output, { recursive: true, force: true });
      }
      // Publish only after removing plaintext output so restart recovery can
      // still find the job if the process exits during cleanup.
      await this.videoRepository.update(videoId, publication);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.videoRepository.update(videoId, {
        processingStatus: VideoProcessingStatus.FAILED,
        processingError: message,
        updatedAt: new Date(),
      });
    }
  }

  // On-disk assets are encrypted. Only Assets may authenticate and decrypt
  // the source. Stage the bytes under the existing per-video deletion fence.
  private async transcodeSource(
    videoId: string,
    assetId: string,
    profileId: string
  ) {
    const { mediaUrl, mediaToken } = this.config;
    if (!mediaUrl || !mediaToken) throw new Error('VIDEO_MEDIA_UNCONFIGURED');
    const parent = this.importDirectory(videoId);
    await fs.mkdir(parent, { recursive: true, mode: 0o700 });
    await this.assertImportDirectory(parent);
    // The per-video admission lock excludes any active import for this job.
    for (const entry of await fs.readdir(parent, { withFileTypes: true })) {
      if (
        entry.isDirectory() &&
        /^(source|attempt)-[a-zA-Z0-9]{6}$/.test(entry.name)
      ) {
        await fs.rm(path.join(parent, entry.name), {
          recursive: true,
          force: true,
        });
      }
    }
    const dir = await fs.mkdtemp(path.join(parent, 'source-'));
    const sourcePath = path.join(dir, 'input');
    try {
      const timestamp = String(Date.now());
      const signature = createHmac('sha256', mediaToken)
        .update([assetId, profileId, timestamp].join(':'))
        .digest('hex');
      const response = await fetch(
        new URL('/internal/media/' + encodeURIComponent(assetId), mediaUrl),
        {
          headers: {
            'X-Internal-Media-Token': mediaToken,
            'X-Internal-Media-Viewer': profileId,
            'X-Internal-Media-Timestamp': timestamp,
            'X-Internal-Media-Signature': signature,
          },
          redirect: 'error',
          signal: AbortSignal.timeout(120_000),
        }
      );
      if (response.status !== 200 || !response.body) {
        await response.body?.cancel();
        throw new Error('VIDEO_SOURCE_UNAVAILABLE');
      }
      let bytes = 0;
      await pipeline(
        Readable.fromWeb(response.body as never),
        new Transform({
          transform(chunk, _encoding, callback) {
            bytes += chunk.length;
            if (bytes > 25 * 1024 * 1024)
              return callback(new Error('VIDEO_SOURCE_LIMIT'));
            callback(null, chunk);
          },
        }),
        createWriteStream(sourcePath, { flags: 'wx', mode: 0o600 })
      );
      return await this.transcodeClient.transcode({ videoId, sourcePath });
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }

  private async retrieveAsset(assetId: string): Promise<AssetRecord> {
    return firstValueFrom(
      this.assetsClient
        .send({ cmd: AssetCommands.RETRIEVE }, { id: assetId })
        .pipe(timeout(15000))
    );
  }

  private async createFileAsset(
    deadline: number,
    videoId: string,
    profileId: string,
    filePath: string,
    type: AssetType,
    segmentOf?: string
  ): Promise<{ id: string }> {
    if (Date.now() >= deadline) throw new Error('VIDEO_IMPORT_TIMEOUT');
    const fileName = path.basename(filePath);
    const extension = path.extname(fileName).slice(1);
    const stagedSourcePath = await this.stageFileForAssetImport(
      videoId,
      filePath,
      fileName
    );

    try {
      const asset = await firstValueFrom(
        this.assetsClient
          .send({ cmd: AssetCommands.CREATE_VIDEO_MEDIA }, {
            videoId,
            segmentOf,
            name: fileName,
            profileId,
            type,
            sourcePath: stagedSourcePath,
            fileExtension: extension,
          } satisfies CreateAssetDto & { videoId: string; segmentOf?: string })
          .pipe(timeout(Math.max(1, deadline - Date.now())))
      );

      return asset;
    } finally {
      await fs.rm(path.dirname(stagedSourcePath), {
        recursive: true,
        force: true,
      });
    }
  }

  private async stageFileForAssetImport(
    videoId: string,
    filePath: string,
    fileName: string
  ): Promise<string> {
    const parent = this.importDirectory(videoId);
    await fs.mkdir(parent, { recursive: true, mode: 0o700 });
    await this.assertImportDirectory(parent);
    const stagingDir = await fs.mkdtemp(path.join(parent, 'attempt-'));
    try {
      const stagedPath = path.join(stagingDir, fileName);
      const info = await fs.lstat(filePath);
      if (!info.isFile() || info.size > 25 * 1024 * 1024)
        throw new Error('VIDEO_IMPORT_LIMIT');
      await fs.copyFile(filePath, stagedPath);
      return stagedPath;
    } catch (error) {
      await fs.rm(stagingDir, { recursive: true, force: true });
      throw error;
    }
  }

  private importDirectory(videoId: string): string {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        videoId
      )
    )
      throw new Error('VIDEO_IMPORT_ID_INVALID');
    return path.join(
      path.resolve(this.config.assetStorageRoot),
      '.video-processing-imports',
      videoId
    );
  }

  private async assertImportDirectory(directory: string): Promise<void> {
    for (const current of [
      path.resolve(this.config.assetStorageRoot),
      path.dirname(directory),
      directory,
    ]) {
      const info = await fs.lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink())
        throw new Error('VIDEO_IMPORT_CUSTODY_INVALID');
    }
  }

  /** Called only after the owner has drained processing and validated its fixed scope. */
  async purgeDeletionStaging(videoIds: readonly string[]): Promise<void> {
    if (videoIds.length > 10000) throw new Error('VIDEO_IMPORT_BOUND_EXCEEDED');
    let root;
    try {
      root = await fs.opendir(this.config.assetStorageRoot);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    let entries = 0;
    for await (const entry of root) {
      if (++entries > 10000) throw new Error('VIDEO_IMPORT_BOUND_EXCEEDED');
      if (entry.name.startsWith('video-processing-import-'))
        throw new Error('VIDEO_LEGACY_IMPORT_ATTRIBUTION_UNRESOLVED');
    }
    for (const id of videoIds) {
      const directory = this.importDirectory(id);
      try {
        await this.assertImportDirectory(directory);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw error;
      }
      let count = 0;
      const validate = async (
        current: string,
        depth: number
      ): Promise<void> => {
        if (depth > 3) throw new Error('VIDEO_IMPORT_BOUND_EXCEEDED');
        const dir = await fs.opendir(current);
        for await (const entry of dir) {
          if (++count > 1000) throw new Error('VIDEO_IMPORT_BOUND_EXCEEDED');
          const file = path.join(current, entry.name),
            info = await fs.lstat(file);
          if (info.isSymbolicLink())
            throw new Error('VIDEO_IMPORT_CUSTODY_INVALID');
          if (info.isDirectory()) await validate(file, depth + 1);
          else if (!info.isFile() || info.nlink !== 1)
            throw new Error('VIDEO_IMPORT_CUSTODY_INVALID');
        }
      };
      await validate(directory, 0);
      await fs.rm(directory, { recursive: true });
      try {
        await fs.lstat(directory);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw error;
      }
      throw new Error('VIDEO_IMPORT_ABSENCE_UNVERIFIED');
    }
  }

  private async createManifestAsset(
    deadline: number,
    videoId: string,
    profileId: string,
    result: VideoTranscodeResult,
    segmentAssets: { id: string }[]
  ): Promise<{ id: string }> {
    const manifestPath = result.hlsManifestPath;
    const manifestName = path.basename(manifestPath);
    const rawManifest = await fs.readFile(manifestPath, 'utf8');
    const segmentMap = new Map<string, string>(
      result.hlsSegmentPaths.map((segmentPath, index) => [
        path.basename(segmentPath),
        segmentAssets[index]?.id || '',
      ])
    );
    const rewrittenManifest = rawManifest
      .split('\n')
      .map((line) => {
        if (!line || line.startsWith('#')) {
          return line;
        }

        const assetId = segmentMap.get(line.trim());
        return assetId ? `/api/asset/${assetId}` : line;
      })
      .join('\n');

    return firstValueFrom(
      this.assetsClient
        .send({ cmd: AssetCommands.CREATE_VIDEO_MEDIA }, {
          videoId,
          name: manifestName,
          profileId,
          type: AssetType.VIDEO,
          content: Buffer.from(rewrittenManifest, 'utf8').toString('base64'),
          fileExtension: path.extname(manifestName).slice(1),
        } satisfies CreateAssetDto & { videoId: string })
        .pipe(timeout(Math.max(1, deadline - Date.now())))
    );
  }
}
