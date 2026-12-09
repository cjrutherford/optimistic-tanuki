import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  CreateAiChangeDto,
  ReviewAiChangeDto,
} from '@optimistic-tanuki/models';
import { Repository } from 'typeorm';
import { AiChange } from '../entities/ai-change.entity';
import { Project } from '../entities/project.entity';
import { AiChangeExecutor } from './ai-change.executor';
import {
  assertFound,
  assertProjectAccess,
} from '../common/project-access.util';

@Injectable()
export class AiChangeService {
  constructor(
    @Inject(getRepositoryToken(AiChange))
    private readonly repository: Repository<AiChange>,
    @Inject(getRepositoryToken(Project))
    private readonly projectRepository: Repository<Project>,
    private readonly executor: AiChangeExecutor
  ) {}

  /**
   * The same access check every other command on this service performs.
   *
   * These three handlers were written without one. Proposals carry the whole
   * payload of a pending change, so listing them without a check hands the
   * contents of somebody else's project to anyone who knows its id, and
   * reviewing without one lets a stranger settle a decision that is not
   * theirs to make.
   *
   * Absent requestingUserId means an internal caller, matching the convention
   * in project-access.util: every externally reachable route injects it.
   */
  private async assertCanReach(
    projectId: string,
    requestingUserId?: string,
    projects = this.projectRepository
  ): Promise<void> {
    if (!requestingUserId) return;
    const project = await projects.findOne({
      where: { id: projectId },
    });
    assertFound(project, `Project with id ${projectId} not found`);
    assertProjectAccess(project, requestingUserId);
  }

  async create(dto: CreateAiChangeDto, requestingUserId?: string) {
    if (!this.executor.canApply(dto.operation)) {
      // Refused at the door. A proposal naming something nobody can apply is
      // a row that can only ever be approved and then fail, which wastes a
      // reviewer's attention on a decision that cannot be carried out.
      throw new RpcException({
        statusCode: 400,
        message: `Operation ${dto.operation} cannot be proposed`,
      });
    }
    await this.assertCanReach(dto.projectId, requestingUserId);

    return this.repository.save(
      this.repository.create({
        ...dto,
        status: 'PENDING',
        applied: false,
      })
    );
  }

  async findAll(projectId: string, requestingUserId?: string) {
    await this.assertCanReach(projectId, requestingUserId);

    return this.repository.find({
      where: { projectId },
      order: { createdAt: 'DESC' },
    });
  }

  async review(
    dto: ReviewAiChangeDto,
    reviewedBy: string,
    requestingUserId?: string
  ) {
    return this.repository.manager.transaction(async (manager) => {
      const changes = manager.getRepository(AiChange);
      const change = await changes.findOne({ where: { id: dto.id } });
      if (!change) {
        throw new RpcException({
          statusCode: 404,
          message: `AI change ${dto.id} was not found`,
        });
      }
      await this.assertCanReach(
        change.projectId,
        requestingUserId,
        manager.getRepository(Project)
      );

      const decision = {
        status: dto.status,
        reviewedBy,
        reviewNote: dto.reviewNote,
      };
      const claimed = await changes.update(
        { id: change.id, status: 'PENDING' },
        decision
      );
      if (claimed.affected !== 1) {
        throw new RpcException({
          statusCode: 409,
          message: `AI change ${dto.id} has already been reviewed`,
        });
      }
      Object.assign(change, decision);
      if (dto.status !== 'APPROVED') return change;

      const result = await this.executor.applyInTransaction(
        manager,
        change.operation,
        change.payload,
        change.projectId,
        reviewedBy
      );
      change.applied = result.applied;
      change.appliedEntityId = result.entityId;
      change.applyError = result.error;
      return changes.save(change);
    });
  }
}
