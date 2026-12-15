import {
  assertProjectStorageWritable,
  registerProjectStorageWrite,
} from './project-storage-fence';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { Project } from '../entities/project.entity';
import { ProjectJournal } from '../entities/project-journal.entity';
import { DrawingRevisionDto } from '@optimistic-tanuki/models';
import { DataSource, EntityManager } from 'typeorm';
import {
  sanitizeTenantId,
  TenantRlsTransactionManager,
  withTenantRlsTransaction,
} from '@optimistic-tanuki/business-security';
import {
  assertCoiStreamable,
  EnvelopeEncryptionService,
  extractExifGps,
  MAX_PHOTO_BYTES,
  sha256Hex,
  VirusScanService,
} from '@optimistic-tanuki/storage';
import {
  ChangeOrderResponseDto,
  ChangeOrderSubmissionDto,
  CreateMilestoneDto,
  DrawingManifestDto,
  InspectionPhotoResponseDto,
  InspectionPhotoUploadDto,
  NexusChangeOrderStatus,
  NexusMilestoneStatus,
  ProjectMilestoneDto,
  RegisterDrawingDto,
  UpdateMilestoneDto,
} from '@optimistic-tanuki/models';
import { NexusMilestone } from '../entities/nexus-milestone.entity';
import { NexusDrawing } from '../entities/nexus-drawing.entity';
import { NexusInspectionPhoto } from '../entities/nexus-inspection-photo.entity';
import { NexusChangeOrder } from '../entities/nexus-change-order.entity';

export const NEXUS_CHANGE_ORDER_TRANSITIONS: Record<string, string[]> = {
  [NexusChangeOrderStatus.DRAFT]: [NexusChangeOrderStatus.SUBMITTED],
  [NexusChangeOrderStatus.SUBMITTED]: [
    NexusChangeOrderStatus.APPROVED,
    NexusChangeOrderStatus.REJECTED,
  ],
  [NexusChangeOrderStatus.APPROVED]: [NexusChangeOrderStatus.APPLIED],
  [NexusChangeOrderStatus.REJECTED]: [],
  [NexusChangeOrderStatus.APPLIED]: [],
};

export type NexusServiceOptions = {
  virusScanner?: Pick<VirusScanService, 'scanFile'>;
  envelopeEncryption?: Pick<EnvelopeEncryptionService, 'encrypt' | 'decrypt'>;
  photoStoragePath?: string;
};

type Actor = { tenantId: string; profileId: string };
type Access = Actor & { projectId: string; canApprove?: boolean };
@Injectable()
export class NexusService {
  private readonly logger = new Logger(NexusService.name);
  private readonly photoStoragePath: string;
  private readonly envelopeEncryption: Pick<
    EnvelopeEncryptionService,
    'encrypt' | 'decrypt'
  >;
  private readonly virusScanner: Pick<VirusScanService, 'scanFile'>;

  constructor(
    @Inject('PROJECT_PLANNING_CONNECTION')
    private readonly dataSource: DataSource,
    @Optional() options?: NexusServiceOptions
  ) {
    this.photoStoragePath =
      options?.photoStoragePath ??
      process.env['NEXUS_PHOTO_STORAGE_PATH']?.trim() ??
      '/var/lib/optimistic-tanuki/nexus-photos';
    if (!this.photoStoragePath) {
      this.photoStoragePath = '/var/lib/optimistic-tanuki/nexus-photos';
    }
    this.envelopeEncryption =
      options?.envelopeEncryption ?? new EnvelopeEncryptionService();
    this.virusScanner = options?.virusScanner ?? new VirusScanService();
  }

  async listProjects(actor: Actor) {
    const tenant = this.requireTenantId(actor.tenantId);
    if (!actor.profileId?.trim())
      this.fail(403, 'A signed-in profile is required.');
    return this.dataSource
      .getRepository(Project)
      .createQueryBuilder('job')
      .select(['job.id', 'job.name'])
      .where('job.appScope = :scope', { scope: 'nexus:' + tenant })
      .andWhere('job.deletedAt IS NULL')
      .andWhere('(job.owner = :profile OR :profile = ANY(job.members))', {
        profile: actor.profileId,
      })
      .orderBy('job.name', 'ASC')
      .getMany();
  }

  async authorize(p: Access, ownerOnly = false): Promise<Access> {
    const tenantId = this.requireTenantId(p.tenantId);
    const projectId = this.requireUuid(p.projectId, 'projectId');
    const job = await this.dataSource
      .getRepository(Project)
      .findOneBy({ id: projectId, appScope: 'nexus:' + tenantId });
    if (
      !p.profileId ||
      !job ||
      job.deletedAt ||
      (job.owner !== p.profileId &&
        (ownerOnly || !job.members.includes(p.profileId)))
    )
      this.fail(404, 'Project unavailable.');
    return {
      tenantId,
      projectId,
      profileId: p.profileId,
      canApprove: job.owner === p.profileId,
    };
  }

