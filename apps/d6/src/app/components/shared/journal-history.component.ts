import { Component, inject, Input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import {
  ButtonComponent,
  CardComponent,
  ModalComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { TextAreaComponent } from '@optimistic-tanuki/form-ui';
import {
  DailyFourEntry,
  DailyFourService,
} from '../../services/daily-four.service';
import {
  DailySixEntry,
  DailySixService,
} from '../../services/daily-six.service';
import { StepType } from '../stepper/stepper.types';
import { DAILY_STEPPER_SHARED_STYLES } from './daily-stepper.styles';

type Entry = DailyFourEntry | DailySixEntry;
type Action = 'edit' | 'share' | 'delete' | 'withdraw';

@Component({
  selector: 'app-journal-history',
  imports: [
    DatePipe,
    FormsModule,
    CardComponent,
    ButtonComponent,
    ModalComponent,
    StateMessageComponent,
    TextAreaComponent,
  ],
  styles: [DAILY_STEPPER_SHARED_STYLES],
  template: `
    <otui-card class="entries-card">
      <h2>Previous entries</h2>
      @if (loading()) {
      <otui-state-message kind="loading" headline="Loading entries" />
      } @else if (failed()) {
      <otui-state-message kind="error" headline="Could not load entries" />
      <otui-button (action)="load()">Try again</otui-button>
      } @else {
      <div class="entries-list">
        @for (entry of entries(); track entry.id) {
        <div class="entry-item">
          <div class="entry-date">
            {{ entry.createdAt | date : 'medium' }} ·
            {{ entry.public ? 'Public' : 'Private' }}
          </div>
          <div class="entry-preview">{{ entry.affirmation }}</div>
          <otui-button variant="secondary" (action)="open(entry, 'edit')"
            >Review and edit</otui-button
          >
          <otui-button
            variant="secondary"
            (action)="open(entry, entry.public ? 'withdraw' : 'share')"
            >{{ entry.public ? 'Make private' : 'Share publicly' }}</otui-button
          >
          <otui-button variant="text" (action)="open(entry, 'delete')"
            >Delete</otui-button
          >
        </div>
        } @empty {
        <otui-state-message kind="empty" headline="No previous entries yet" />
        }
      </div>
      }
    </otui-card>
    @if(selected(); as entry) {
    <otui-modal
      [visible]="true"
      [heading]="titles[action]"
      [closable]="!busy()"
      (close)="cancel()"
    >
      @switch(action) { @case ('edit') { @if(entry.public){
      <p>Changes to this shared entry will be public.</p>
      } @for(step of steps; track step.name) {
      <lib-text-area [label]="step.question" [(ngModel)]="draft[step.name]" />
      } } @case ('share') {
      <p>
        Anyone, including signed-out visitors, will be able to read all your
        answers with your profile.
      </p>
      } @case ('withdraw') {
      <p>
        This removes your entry from the public feed. It cannot recall copies
        others already saved.
      </p>
      } @case ('delete') {
      <p>
        This removes the entry from your journal and the public feed. You cannot
        undo this.
      </p>
      } } @if(saveFailed()){<otui-state-message
        kind="error"
        headline="Could not save your changes. Try again."
      />}
      <div modal-footer>
        <otui-button variant="secondary" [disabled]="busy()" (action)="cancel()"
          >Cancel</otui-button
        >
        <otui-button
          [disabled]="busy() || incomplete()"
          (action)="confirm(entry)"
          >{{ titles[action] }}</otui-button
        >
      </div>
    </otui-modal>
    }
  `,
})
export class JournalHistoryComponent implements OnInit {
  @Input({ required: true }) kind!: 'four' | 'six';
  @Input({ required: true }) steps!: StepType[];
  private four = inject(DailyFourService);
  private six = inject(DailySixService);
  private get service() {
    return this.kind === 'four' ? this.four : this.six;
  }
  entries = signal<Entry[]>([]);
  selected = signal<Entry | null>(null);
  loading = signal(true);
  failed = signal(false);
  busy = signal(false);
  saveFailed = signal(false);
  titles = {
    edit: 'Save changes',
    delete: 'Delete entry',
    withdraw: 'Make private',
    share: 'Share publicly',
  };
  action: Action = 'edit';
  draft: Record<string, string> = {};

  ngOnInit() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.failed.set(false);
    try {
      const request: Observable<Entry[]> = this.service.getMine();
      this.entries.set(await firstValueFrom(request));
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }
  open(entry: Entry, action: Action) {
    this.action = action;
    this.saveFailed.set(false);
    this.draft = Object.fromEntries(
      this.steps.map((step) => [
        step.name,
        String(entry[step.name as keyof Entry] ?? ''),
      ])
    );
    this.selected.set(entry);
  }
  cancel() {
    if (!this.busy()) {
      this.selected.set(null);
      this.draft = {};
    }
  }
  private legacyBlank(name: string) {
    const entry = this.selected();
    return (
      name === 'plannedPleasurable' &&
      entry?.plannedPleasurable === null &&
      !this.draft[name]?.trim()
    );
  }
  incomplete() {
    return (
      this.action === 'edit' &&
      this.steps.some(
        (step) => !this.legacyBlank(step.name) && !this.draft[step.name]?.trim()
      )
    );
  }
  async confirm(entry: Entry) {
    if (this.busy() || this.incomplete()) return;
    this.busy.set(true);
    this.saveFailed.set(false);
    try {
      if (this.action === 'delete') {
        await firstValueFrom(this.service.delete(entry.id));
        this.entries.update((entries) =>
          entries.filter((item) => item.id !== entry.id)
        );
      } else {
        const change =
          this.action === 'edit'
            ? Object.fromEntries(
                Object.entries(this.draft).filter(
                  ([name]) => !this.legacyBlank(name)
                )
              )
            : { public: this.action === 'share' };
        const request: Observable<Entry> = this.service.update(
          entry.id,
          change
        );
        const saved = await firstValueFrom(request);
        this.entries.update((entries) =>
          entries.map((item) => (item.id === entry.id ? saved : item))
        );
      }
      this.selected.set(null);
      this.draft = {};
    } catch {
      this.saveFailed.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
