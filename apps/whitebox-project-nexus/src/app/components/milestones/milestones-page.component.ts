import {
  ButtonComponent,
  CardComponent,
  StateMessageComponent,
  BadgeComponent,
} from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ProjectMilestoneDto } from '@optimistic-tanuki/models';
import { ProjectNexusApiService } from '../../services/project-nexus-api.service';

type GanttRow = {
  milestone: ProjectMilestoneDto;
  leftPercent: number;
  widthPercent: number;
};

@Component({
  selector: 'nexus-milestones-page',
  standalone: true,
  imports: [
    ButtonComponent,
    CardComponent,
    StateMessageComponent,
    BadgeComponent,
    TextInputComponent,
    CommonModule,
    RouterModule,
  ],
  template: `
    <div class="page-container">
      <p class="eyebrow">Project schedule</p>
      <h1 class="page-title">Construction milestones</h1>

      <otui-state-message *ngIf="loadError" [headline]="loadError" />

      <otui-state-message *ngIf="notice" [headline]="notice" />
      <otui-button *ngIf="conflict" (action)="refresh()"
        >Reload latest schedule</otui-button
      >
      <otui-card *ngIf="rows.length > 0" class="gantt-card">
        <div
          *ngFor="let row of rows"
          class="gantt-row"
          [attr.data-delayed]="row.milestone.delayed"
        >
          <div class="gantt-label">
            <strong class="phase-name">{{ row.milestone.phase }}</strong>
            <span class="phase-meta">
              {{ row.milestone.status }} · {{ row.milestone.progressPercent }}%
            </span>
            <otui-badge *ngIf="row.milestone.delayed">
              Delayed {{ row.milestone.delayDays }}d
            </otui-badge>
            <span
              *ngIf="predecessorNames(row.milestone)"
              class="predecessor-note"
            >
              After: {{ predecessorNames(row.milestone) }}
            </span>
            <lib-text-input
              [label]="'Progress (%) for ' + row.milestone.phase"
              [placeholder]="'' + row.milestone.progressPercent"
              (valueChange)="draft[row.milestone.id] = $event"
            />
            <otui-button
              (action)="save(row.milestone)"
              [disabled]="saving || !valid(row.milestone)"
              >Save progress</otui-button
            >
          </div>
          <div
            class="gantt-track"
            role="img"
            [attr.aria-label]="
              row.milestone.phase +
              ' from ' +
              row.milestone.plannedStart +
              ' to ' +
              row.milestone.plannedEnd
            "
          >
            <div
              class="gantt-bar"
              [class.delayed]="row.milestone.delayed"
              [class.completed]="row.milestone.status === 'completed'"
              [style.left.%]="row.leftPercent"
              [style.width.%]="row.widthPercent"
            >
              <div
                class="gantt-progress"
                [style.width.%]="row.milestone.progressPercent"
              ></div>
            </div>
          </div>
        </div>
      </otui-card>

      <otui-state-message
        *ngIf="!loading && rows.length === 0 && !loadError"
        headline="No milestones are scheduled for this project yet."
      />
      <section *ngIf="history.length">
        <h2>Recent activity</h2>
        <p *ngFor="let entry of history" style="overflow-wrap:anywhere">
          {{ entry.createdAt | date : 'short' }} · {{ entry.content }}
        </p>
      </section>
    </div>
  `,
  styles: [
    `
      .page-container {
        max-width: 1100px;
        margin: 40px auto;
        padding: 0 24px;
      }
      .eyebrow {
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 0.75rem;
        color: var(--accent);
        margin: 0 0 8px 0;
      }
      .page-title {
        font-size: 2rem;
        font-weight: 800;
        color: var(--foreground);
        margin: 0 0 24px 0;
      }
      .gantt-card {
        min-width: 0;
        overflow-wrap: anywhere;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .gantt-row {
        display: grid;
        grid-template-columns: 260px 1fr;
        gap: 16px;
        align-items: center;
      }
      @media (max-width: 700px) {
        .gantt-row {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      .phase-name {
        display: block;
        color: var(--foreground);
      }
      .phase-meta {
        display: block;
        font-size: 0.8rem;
        color: var(--foreground-muted);
        text-transform: capitalize;
      }
      .predecessor-note {
        display: block;
        font-size: 0.75rem;
        color: var(--foreground-muted);
      }
      .gantt-track {
        position: relative;
        height: 28px;
        background: var(--input-bg);
        border-radius: 6px;
      }
      .gantt-bar {
        position: absolute;
        top: 4px;
        bottom: 4px;
        background: var(--primary);
        border-radius: 4px;
        overflow: hidden;
        min-width: 8px;
      }
      .gantt-bar.delayed {
        background: var(--danger);
      }
      .gantt-bar.completed {
        background: var(--success);
      }
      .gantt-progress {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        background: rgba(255, 255, 255, 0.35);
      }
    `,
  ],
})
export class MilestonesPageComponent implements OnInit {
  projectId = '';
  rows: GanttRow[] = [];
  loading = true;
  loadError = '';

