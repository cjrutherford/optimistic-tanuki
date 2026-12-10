import { Injectable, Logger } from '@nestjs/common';
import { TaskService } from '../task/task.service';
import { RiskService } from '../risk/risk.service';
import { ChangeService } from '../change/change.service';
import { ProjectJournalService } from '../project-journal/project-journal.service';
import { TaskNoteService } from '../task-note/task-note.service';
import { ProjectService } from '../project/project.service';

import { EntityManager } from 'typeorm';
import { Task } from '../entities/task.entity';
import { TaskTag } from '../entities/task-tag.entity';
import { Project } from '../entities/project.entity';
import { Risk } from '../entities/risk.entity';
import { Change } from '../entities/change.entity';
import { ProjectJournal } from '../entities/project-journal.entity';
import { TaskNote } from '../entities/task-note.entity';

/**
 * Performs a change a human has approved.
 *
 * Until this existed, approving an AI change set a status and stopped. Nothing
 * anywhere read an approved row and did what it described, so the entire
 * proposal flow was a table that recorded intentions nobody acted on.
 *
 * Two rules hold the safety story together.
 *
 * Only operations on this list can run. `operation` is a free string on the
 * row, and the row is written from a request, so without an allowlist an
 * approved change could name any command the service exposes. Deleting a
 * project is not something a proposal should be able to become.
 *
 * The payload's project is forced to the project the change was filed
 * against. A proposal approved on one project must not be able to write to
 * another, whatever its payload says, and the reviewer approved what they were
 * shown rather than a project id buried in it.
 */

export type ApplicableOperation =
  | 'task.create'
  | 'task.update'
  | 'risk.create'
  | 'risk.update'
  | 'change.create'
  | 'change.update'
  | 'projectJournal.create'
  | 'projectJournal.update'
  | 'taskNote.create'
  | 'taskNote.update'
  | 'project.update';

export const APPLICABLE_OPERATIONS: ApplicableOperation[] = [
  'task.create',
  'task.update',
  'risk.create',
  'risk.update',
  'change.create',
  'change.update',
  'projectJournal.create',
  'projectJournal.update',
  'taskNote.create',
  'taskNote.update',
  'project.update',
];

/**
 * Fields an approved change may never set on a project.
 *
 * requireHumanApproval is the gate itself. A proposal able to turn it off
 * would be one approval away from removing the need for any further approval,
 * which is the whole protection undone by using it once. Ownership is the same
 * shape of problem one step removed.
 */
const NEVER_FROM_A_PROPOSAL = ['requireHumanApproval', 'owner', 'createdBy'];

export interface ApplyResult {
  applied: boolean;
  /** What was created or changed, so the row records more than a status. */
  entityId?: string;
  error?: string;
}

class ApprovalApplyFailed extends Error {
  constructor(readonly result: ApplyResult) {
    super(result.error);
  }
}

@Injectable()
export class AiChangeExecutor {
  private readonly logger = new Logger(AiChangeExecutor.name);

  constructor(
    private readonly tasks: TaskService,
    private readonly risks: RiskService,
    private readonly changes: ChangeService,
    private readonly journals: ProjectJournalService,
    private readonly taskNotes: TaskNoteService,
    private readonly projects: ProjectService
  ) {}

  canApply(operation: string): operation is ApplicableOperation {
    return (APPLICABLE_OPERATIONS as string[]).includes(operation);
  }

  async applyInTransaction(
    manager: EntityManager,
    operation: string,
    payload: Record<string, unknown>,
    projectId: string,
    approvedBy: string
  ): Promise<ApplyResult> {
    try {
      // A savepoint rolls back an unsuccessful proposal while still letting
      // the outer transaction record the approval and its failure.
      return await manager.transaction(async (savepoint) => {
        const project = savepoint.getRepository(Project);
        const task = savepoint.getRepository(Task);
        const executor = new AiChangeExecutor(
          new TaskService(task, project, savepoint.getRepository(TaskTag)),
          new RiskService(savepoint.getRepository(Risk), project),
          new ChangeService(savepoint.getRepository(Change), project),
          new ProjectJournalService(
            savepoint.getRepository(ProjectJournal),
            project
          ),
          new TaskNoteService(savepoint.getRepository(TaskNote), task, project),
          new ProjectService(project)
        );
        const result = await executor.apply(
          operation,
          payload,
          projectId,
          approvedBy
        );
        if (!result.applied) throw new ApprovalApplyFailed(result);
        return result;
      });
    } catch (error) {
      if (error instanceof ApprovalApplyFailed) return error.result;
      throw error;
    }
  }

