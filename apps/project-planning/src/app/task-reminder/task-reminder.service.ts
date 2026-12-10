import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { RpcException } from '@nestjs/microservices';
import { TaskStatus } from '@optimistic-tanuki/models';
import { Task } from '../entities/task.entity';
import { TaskReminder } from '../entities/task-reminder.entity';
import { hasProjectAccess } from '../common/project-access.util';

export type ReminderInput = {
  taskId: string;
  requestingUserId: string;
  userId: string;
  remindAt?: string;
};
export type ReminderCompletion = {
  id: string;
  leaseId: string;
  delivered: boolean;
};
const leaseMs = 5 * 60 * 1000;
const invalid = (message: string) =>
  new RpcException({ statusCode: 400, message });

@Injectable()
export class TaskReminderService {
  constructor(
    @Inject(getRepositoryToken(TaskReminder))
    private readonly reminders: Repository<TaskReminder>,
    @Inject(getRepositoryToken(Task)) private readonly tasks: Repository<Task>,
    @Inject('PROJECT_PLANNING_CONNECTION')
    private readonly dataSource: DataSource
  ) {}

  private async accessibleTask(
    input: Pick<ReminderInput, 'taskId' | 'requestingUserId'>,
    tasks = this.tasks
  ) {
    const task = await tasks.findOne({
      where: { id: input.taskId },
      relations: ['project'],
    });
    if (!task || task.deletedAt || !task.project || task.project.deletedAt)
      return null;
    return hasProjectAccess(task.project, input.requestingUserId) ? task : null;
  }

  async get(input: ReminderInput) {
    if (!(await this.accessibleTask(input))) return null;
    const reminder = await this.reminders.findOne({
      where: { taskId: input.taskId, userId: input.userId },
    });
    return reminder ? this.publicReminder(reminder) : null;
  }

  async schedule(input: ReminderInput) {
    if (!input.remindAt || Number.isNaN(Date.parse(input.remindAt)))
      throw invalid('A valid remindAt date is required');
    const remindAt = new Date(input.remindAt);
    if (remindAt <= new Date())
      throw invalid('Reminder time must be in the future');
    return this.dataSource.transaction(async (manager) => {
      await this.lockKey(manager, input);
      const task = await this.accessibleTask(
        input,
        manager.getRepository(Task)
      );
      if (!task)
        throw new RpcException({
          statusCode: 403,
          message: 'Task unavailable',
        });
      if (
        task.status === TaskStatus.DONE ||
        task.status === TaskStatus.ARCHIVED
      )
        throw invalid('Cannot remind for a closed task');
      const repo = manager.getRepository(TaskReminder);
      const current = await repo.findOne({
        where: { taskId: task.id, userId: input.userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        current?.leaseId &&
        current.leaseExpiresAt &&
        current.leaseExpiresAt > new Date()
      )
        throw invalid('Reminder is currently claimed');
      const reminder = repo.create({
        id: current?.id,
        taskId: task.id,
        projectId: task.project.id,
        requestingUserId: input.requestingUserId,
        userId: input.userId,
        remindAt,
        leaseId: null,
        leaseExpiresAt: null,
      });
      return this.publicReminder(await repo.save(reminder));
    });
  }

  async cancel(input: ReminderInput) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockKey(manager, input);
      const repo = manager.getRepository(TaskReminder);
      const current = await repo.findOne({
        where: { taskId: input.taskId, userId: input.userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!current) return true;
      if (
        current.leaseId &&
        current.leaseExpiresAt &&
        current.leaseExpiresAt > new Date()
      )
        throw invalid('Reminder is currently claimed');
      await repo.delete(current.id);
      return true;
    });
  }

  async claim() {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(TaskReminder);
      for (let index = 0; index < 20; index++) {
        const now = new Date();
        const row = await repo
          .createQueryBuilder('r')
          .setLock('pessimistic_write')
          .setOnLocked('skip_locked')
          .where('r.remindAt <= :now', { now })
          .andWhere('(r.leaseExpiresAt IS NULL OR r.leaseExpiresAt <= :now)', {
            now,
          })
          .orderBy('r.remindAt', 'ASC')
          .getOne();
        if (!row) return null;
        row.leaseId = randomUUID();
        row.leaseExpiresAt = new Date(now.getTime() + leaseMs);
        await repo.save(row);
        const task = await this.accessibleTask(
          row,
          manager.getRepository(Task)
        );
        if (
          !task ||
          task.project.id !== row.projectId ||
          task.status === TaskStatus.DONE ||
          task.status === TaskStatus.ARCHIVED
        ) {
          await repo.delete(row.id);
          continue;
        }
        return {
          id: row.id,
          leaseId: row.leaseId,
          taskId: row.taskId,
          projectId: row.projectId,
          requestingUserId: row.requestingUserId,
          userId: row.userId,
        };
      }
      return null;
    });
  }

  async finish(input: ReminderCompletion) {
    const where = { id: input.id, leaseId: input.leaseId };
    if (input.delivered)
      return (await this.reminders.delete(where)).affected === 1;
    // Back off while allowing the user to cancel or reschedule a failed delivery.
    const result = await this.reminders.update(where, {
      leaseId: null,
      leaseExpiresAt: new Date(Date.now() + leaseMs),
    });
    return result.affected === 1;
  }

  private async lockKey(manager: EntityManager, input: ReminderInput) {
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`${input.taskId}:${input.userId}`]
    );
  }

  private publicReminder(row: TaskReminder) {
    return {
      id: row.id,
      taskId: row.taskId,
      projectId: row.projectId,
      remindAt: row.remindAt,
    };
  }
}
