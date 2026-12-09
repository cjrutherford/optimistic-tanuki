import { AuthCommands, TaskCommands } from '@optimistic-tanuki/constants';
import { of } from 'rxjs';
import { TaskReminderDeliveryService } from './task-reminder-delivery.service';

describe('Forge task reminder delivery', () => {
  afterEach(() => jest.useRealTimers());

  it.each(['TODO', 'DONE'])(
    'checks the current task before sending a %s reminder',
    async (status) => {
      jest.useFakeTimers();
      const reminder = {
        id: 'reminder-1',
        leaseId: 'lease-1',
        projectId: 'project-1',
        taskId: 'task-1',
        requestingUserId: 'profile-1',
        userId: 'user-1',
      };
      const claims = [reminder, null];
      const projects = {
        send: jest.fn(({ cmd }: { cmd: string }) => {
          switch (cmd) {
            case 'taskReminder.claim':
              return of(claims.shift());
            case TaskCommands.FIND_ONE:
              return of({ status, project: { id: reminder.projectId } });
            default:
              return of(true);
          }
        }),
      };
      const accounts = {
        send: jest.fn(() =>
          of([{ id: reminder.userId, email: 'current@example.test' }])
        ),
      };
      const email = { sendEmail: jest.fn(async () => ({ success: true })) };
      const worker = new TaskReminderDeliveryService(
        projects as never,
        accounts as never,
        {
          apps: [
            { appId: 'forgeofwill', uiBaseUrl: 'https://forge.example.test' },
          ],
        } as never,
        email as never
      );

      try {
        worker.onModuleInit();
        await jest.advanceTimersByTimeAsync(30_000);
        expect(accounts.send).toHaveBeenCalledWith(
          { cmd: AuthCommands.GetUsersByIds },
          { userIds: [reminder.userId] }
        );
        expect(projects.send).toHaveBeenCalledWith(
          { cmd: TaskCommands.FIND_ONE },
          { id: reminder.taskId, requestingUserId: reminder.requestingUserId }
        );
        if (status === 'TODO') {
          expect(email.sendEmail).toHaveBeenCalledWith(
            expect.objectContaining({
              to: 'current@example.test',
              text: expect.stringContaining(
                '/projects?project=project-1&task=task-1'
              ),
            })
          );
        } else {
          expect(email.sendEmail).not.toHaveBeenCalled();
        }
        expect(projects.send).toHaveBeenCalledWith(
          { cmd: 'taskReminder.finish' },
          {
            id: reminder.id,
            leaseId: reminder.leaseId,
            delivered: true,
          }
        );
      } finally {
        worker.onModuleDestroy();
      }
    }
  );
});
