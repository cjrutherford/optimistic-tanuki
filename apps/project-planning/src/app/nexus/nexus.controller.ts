import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  NEXUS_LIST_PROJECTS,
  NEXUS_HISTORY,
  NEXUS_TRANSITION,
  NEXUS_GET_PHOTOS,
  NEXUS_CREATE_MILESTONE,
  NEXUS_GET_CHANGE_ORDERS,
  NEXUS_GET_CHANGE_ORDER_DOCUMENT,
  NEXUS_GET_DRAWINGS,
  NEXUS_GET_MILESTONES,
  NEXUS_REGISTER_DRAWING,
  NEXUS_SUBMIT_CHANGE_ORDER,
  NEXUS_UPDATE_MILESTONE,
  NEXUS_UPLOAD_INSPECTION_PHOTO,
} from '@optimistic-tanuki/constants';
import {
  ChangeOrderSubmissionDto,
  CreateMilestoneDto,
  InspectionPhotoUploadDto,
  DrawingRevisionDto,
  UpdateMilestoneDto,
} from '@optimistic-tanuki/models';
import { NexusService } from './nexus.service';

type Actor = { tenantId: string; profileId: string };
type Job = Actor & { projectId: string };
@Controller()
export class NexusController {
  constructor(private readonly nexusService: NexusService) {}

  private summary(
    order: import('@optimistic-tanuki/models').ChangeOrderResponseDto,
    canApprove = false
  ) {
    const { documentKey, ...fields } = order;
    return {
      ...fields,
      canApprove,
      hasDocument: !!documentKey,
      signatures: order.signatures.map(({ name, role, signedAt }) => ({
        name,
        role,
        signedAt,
      })),
    };
  }
  @MessagePattern(NEXUS_LIST_PROJECTS)
  list(@Payload() actor: Actor) {
    return this.nexusService.listProjects(actor);
  }
  @MessagePattern(NEXUS_HISTORY)
  async history(@Payload() p: Job) {
    return this.nexusService.history(await this.nexusService.authorize(p));
  }
  @MessagePattern(NEXUS_GET_PHOTOS)
  async photos(@Payload() p: Job) {
    return this.nexusService.listPhotos(await this.nexusService.authorize(p));
  }
  @MessagePattern(NEXUS_GET_MILESTONES)
  async getMilestones(@Payload() p: Job) {
    await this.nexusService.authorize(p);
    return this.nexusService.getMilestones(p.tenantId, p.projectId);
  }
  @MessagePattern(NEXUS_GET_DRAWINGS)
  async getDrawings(@Payload() p: Job) {
    await this.nexusService.authorize(p);
    return this.nexusService.getDrawings(p.tenantId, p.projectId);
  }
  @MessagePattern(NEXUS_GET_CHANGE_ORDERS)
  async getChangeOrders(@Payload() p: Job) {
    const access = await this.nexusService.authorize(p);
    return (
      await this.nexusService.getChangeOrders(p.tenantId, p.projectId)
    ).map((order) => this.summary(order, access.canApprove));
  }
  @MessagePattern(NEXUS_CREATE_MILESTONE)
  async createMilestone(@Payload() p: Job & CreateMilestoneDto) {
    const access = await this.nexusService.authorize(p);
    const { tenantId, profileId, projectId, ...body } = p;
    return this.nexusService.createMilestone(tenantId, projectId, body, access);
  }
  @MessagePattern(NEXUS_REGISTER_DRAWING)
  async uploadDrawing(@Payload() p: Job & DrawingRevisionDto) {
    const access = await this.nexusService.authorize(p);
    const { tenantId, profileId, projectId, ...body } = p;
    return this.nexusService.uploadDrawing(tenantId, projectId, body, access);
  }
  @MessagePattern(NEXUS_SUBMIT_CHANGE_ORDER)
  async submitChangeOrder(@Payload() p: Job & ChangeOrderSubmissionDto) {
    const access = await this.nexusService.authorize(p);
    const { tenantId, profileId, projectId, ...body } = p;
    return this.summary(
      await this.nexusService.submitChangeOrder(
        tenantId,
        { ...body, projectId },
        access
      ),
      access.canApprove
    );
  }
  @MessagePattern(NEXUS_UPLOAD_INSPECTION_PHOTO)
  async uploadInspectionPhoto(@Payload() p: Job & InspectionPhotoUploadDto) {
    const access = await this.nexusService.authorize(p);
    const { tenantId, profileId, projectId, ...body } = p;
    return this.nexusService.uploadInspectionPhoto(
      tenantId,
      { ...body, projectId },
      access
    );
  }

  @MessagePattern(NEXUS_UPDATE_MILESTONE)
  async updateMilestone(
    @Payload()
    p: Job & UpdateMilestoneDto & { id: string; predecessorIds?: string[] }
  ) {
    const access = await this.nexusService.authorize(p);
    const { tenantId, profileId, projectId, id, predecessorIds, ...patch } = p;
    if (predecessorIds !== undefined)
      return this.nexusService.setMilestonePredecessors(
        tenantId,
        id,
        predecessorIds,
        access,
        patch.revision
      );
    return this.nexusService.updateMilestone(tenantId, id, patch, access);
  }
  @MessagePattern(NEXUS_TRANSITION)
  async transition(@Payload() p: Job & { id: string; transition: string }) {
    const access = await this.nexusService.authorize(p, true);
    return this.summary(
      await this.nexusService.transitionChangeOrder(
        p.tenantId,
        p.id,
        p.transition,
        access
      ),
      access.canApprove
    );
  }
  @MessagePattern(NEXUS_GET_CHANGE_ORDER_DOCUMENT)
  async document(@Payload() p: Job & { id: string }) {
    return this.nexusService.getChangeOrderDocument(
      p.tenantId,
      p.id,
      await this.nexusService.authorize(p)
    );
  }
}
