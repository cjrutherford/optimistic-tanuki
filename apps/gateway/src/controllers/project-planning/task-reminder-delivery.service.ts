import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import type { AppRegistry } from '@optimistic-tanuki/app-registry-backend';
import {
  AuthCommands,
  ServiceTokens,
  TaskCommands,
} from '@optimistic-tanuki/constants';
import {
  EmailService,
  renderDomainEmailTemplate,
} from '@optimistic-tanuki/email';
import { GATEWAY_APP_REGISTRY } from '../registry/registry.controller';

interface ClaimedReminder {
  id: string;
  leaseId: string;
  taskId: string;
  projectId: string;
  requestingUserId: string;
  userId: string;
}

@Injectable()
export class TaskReminderDeliveryService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(TaskReminderDeliveryService.name);
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;

  constructor(
    @Optional()
    @Inject(ServiceTokens.PROJECT_PLANNING_SERVICE)
    private readonly projects?: ClientProxy,
    @Optional()
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly accounts?: ClientProxy,
    @Optional()
    @Inject(GATEWAY_APP_REGISTRY)
    private readonly registry?: AppRegistry,
    @Optional() private readonly email?: EmailService
  ) {}

  onModuleInit(): void {
    if (!this.projects || !this.accounts || !this.email || !this.forgeUrl())
      return;
    this.timer = setInterval(() => void this.deliverDue(), 30_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private forgeUrl(): string | undefined {
    return this.registry?.apps?.find(({ appId }) => appId === 'forgeofwill')
      ?.uiBaseUrl;
  }

  private async deliverDue(): Promise<void> {
    if (this.busy || !this.projects) return;
    this.busy = true;
    try {
      for (let index = 0; index < 10; index++) {
        const reminder = await firstValueFrom(
          this.projects
            .send<ClaimedReminder | null>({ cmd: 'taskReminder.claim' }, {})
            .pipe(timeout(5_000))
        );
        if (!reminder) break;

        let delivered = false;
        try {
          delivered = await this.deliver(reminder);
        } catch {
          this.logger.warn('Forge task reminder delivery failed.');
        }
        await firstValueFrom(
          this.projects
            .send(
              { cmd: 'taskReminder.finish' },
              {
                id: reminder.id,
                leaseId: reminder.leaseId,
                delivered,
              }
            )
            .pipe(timeout(5_000))
        );
      }
    } catch {
      this.logger.warn('Forge task reminder queue is unavailable.');
    } finally {
      this.busy = false;
    }
  }

  private async deliver(reminder: ClaimedReminder): Promise<boolean> {
    const origin = this.forgeUrl();
    if (!origin || !this.email || !this.accounts || !this.projects)
      return false;
    const users = await firstValueFrom(
      this.accounts
        .send<{ id: string; email: string }[]>(
          { cmd: AuthCommands.GetUsersByIds },
          { userIds: [reminder.userId] }
        )
        .pipe(timeout(5_000))
    );
    const recipient = users.find(({ id }) => id === reminder.userId);
    if (!recipient?.email) return true;

    const task = await firstValueFrom(
      this.projects
        .send<{
          status: string;
          deletedAt?: string;
          project?: { id: string; deletedAt?: string };
        } | null>(
          { cmd: TaskCommands.FIND_ONE },
          {
            id: reminder.taskId,
            requestingUserId: reminder.requestingUserId,
          }
        )
        .pipe(timeout(5_000))
    );
    if (
      !task ||
      task.deletedAt ||
      task.project?.id !== reminder.projectId ||
      task.project?.deletedAt ||
      task.status === 'DONE' ||
      task.status === 'ARCHIVED'
    )
      return true;

    const link = new URL('/projects', origin);
    link.searchParams.set('project', reminder.projectId);
    link.searchParams.set('task', reminder.taskId);
    const subject = 'Your Forge of Will task reminder';
    const template = renderDomainEmailTemplate({
      domain: origin,
      appName: 'Forge of Will',
      heading: subject,
      body: ['You asked for a reminder to pick up a task.'],
      action: { label: 'Open your task', url: link.toString() },
    });
    return (
      await this.email.sendEmail({
        to: recipient.email,
        sensitive: true,
        subject,
        text: template.text,
        html: template.html,
      })
    ).success;
  }
}