  async history(a: Access) {
    const rows = await this.dataSource.getRepository(ProjectJournal).find({
      where: {
        project: { id: a.projectId },
        appScope: 'nexus:' + a.tenantId,
      },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return rows.map(({ profileId, createdAt, content }) => ({
      profileId,
      createdAt,
      content,
    }));
  }
  async listPhotos(a: Access) {
    return withTenantRlsTransaction(this.dataSource, a.tenantId, async (m) =>
      (
        await this.photos(m).find({
          where: { tenantId: a.tenantId, projectId: a.projectId },
          order: { createdAt: 'DESC' },
        })
      ).map((row) => this.toPhotoDto(row))
    );
  }

  private async logEvent(
    m: TenantRlsTransactionManager,
    a: Access | undefined,
    content: string
  ) {
    if (!a) return;
    await (m as EntityManager).getRepository(ProjectJournal).save({
      project: { id: a.projectId },
      appScope: 'nexus:' + a.tenantId,
      profileId: a.profileId,
      content,
      updatedBy: a.profileId,
      updatedAt: new Date(),
    });
  }

  private async serialize(m: TenantRlsTransactionManager, a: Access) {
    await (m as EntityManager).query(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [a.projectId]
    );
  }

  async uploadDrawing(
    tenant: string,
    project: string,
    dto: DrawingRevisionDto,
    a: Access
  ) {
    const input = await this.validateDto(DrawingRevisionDto, dto);
    const bytes = Buffer.from(input.fileBase64, 'base64');
    if (
      !input.version.trim() ||
      bytes.length > MAX_PHOTO_BYTES ||
      !bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))
    )
      this.fail(400, 'Choose a PDF and a revision.');
    await this.scanPhoto(bytes, 'drawing.pdf');
    const { PDFDocument } = await import('pdf-lib');
    try {
      if (!(await PDFDocument.load(bytes)).getPageCount()) throw Error();
    } catch {
      this.fail(400, 'Drawing PDF could not be opened.');
    }
    const storageKey =
      tenant + '/' + project + '/drawings/' + crypto.randomUUID() + '.pdf';
    await registerProjectStorageWrite(
      this.dataSource,
      tenant,
      project,
      storageKey
    );
    return this.registerDrawing(
      tenant,
      project,
      {
        title: input.title.trim(),
        version: input.version.trim(),
        storageKey,
        sha256: sha256Hex(bytes),
      },
      a,
      bytes
    );
  }