  private byId = new Map<string, ProjectMilestoneDto>();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly api: ProjectNexusApiService
  ) {}

  ngOnInit(): void {
    this.projectId = this.route.snapshot.paramMap.get('id')?.trim() ?? '';
    if (!this.projectId) {
      this.loading = false;
      this.loadError = 'A project ID is required.';
      return;
    }
    void this.load();
  }

  predecessorNames(milestone: ProjectMilestoneDto): string {
    return (milestone.predecessorIds ?? [])
      .map((id) => this.byId.get(id)?.phase ?? 'Unknown phase')
      .join(', ');
  }

  history: { createdAt: string; content: string }[] = [];
  draft: Record<string, string> = {};
  saving = false;
  notice = '';
  conflict = false;
  valid(m: ProjectMilestoneDto) {
    return (
      !this.conflict &&
      !!m.revision &&
      /^(100|[1-9]?\d)$/.test(this.draft[m.id] ?? '') &&
      Number(this.draft[m.id]) !== m.progressPercent
    );
  }
  refresh() {
    this.conflict = false;
    this.notice = '';
    this.draft = {};
    this.rows = [];
    this.load();
  }
  save(m: ProjectMilestoneDto) {
    if (!this.valid(m) || this.saving) return;
    if (!navigator.onLine) {
      this.notice =
        'Offline. Keep this tab open and save again when connected.';
      return;
    }
    this.saving = true;
    this.api
      .updateMilestone(this.projectId, m.id, {
        revision: m.revision,
        progressPercent: Number(this.draft[m.id]),
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.refresh();
          this.notice = 'Progress saved.';
        },
        error: (e) => {
          this.saving = false;
          this.conflict = e.status === 409;
          this.notice = this.conflict
            ? 'Schedule changed. Reload and review before applying your edit.'
            : 'Save unconfirmed. Check access and connection before retrying.';
        },
      });
  }
  private load() {
    this.api.history(this.projectId).subscribe({
      next: (rows) => (this.history = rows),
      error: () => {
        this.history = [];
        this.notice = 'Project history unavailable.';
      },
    });

    this.api.getMilestones(this.projectId).subscribe({
      next: (milestones) => {
        this.loading = false;
        this.loadError = '';

        this.applyMilestones(milestones);
      },
      error: () => {
        this.loading = false;
        if (this.rows.length === 0) {
          this.loadError =
            'The schedule is unavailable. No milestone data is displayed.';
        } else {
          this.rows = [];
          this.loadError = 'Access or connection lost. Reload to continue.';
        }
      },
    });
  }

  private applyMilestones(milestones: ProjectMilestoneDto[]): void {
    this.byId = new Map(milestones.map((item) => [item.id, item]));

    if (milestones.length === 0) {
      this.rows = [];
      return;
    }
    const starts = milestones.map((item) =>
      new Date(item.plannedStart).getTime()
    );
    const ends = milestones.map((item) => new Date(item.plannedEnd).getTime());
    const min = Math.min(...starts);
    const max = Math.max(...ends, min + 86400000);
    const span = max - min || 86400000;
    this.rows = milestones.map((milestone) => {
      const start = new Date(milestone.plannedStart).getTime();
      const end = Math.max(
        new Date(milestone.plannedEnd).getTime(),
        start + 3600000
      );
      return {
        milestone,
        leftPercent: Math.max(0, ((start - min) / span) * 100),
        widthPercent: Math.max(2, ((end - start) / span) * 100),
      };
    });
  }
}
