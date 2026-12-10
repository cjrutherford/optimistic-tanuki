import { DatePipe, formatDate } from '@angular/common';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { HttpClient } from '@angular/common/http';
import {
  Component,
  effect,
  inject,
  input,
  signal,
  LOCALE_ID,
} from '@angular/core';
import {
  ButtonComponent,
  ErrorStateComponent,
  LoadingStateComponent,
} from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

interface TaskReminder {
  remindAt: string;
}

@Component({
  selector: 'app-task-reminder',
  imports: [
    ButtonComponent,
    DatePipe,
    ErrorStateComponent,
    FormsModule,
    LoadingStateComponent,
    TextInputComponent,
  ],
  template: `
    <section>
      <h4>Task reminder</h4>
      @if (loading()) {
      <otui-loading-state headline="Loading reminder"></otui-loading-state>
      } @else {
      <p>
        @if (reminder(); as saved) { Email scheduled for
        {{ saved.remindAt | date : 'medium' }}. }
      </p>
      @if (error()) {
      <otui-error-state [headline]="error()"></otui-error-state>
      }
      <lib-text-input
        type="datetime-local"
        label="Remind me at (local time)"
        [ngModel]="localTime()"
        (ngModelChange)="localTime.set($event)"
      ></lib-text-input>
      <otui-button [disabled]="busy() || !localTime()" (action)="schedule()">
        {{ reminder() ? 'Reschedule email' : 'Email me a reminder' }}
      </otui-button>
      @if (reminder()) {
      <otui-button [disabled]="busy()" (action)="cancel()"
        >Cancel reminder</otui-button
      >
      } }
    </section>
  `,
})
export class TaskReminderComponent {
  private readonly http = inject(HttpClient);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly locale = inject(LOCALE_ID);
  readonly taskId = input.required<string>();
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly localTime = signal('');
  readonly reminder = signal<TaskReminder | null>(null);

  constructor() {
    effect((onCleanup) => {
      const taskId = this.taskId();
      this.loading.set(true);
      this.error.set('');
      this.localTime.set('');
      this.reminder.set(null);
      this.busy.set(false);
      const subscription = this.http
        .get<TaskReminder | null>(this.url(taskId))
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: (reminder) => this.reminder.set(reminder),
          error: () => this.error.set('The reminder could not be loaded.'),
        });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  schedule(): void {
    if (this.busy()) return;
    const time = new Date(this.localTime());
    if (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now()) {
      this.error.set('Choose a date and time in the future.');
      return;
    }
    const taskId = this.taskId();
    this.busy.set(true);
    this.error.set('');
    this.http
      .post<TaskReminder | null>(this.url(taskId), {
        remindAt: time.toISOString(),
      })
      .pipe(
        finalize(() => {
          if (taskId === this.taskId()) this.busy.set(false);
        })
      )
      .subscribe({
        next: (reminder) => {
          if (taskId !== this.taskId()) return;
          if (reminder) {
            this.reminder.set(reminder);
            void this.announcer.announce(
              `Email scheduled for ${formatDate(
                reminder.remindAt,
                'medium',
                this.locale
              )}.`
            );
          } else this.error.set('The reminder could not be saved.');
        },
        error: () => {
          if (taskId === this.taskId())
            this.error.set('The reminder could not be saved.');
        },
      });
  }

  cancel(): void {
    if (this.busy()) return;
    const taskId = this.taskId();
    this.busy.set(true);
    this.error.set('');
    this.http
      .delete(this.url(taskId))
      .pipe(
        finalize(() => {
          if (taskId === this.taskId()) this.busy.set(false);
        })
      )
      .subscribe({
        next: () => {
          if (taskId === this.taskId()) {
            this.reminder.set(null);
            void this.announcer.announce('Reminder cancelled.');
          }
        },
        error: () => {
          if (taskId === this.taskId())
            this.error.set('The reminder could not be canceled.');
        },
      });
  }

  private url(taskId: string): string {
    return `/api/project-planning/tasks/${encodeURIComponent(taskId)}/reminder`;
  }
}