  async apply(
    operation: string,
    payload: Record<string, unknown>,
    projectId: string,
    approvedBy: string
  ): Promise<ApplyResult> {
    if (!this.canApply(operation)) {
      // Refused rather than attempted. An operation nobody allowed is a
      // defect somewhere upstream, and running it would be the wrong way to
      // find that out.
      return {
        applied: false,
        error: `Operation ${operation} is not one this can apply`,
      };
    }

    // The reviewer approved a change filed against this project. Whatever the
    // payload says about which project it belongs to, this is the answer.
    const scoped = this.withOwner({ ...payload, projectId }, approvedBy);

    try {
      const created = await this.dispatch(
        operation,
        scoped,
        projectId,
        approvedBy
      );
      return { applied: true, entityId: (created as { id?: string })?.id };
    } catch (error) {
      this.logger.warn(
        `Approved change ${operation} failed to apply: ${
          (error as Error).message
        }`
      );
      return { applied: false, error: (error as Error).message };
    }
  }

  /**
   * Fills in who is responsible, from the person who approved it.
   *
   * These services need an owner and will not save without one: a risk takes
   * riskOwner and uses it as createdBy, a journal entry and a note take
   * profileId, a change takes requestor. A proposal is written by a model and
   * carries none of them, so without this every approval of those three ends
   * in a not-null violation, which is the exact shape of failure this flow was
   * built to avoid: approved, and then nothing on the board.
   *
   * The approver is the right answer rather than the proposer. They are the
   * one taking responsibility for it happening.
   */
  private withOwner(
    payload: Record<string, unknown>,
    approvedBy: string
  ): Record<string, unknown> {
    return {
      ...payload,
      riskOwner: payload.riskOwner ?? approvedBy,
      profileId: payload.profileId ?? approvedBy,
      requestor: payload.requestor ?? approvedBy,
      createdBy: payload.createdBy ?? approvedBy,
    };
  }

  /** update takes the id separately, unlike the create methods. */
  private idAnd(
    payload: Record<string, unknown>,
    operation: string
  ): { id: string; rest: Record<string, unknown> } {
    const { id, ...rest } = payload as { id?: string };
    if (!id) throw new Error(`${operation} needs the id of what to change`);
    return { id, rest };
  }

  private async dispatch(
    operation: ApplicableOperation,
    payload: Record<string, unknown>,
    projectId: string,
    approvedBy: string
  ): Promise<unknown> {
    switch (operation) {
      case 'task.create':
        return await this.tasks.create(payload as never, approvedBy);
      case 'task.update': {
        const { id, rest } = this.idAnd(payload, 'task.update');
        return await this.tasks.update(
          id,
          rest as never,
          approvedBy,
          projectId
        );
      }
      case 'risk.create':
        return await this.risks.create(payload as never, approvedBy);
      case 'risk.update': {
        const { id, rest } = this.idAnd(payload, 'risk.update');
        return await this.risks.update(
          id,
          rest as never,
          approvedBy,
          projectId
        );
      }
      case 'change.create':
        return await this.changes.create(payload as never, approvedBy);
      case 'change.update': {
        const { id, rest } = this.idAnd(payload, 'change.update');
        return await this.changes.update(
          id,
          rest as never,
          approvedBy,
          projectId
        );
      }
      case 'projectJournal.create':
        return await this.journals.create(payload as never, approvedBy);
      case 'projectJournal.update': {
        const { id, rest } = this.idAnd(payload, 'projectJournal.update');
        return await this.journals.update(
          id,
          rest as never,
          approvedBy,
          projectId
        );
      }
      case 'taskNote.create':
        return await this.taskNotes.create(
          payload as never,
          approvedBy,
          projectId
        );
      case 'taskNote.update': {
        const { id, rest } = this.idAnd(payload, 'taskNote.update');
        return await this.taskNotes.update(
          id,
          rest as never,
          approvedBy,
          projectId
        );
      }
      case 'project.update': {
        // The project being changed is the one the change was filed against,
        // and the fields that protect the gate are stripped before it runs.
        const { projectId: _ignored, ...rest } = payload;
        for (const field of NEVER_FROM_A_PROPOSAL) delete rest[field];
        return await this.projects.update(projectId, rest as never, approvedBy);
      }
    }
  }
}