  async createMilestone(
    tenantId: string,
    projectId: string,
    dto: CreateMilestoneDto,
    access?: Access
  ): Promise<ProjectMilestoneDto> {
    const tenant = this.requireTenantId(tenantId);
    const project = this.requireUuid(projectId, 'projectId');
    const input = await this.validateDto(CreateMilestoneDto, dto ?? {});
    const predecessors = [...(input.predecessorIds ?? [])];
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const repository = this.milestones(manager);
        if (predecessors.length > 0) {
          const siblings = await repository.find({
            where: { tenantId: tenant, projectId: project },
          });
          const knownIds = new Set(siblings.map((sibling) => sibling.id));
          for (const predecessorId of predecessors) {
            if (!knownIds.has(predecessorId)) {
              this.fail(
                400,
                'A predecessor milestone does not exist in this project.'
              );
            }
          }
        }
        const row = repository.create({
          tenantId: tenant,
          projectId: project,
          phase: input.phase.trim(),
          status: NexusMilestoneStatus.PLANNED,
          plannedStart: new Date(input.plannedStart),
          plannedEnd: new Date(input.plannedEnd),
          actualStart: null,
          actualEnd: null,
          progressPercent: 0,
          predecessorIds: predecessors,
          notes: null,
        });
        const saved = await repository.save(row);
        await this.logEvent(
          manager,
          access,
          'Milestone created · ' + saved.phase
        );
        return this.toMilestoneDto(saved);
      }
    );
  }

  async registerDrawing(
    tenantId: string,
    projectId: string,
    dto: RegisterDrawingDto,
    access?: Access,
    bytes?: Buffer
  ): Promise<DrawingManifestDto> {
    const tenant = this.requireTenantId(tenantId);
    const project = this.requireUuid(projectId, 'projectId');
    const input = await this.validateDto(RegisterDrawingDto, dto ?? {});
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        if (access && bytes) {
          await assertProjectStorageWritable(manager as EntityManager, project);
          const revisions = await this.drawings(manager).find({
            where: { tenantId: tenant, projectId: project },
          });
          if (
            revisions.some(
              (r) =>
                r.sha256 === input.sha256 ||
                (r.title.toLowerCase() === input.title.toLowerCase() &&
                  r.version.toLowerCase() === input.version.toLowerCase())
            )
          )
            this.fail(409, 'Drawing or revision already recorded.');
          await this.storePhotoBytes(input.storageKey, bytes);
        }
        const saved = await this.drawings(manager).save(
          this.drawings(manager).create({
            tenantId: tenant,
            projectId: project,
            title: input.title.trim(),
            version: input.version.trim(),
            storageKey: input.storageKey.trim(),
            sha256: input.sha256.toLowerCase(),
            coiStatus: 'unverified',
            coiExpiresAt: input.coiExpiresAt
              ? new Date(input.coiExpiresAt)
              : null,
          })
        );
        await this.logEvent(
          manager,
          access,
          'Drawing · ' +
            saved.title +
            ' · ' +
            saved.version +
            ' · SHA-256 ' +
            saved.sha256
        );
        return this.readDrawingManifest(manager, tenant, project);
      }
    );
  }

  async getMilestones(
    tenantId: string,
    projectId: string
  ): Promise<ProjectMilestoneDto[]> {
    const tenant = this.requireTenantId(tenantId);
    const project = this.requireUuid(projectId, 'projectId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const rows = await this.milestones(manager).find({
          where: { tenantId: tenant, projectId: project },
          order: { plannedStart: 'ASC' },
        });
        return rows.map((row) => this.toMilestoneDto(row));
      }
    );
  }

  async updateMilestone(
    tenantId: string,
    id: string,
    dto: UpdateMilestoneDto,
    access?: Access
  ): Promise<ProjectMilestoneDto> {
    const tenant = this.requireTenantId(tenantId);
    const milestoneId = this.requireUuid(id, 'milestoneId');
    const patch = await this.validateDto(UpdateMilestoneDto, dto ?? {});
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const repository = this.milestones(manager);
        const row = await repository.findOne({
          where: {
            tenantId: tenant,
            id: milestoneId,
            ...(access && { projectId: access.projectId }),
          },
          ...(access && { lock: { mode: 'pessimistic_write' as const } }),
        });
        if (!row) {
          this.fail(404, 'Milestone not found for this project and tenant.');
        }
        if (access && patch.revision !== row.updatedAt.toISOString())
          this.fail(409, 'Schedule changed. Reload before editing.');
        if (access)
          row.updatedAt = new Date(
            Math.max(Date.now(), row.updatedAt.getTime() + 1)
          );
        if (patch.status !== undefined) {
          row.status = patch.status;
        }
        if (patch.progressPercent !== undefined) {
          row.progressPercent = patch.progressPercent;
        }
        if (patch.actualStart !== undefined) {
          row.actualStart = new Date(patch.actualStart);
        }
        if (patch.actualEnd !== undefined) {
          row.actualEnd = new Date(patch.actualEnd);
        }
        if (patch.notes !== undefined) {
          row.notes = patch.notes || null;
        }
        if (
          patch.progressPercent !== undefined &&
          patch.progressPercent < 100 &&
          !patch.status &&
          (row.status === NexusMilestoneStatus.COMPLETED ||
            row.status === NexusMilestoneStatus.PLANNED)
        ) {
          row.status =
            patch.progressPercent === 0
              ? NexusMilestoneStatus.PLANNED
              : NexusMilestoneStatus.IN_PROGRESS;
          row.actualEnd = null;
        }
        if (row.progressPercent === 100) {
          row.status = NexusMilestoneStatus.COMPLETED;
          if (!row.actualEnd) {
            row.actualEnd = new Date();
          }
        }
        await repository.save(row);
        await this.logEvent(
          manager,
          access,
          'Schedule · ' +
            row.phase +
            ' · ' +
            row.progressPercent +
            '% · ' +
            row.status +
            ' · ' +
            row.predecessorIds.join(',')
        );
        return this.toMilestoneDto(row);
      }
    );
  }

  async setMilestonePredecessors(
    tenantId: string,
    id: string,
    predecessorIds: string[],
    access?: Access,
    revision?: string
  ): Promise<ProjectMilestoneDto> {
    const tenant = this.requireTenantId(tenantId);
    const milestoneId = this.requireUuid(id, 'milestoneId');
    const predecessors = Array.isArray(predecessorIds) ? predecessorIds : [];
    for (const predecessorId of predecessors) {
      this.requireUuid(predecessorId, 'predecessorId');
    }
    if (predecessors.includes(milestoneId)) {
      this.fail(400, 'A milestone cannot depend on itself.');
    }
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const repository = this.milestones(manager);
        const row = await repository.findOne({
          where: {
            tenantId: tenant,
            id: milestoneId,
            ...(access && { projectId: access.projectId }),
          },
          ...(access && { lock: { mode: 'pessimistic_write' as const } }),
        });
        if (!row) {
          this.fail(404, 'Milestone not found for this project and tenant.');
        }
        if (access && revision !== row.updatedAt.toISOString())
          this.fail(409, 'Schedule changed. Reload before editing.');
        if (access)
          row.updatedAt = new Date(
            Math.max(Date.now(), row.updatedAt.getTime() + 1)
          );
        const siblings = await repository.find({
          where: { tenantId: tenant, projectId: row.projectId },
        });
        const knownIds = new Set(siblings.map((sibling) => sibling.id));
        for (const predecessorId of predecessors) {
          if (!knownIds.has(predecessorId)) {
            this.fail(
              400,
              'A predecessor milestone does not exist in this project.'
            );
          }
        }
        const graph = new Map<string, string[]>();
        for (const sibling of siblings) {
          graph.set(
            sibling.id,
            sibling.id === milestoneId
              ? [...predecessors]
              : [...sibling.predecessorIds]
          );
        }
        if (this.hasCycle(graph)) {
          this.fail(400, 'Milestone dependencies must not form a cycle.');
        }
        row.predecessorIds = [...predecessors];
        await repository.save(row);
        await this.logEvent(
          manager,
          access,
          'Schedule · ' +
            row.phase +
            ' · ' +
            row.progressPercent +
            '% · ' +
            row.status +
            ' · ' +
            row.predecessorIds.join(',')
        );
        return this.toMilestoneDto(row);
      }
    );
  }

  async getDrawings(
    tenantId: string,
    projectId: string
  ): Promise<DrawingManifestDto> {
    const tenant = this.requireTenantId(tenantId);
    const project = this.requireUuid(projectId, 'projectId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        return this.readDrawingManifest(manager, tenant, project);
      }
    );
  }

  async uploadInspectionPhoto(
    tenantId: string,
    dto: InspectionPhotoUploadDto,
    access?: Access
  ): Promise<InspectionPhotoResponseDto> {
    const tenant = this.requireTenantId(tenantId);
    const upload = await this.validateDto(InspectionPhotoUploadDto, dto ?? {});
    const project = this.requireUuid(upload.projectId, 'projectId');
    const fileName = upload.fileName.trim();
    if (!fileName || fileName.length > 255 || /[\\/]/.test(fileName)) {
      this.fail(400, 'A safe file name is required.');
    }
    let bytes: Buffer;
    try {
      bytes = Buffer.from(upload.fileBase64, 'base64');
    } catch {
      this.fail(400, 'Photo bytes must be base64 encoded.');
    }
    if (bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) {
      this.fail(400, 'Photo bytes are empty or exceed the size limit.');
    }
    if (
      access &&
      !(
        (upload.mimeType === 'image/png' &&
          bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') ||
        (upload.mimeType === 'image/jpeg' &&
          bytes.subarray(0, 3).toString('hex') === 'ffd8ff')
      )
    )
      this.fail(400, 'Choose a JPEG or PNG inspection photo.');
    const scan = await this.scanPhoto(bytes, fileName);
    const digest = sha256Hex(bytes);
    const gps = extractExifGps(bytes);
    const storageKey = `${tenant}/${project}/${Date.now()}-${crypto.randomUUID()}-${fileName}`;
    await registerProjectStorageWrite(
      this.dataSource,
      tenant,
      project,
      storageKey
    );
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        await assertProjectStorageWritable(
          manager as unknown as import('typeorm').EntityManager,
          project
        );
        if (access) {
          if (
            await this.photos(manager).findOneBy({
              tenantId: tenant,
              projectId: project,
              sha256: digest,
            })
          )
            this.fail(409, 'Inspection photo already recorded.');
        }
        await this.storePhotoBytes(storageKey, bytes);
        const row = this.photos(manager).create({
          tenantId: tenant,
          projectId: project,
          fileName,
          storageKey,
          sha256: digest,
          gpsLatitude: gps?.latitude ?? null,
          gpsLongitude: gps?.longitude ?? null,
          antivirusStatus: scan,
          capturedAt: new Date(upload.capturedAt ?? new Date().toISOString()),
        });
        const saved = await this.photos(manager).save(row);
        await this.logEvent(
          manager,
          access,
          'Photo · ' + fileName + ' · SHA-256 ' + digest
        );
        return this.toPhotoDto(saved);
      }
    );
  }

  async assertDrawingStreamable(
    tenantId: string,
    drawingId: string
  ): Promise<{ storageKey: string; sha256: string }> {
    const tenant = this.requireTenantId(tenantId);
    const id = this.requireUuid(drawingId, 'drawingId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const row = await this.drawings(manager).findOne({
          where: { tenantId: tenant, id },
        });
        if (!row) {
          this.fail(404, 'Drawing not found for this project and tenant.');
        }
        try {
          assertCoiStreamable({
            coiStatus: row.coiStatus,
            coiExpiresAt: row.coiExpiresAt,
          });
        } catch (error) {
          this.fail(
            403,
            error instanceof Error
              ? error.message
              : 'Drawing is not streamable.'
          );
        }
        return { storageKey: row.storageKey, sha256: row.sha256 };
      }
    );
  }

  async recordInspectionPhoto(input: {
    tenantId: string;
    projectId: string;
    fileName: string;
    storageKey: string;
    sha256: string;
    gpsLatitude: number | null;
    gpsLongitude: number | null;
    antivirusStatus: string;
    capturedAt: string;
  }): Promise<InspectionPhotoResponseDto> {
    const tenant = this.requireTenantId(input?.tenantId);
    const project = this.requireUuid(input?.projectId, 'projectId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const row = this.photos(manager).create({
          tenantId: tenant,
          projectId: project,
          fileName: String(input.fileName),
          storageKey: String(input.storageKey),
          sha256: String(input.sha256),
          gpsLatitude: input.gpsLatitude,
          gpsLongitude: input.gpsLongitude,
          antivirusStatus: String(input.antivirusStatus || 'not_scanned'),
          capturedAt: new Date(input.capturedAt),
        });
        const saved = await this.photos(manager).save(row);
        return this.toPhotoDto(saved);
      }
    );
  }

  async submitChangeOrder(
    tenantId: string,
    dto: ChangeOrderSubmissionDto,
    access?: Access
  ): Promise<ChangeOrderResponseDto> {
    const tenant = this.requireTenantId(tenantId);
    const submission = await this.validateDto(
      ChangeOrderSubmissionDto,
      dto ?? {}
    );
    const project = this.requireUuid(submission.projectId, 'projectId');
    this.requireSignatures(submission.signatures);
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        if (access) {
          await this.serialize(manager, access);
          const images = submission.signatures.map((sig) => sig.signaturePng);
          if (
            images.length !== 2 ||
            new Set(images).size !== 2 ||
            submission.signatures.some((sig) => !sig.name.trim())
          )
            this.fail(400, 'Two distinct signatures are required.');
          const { PDFDocument } = await import('pdf-lib');
          const check = await PDFDocument.create();
          for (const image of images) {
            const bytes = Buffer.from(
              image.slice('data:image/png;base64,'.length),
              'base64'
            );
            if (
              bytes.length < 32 ||
              bytes.length > 1024 * 1024 ||
              bytes.readUInt32BE(16) > 4096 ||
              bytes.readUInt32BE(20) > 4096 ||
              'data:image/png;base64,' + bytes.toString('base64') !== image
            )
              this.fail(400, 'Invalid signature.');
            try {
              await check.embedPng(bytes);
            } catch {
              this.fail(400, 'Invalid signature image.');
            }
          }
          const reused = await this.changeOrders(manager)
            .createQueryBuilder('co')
            .where('co.tenantId = :tenant AND co.projectId = :project', {
              tenant,
              project,
            })
            .andWhere(
              "EXISTS (SELECT 1 FROM jsonb_array_elements(co.signatures) sig WHERE sig->>'signaturePng' IN (:...images))",
              { images }
            )
            .getExists();
          if (reused)
            this.fail(
              409,
              'Sign the new order again. Prior signatures cannot be reused.'
            );
          if (
            await this.changeOrders(manager).findOneBy({
              tenantId: tenant,
              projectId: project,
              title: submission.title.trim(),
              description: submission.description.trim(),
              amountCents: submission.amountCents,
            })
          )
            this.fail(409, 'Change order already recorded.');
        }
        const row = this.changeOrders(manager).create({
          tenantId: tenant,
          projectId: project,
          title: submission.title.trim(),
          description: submission.description.trim(),
          amountCents: submission.amountCents,
          status: NexusChangeOrderStatus.SUBMITTED,
          signatures: submission.signatures.map((signature) => ({
            name: signature.name.trim(),
            role: signature.role,
            signaturePng: signature.signaturePng,
            signedAt: signature.signedAt,
          })),
          documentKey: null,
        });
        const saved = await this.changeOrders(manager).save(row);
        await this.logEvent(
          manager,
          access,
          'Change order submitted · ' + saved.id + ' · ' + saved.title
        );
        this.logger.log(
          `Change order ${saved.id} submitted for project ${project}.`
        );
        return this.toChangeOrderDto(saved);
      }
    );
  }

  async transitionChangeOrder(
    tenantId: string,
    id: string,
    to: string,
    access?: Access
  ): Promise<ChangeOrderResponseDto> {
    const tenant = this.requireTenantId(tenantId);
    const orderId = this.requireUuid(id, 'changeOrderId');
    const target = String(to ?? '');
    const allowed = NEXUS_CHANGE_ORDER_TRANSITIONS;
    if (!Object.prototype.hasOwnProperty.call(allowed, target)) {
      this.fail(400, 'Unknown change order status.');
    }
    let documentProject: string | undefined;
    if (target === NexusChangeOrderStatus.APPROVED) {
      documentProject = await withTenantRlsTransaction(
        this.dataSource,
        tenant,
        async (manager) => {
          const row = await this.changeOrders(manager).findOne({
            where: {
              tenantId: tenant,
              id: orderId,
              ...(access && { projectId: access.projectId }),
            },
          });
          if (!row)
            this.fail(
              404,
              'Change order not found for this project and tenant.'
            );
          return row.projectId;
        }
      );
      await registerProjectStorageWrite(
        this.dataSource,
        tenant,
        documentProject,
        `${tenant}/${documentProject}/change-orders/${orderId}.pdf`
      );
    }
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const repository = this.changeOrders(manager);
        const row = await repository.findOne({
          ...(access && { lock: { mode: 'pessimistic_write' as const } }),
          where: {
            tenantId: tenant,
            id: orderId,
            ...(access && { projectId: access.projectId }),
          },
        });
        if (!row) {
          this.fail(404, 'Change order not found for this project and tenant.');
        }
        if (documentProject) {
          if (row.projectId !== documentProject)
            throw Error('PROJECT_STORAGE_SCOPE_CHANGED');
          await assertProjectStorageWritable(
            manager as unknown as import('typeorm').EntityManager,
            documentProject
          );
        }
        if (!allowed[row.status].includes(target)) {
          this.fail(
            409,
            `Cannot move a ${row.status} change order to ${target}.`
          );
        }
        row.status = target;
        await repository.save(row);
        if (target === NexusChangeOrderStatus.APPROVED) {
          const documentKey = await this.buildChangeOrderDocument(tenant, row);
          row.documentKey = documentKey;
          await repository.save(row);
        }
        await this.logEvent(
          manager,
          access,
          'Change order ' + target + ' · ' + row.id
        );
        return this.toChangeOrderDto(row);
      }
    );
  }

  async getChangeOrders(
    tenantId: string,
    projectId: string
  ): Promise<ChangeOrderResponseDto[]> {
    const tenant = this.requireTenantId(tenantId);
    const project = this.requireUuid(projectId, 'projectId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const rows = await this.changeOrders(manager).find({
          where: { tenantId: tenant, projectId: project },
          order: { createdAt: 'ASC' },
        });
        return rows.map((row) => this.toChangeOrderDto(row));
      }
    );
  }

  async getChangeOrder(
    tenantId: string,
    id: string
  ): Promise<NexusChangeOrder> {
    const tenant = this.requireTenantId(tenantId);
    const orderId = this.requireUuid(id, 'changeOrderId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const row = await this.changeOrders(manager).findOne({
          where: { tenantId: tenant, id: orderId },
        });
        if (!row) {
          this.fail(404, 'Change order not found for this project and tenant.');
        }
        return row;
      }
    );
  }

  async setChangeOrderDocument(
    tenantId: string,
    id: string,
    documentKey: string
  ): Promise<void> {
    const tenant = this.requireTenantId(tenantId);
    const orderId = this.requireUuid(id, 'changeOrderId');
    await withTenantRlsTransaction(this.dataSource, tenant, async (manager) => {
      const repository = this.changeOrders(manager);
      const row = await repository.findOne({
        where: { tenantId: tenant, id: orderId },
      });
      if (!row) {
        this.fail(404, 'Change order not found for this project and tenant.');
      }
      row.documentKey = String(documentKey);
      await repository.save(row);
    });
  }

  private async buildChangeOrderDocument(
    tenantId: string,
    row: NexusChangeOrder
  ): Promise<string> {
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const bold = await document.embedFont(StandardFonts.HelveticaBold);
    let page = document.addPage([612, 792]);
    const margin = 56;
    let cursor = 740;
    const line = (text: string, size = 11, gap = 18, useBold = false): void => {
      const face = useBold ? bold : font;
      let part = '';
      const draw = () => {
        if (cursor < margin + gap) {
          page = document.addPage([612, 792]);
          cursor = 740;
        }
        page.drawText(part, {
          x: margin,
          y: cursor,
          size,
          font: face,
          color: rgb(0.09, 0.11, 0.16),
        });
        cursor -= gap;
        part = '';
      };
      for (const char of text.replace(/\r/g, '').replace(/\t/g, ' ')) {
        if (char === '\n') {
          draw();
          continue;
        }
        if (face.widthOfTextAtSize(part + char, size) > 612 - margin * 2)
          draw();
        part += char;
      }
      if (part) draw();
    };
    line('CHANGE ORDER SUMMARY', 18, 30, true);
    line(`Document: ${row.id}`);
    line(`Project: ${row.projectId}`);
    line(`Tenant: ${tenantId}`);
    line(`Title: ${row.title}`, 12, 20, true);
    line(row.description);
    cursor -= 6;
    line(
      `Amount: $${(Number(row.amountCents) / 100).toFixed(2)}`,
      12,
      20,
      true
    );
    line(`Status: ${row.status}`, 12, 24, true);
    line('SIGNATURES', 14, 26, true);
    for (const signature of row.signatures) {
      if (cursor < margin + 105) {
        page = document.addPage([612, 792]);
        cursor = 740;
      }
      line(`${signature.role}: ${signature.name} (${signature.signedAt})`);
      try {
        const pngBytes = Buffer.from(
          signature.signaturePng.replace(/^data:image\/png;base64,/, ''),
          'base64'
        );
        if (pngBytes.length > 0 && pngBytes.length <= 1024 * 1024) {
          const image = await document.embedPng(pngBytes);
          const scale = Math.min(1, 180 / image.width, 60 / image.height);
          page.drawImage(image, {
            x: margin,
            y: cursor - image.height * scale,
            width: image.width * scale,
            height: image.height * scale,
          });
          cursor -= image.height * scale + 8;
        }
      } catch {
        line('(signature image unreadable; metadata retained above)');
      }
    }
    cursor -= 6;
    line(`Generated: ${new Date().toISOString()}`);
    line(`Reference: ${row.id}`);
    const pdf = Buffer.from(await document.save());
    const documentKey = `${tenantId}/${row.projectId}/change-orders/${row.id}.pdf`;
    const container = this.envelopeEncryption.encrypt(pdf, documentKey);
    const absolutePath = path.join(this.photoStoragePath, documentKey);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    const tempPath = `${absolutePath}.tmp-${process.pid}`;
    await fs.writeFile(tempPath, container, { mode: 0o600 });
    await fs.rename(tempPath, absolutePath);
    this.logger.log(`Sealed signed change order document for ${row.id}.`);
    return documentKey;
  }

  private async scanPhoto(bytes: Buffer, fileName: string): Promise<string> {
    try {
      const result = await this.virusScanner.scanFile(bytes, fileName);
      if (!result.isClean) {
        this.fail(400, 'Inspection photo was rejected by antivirus scan.');
      }
      return 'clean';
    } catch (error) {
      if (error instanceof RpcException) {
        throw error;
      }
      this.fail(
        503,
        error instanceof Error
          ? error.message
          : 'Antivirus scan is unavailable.'
      );
    }
  }

  private async storePhotoBytes(
    storageKey: string,
    bytes: Buffer
  ): Promise<void> {
    const container = this.envelopeEncryption.encrypt(bytes, storageKey);
    const absolutePath = path.join(this.photoStoragePath, storageKey);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    const tempPath = `${absolutePath}.tmp-${process.pid}`;
    await fs.writeFile(tempPath, container, { mode: 0o600 });
    await fs.rename(tempPath, absolutePath);
  }

  async getChangeOrderDocument(
    tenantId: string,
    id: string,
    access?: Access
  ): Promise<{
    fileName: string;
    mimeType: string;
    fileBase64: string;
    sha256: string;
  }> {
    const tenant = this.requireTenantId(tenantId);
    const orderId = this.requireUuid(id, 'changeOrderId');
    return withTenantRlsTransaction(
      this.dataSource,
      tenant,
      async (manager) => {
        const row = await this.changeOrders(manager).findOne({
          where: {
            tenantId: tenant,
            id: orderId,
            ...(access && { projectId: access.projectId }),
          },
        });
        if (!row) {
          this.fail(404, 'Change order not found for this project and tenant.');
        }
        if (!row.documentKey) {
          this.fail(
            409,
            'No signed document exists for this change order yet.'
          );
        }
        if (
          row.documentKey !==
          tenant + '/' + row.projectId + '/change-orders/' + row.id + '.pdf'
        )
          this.fail(503, 'Invalid document location.');
        const absolutePath = path.join(this.photoStoragePath, row.documentKey);
        let container: Buffer;
        try {
          container = await fs.readFile(absolutePath);
        } catch {
          this.fail(503, 'Signed change order document is unavailable.');
        }
        let pdf: Buffer;
        try {
          pdf = this.envelopeEncryption.decrypt(container);
          if (
            access &&
            new EnvelopeEncryptionService().readAssociatedData(container) !==
              row.documentKey
          )
            this.fail(503, 'Document context mismatch.');
        } catch {
          this.fail(
            503,
            'Signed change order document failed integrity check.'
          );
        }
        return {
          fileName: `change-order-${row.id}.pdf`,
          mimeType: 'application/pdf',
          fileBase64: pdf.toString('base64'),
          sha256: sha256Hex(pdf),
        };
      }
    );
  }

  private milestones(manager: TenantRlsTransactionManager) {
    return (manager as unknown as EntityManager).getRepository(NexusMilestone);
  }

  private async readDrawingManifest(
    manager: TenantRlsTransactionManager,
    tenant: string,
    project: string
  ): Promise<DrawingManifestDto> {
    const rows = await this.drawings(manager).find({
      where: { tenantId: tenant, projectId: project },
      order: { createdAt: 'ASC' },
    });
    const now = Date.now();
    return {
      projectId: project,
      drawings: rows.map((row) => ({
        id: row.id,
        title: row.title,
        version: row.version,
        storageKey: row.storageKey,
        sha256: row.sha256,
        coiStatus:
          row.coiStatus === 'valid' &&
          row.coiExpiresAt &&
          row.coiExpiresAt.getTime() <= now
            ? 'expired'
            : row.coiStatus,
      })),
    };
  }

  private drawings(manager: TenantRlsTransactionManager) {
    return (manager as unknown as EntityManager).getRepository(NexusDrawing);
  }

  private photos(manager: TenantRlsTransactionManager) {
    return (manager as unknown as EntityManager).getRepository(
      NexusInspectionPhoto
    );
  }

  private changeOrders(manager: TenantRlsTransactionManager) {
    return (manager as unknown as EntityManager).getRepository(
      NexusChangeOrder
    );
  }

  private toMilestoneDto(row: NexusMilestone): ProjectMilestoneDto {
    const now = Date.now();
    const plannedEnd = new Date(row.plannedEnd).getTime();
    const overdue =
      (row.status === NexusMilestoneStatus.PLANNED ||
        row.status === NexusMilestoneStatus.IN_PROGRESS) &&
      Number.isFinite(plannedEnd) &&
      plannedEnd < now;
    const delayDays = overdue ? Math.floor((now - plannedEnd) / 86400000) : 0;
    return {
      id: row.id,
      projectId: row.projectId,
      phase: row.phase,
      revision: row.updatedAt?.toISOString(),
      status: row.status as ProjectMilestoneDto['status'],
      plannedStart: new Date(row.plannedStart).toISOString(),
      plannedEnd: new Date(row.plannedEnd).toISOString(),
      ...(row.actualStart
        ? { actualStart: new Date(row.actualStart).toISOString() }
        : {}),
      ...(row.actualEnd
        ? { actualEnd: new Date(row.actualEnd).toISOString() }
        : {}),
      progressPercent: row.progressPercent,
      predecessorIds: [...row.predecessorIds],
      delayDays,
      delayed: overdue,
    };
  }

  private toPhotoDto(row: NexusInspectionPhoto): InspectionPhotoResponseDto {
    return {
      id: row.id,
      projectId: row.projectId,
      fileName: row.fileName,
      sha256: row.sha256,
      ...(row.gpsLatitude !== null && row.gpsLongitude !== null
        ? { gps: { latitude: row.gpsLatitude, longitude: row.gpsLongitude } }
        : {}),
      antivirusStatus: row.antivirusStatus,
      capturedAt: new Date(row.capturedAt).toISOString(),
    };
  }

  private toChangeOrderDto(row: NexusChangeOrder): ChangeOrderResponseDto {
    return {
      id: row.id,
      projectId: row.projectId,
      title: row.title,
      description: row.description,
      amountCents: Number(row.amountCents),
      status: row.status as ChangeOrderResponseDto['status'],
      signatures: row.signatures.map((signature) => ({ ...signature })),
      ...(row.documentKey ? { documentKey: row.documentKey } : {}),
    };
  }

  private hasCycle(graph: Map<string, string[]>): boolean {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (node: string): boolean => {
      if (visited.has(node)) {
        return false;
      }
      if (visiting.has(node)) {
        return true;
      }
      visiting.add(node);
      for (const next of graph.get(node) ?? []) {
        if (graph.has(next) && visit(next)) {
          return true;
        }
      }
      visiting.delete(node);
      visited.add(node);
      return false;
    };
    for (const node of graph.keys()) {
      if (visit(node)) {
        return true;
      }
    }
    return false;
  }

  private requireSignatures(
    signatures: ChangeOrderSubmissionDto['signatures']
  ): void {
    if (!Array.isArray(signatures) || signatures.length === 0) {
      this.fail(400, 'At least one signature is required.');
    }
    const roles = new Set(signatures.map((signature) => signature?.role));
    if (!roles.has('owner') || !roles.has('contractor')) {
      this.fail(400, 'Owner and contractor signatures are both required.');
    }
    for (const signature of signatures) {
      if (
        typeof signature?.signaturePng !== 'string' ||
        !signature.signaturePng.startsWith('data:image/png;base64,')
      ) {
        this.fail(400, 'Signatures must be PNG data URLs from the canvas.');
      }
    }
  }

  private requireTenantId(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) {
      this.fail(401, 'Tenant context is required.');
    }
    try {
      return sanitizeTenantId(value);
    } catch {
      this.fail(401, 'Tenant context is invalid.');
    }
  }

  private requireUuid(value: unknown, name: string): string {
    if (
      typeof value !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value
      )
    ) {
      this.fail(400, `A valid ${name} is required.`);
    }
    return value as string;
  }

  private async validateDto<T extends object>(
    type: new () => T,
    value: unknown
  ): Promise<T> {
    const instance = plainToInstance(type, value);
    const errors = await validate(instance, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      this.fail(400, 'Invalid Nexus payload.');
    }
    return instance;
  }

  private fail(
    status: 400 | 401 | 403 | 404 | 409 | 503,
    message: string
  ): never {
    throw new RpcException({ statusCode: status, message });
  }
}
