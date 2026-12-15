import { CommonModule, DatePipe, isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, interval } from 'rxjs';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import {
  VideoProcessingOverview,
  VideoProcessingService,
} from '../services/video-processing.service';

@Component({
  selector: 'app-video-processing-monitor',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  template: `
    <section class="processing-page">
      <ot-owner-page-header
        title="Video processing"
        description="Watch uploaded videos being prepared for playback, and re-queue any that failed. The list refreshes every 10 seconds."
      >
        <button
          ot-actions
          type="button"
          class="action-button"
          (click)="loadOverview()"
          [disabled]="loading"
        >
          Refresh
        </button>
      </ot-owner-page-header>

      @if (error) {
      <p class="page-message" role="alert">{{ error }}</p>
      } @if (!overview && loading) {
      <ot-owner-state kind="loading" message="Loading the video queue…" />
      } @else if (!overview) {
      <ot-owner-state
        kind="error"
        message="The video queue could not be loaded."
        (retry)="loadOverview()"
      />
      } @else {
      <section class="metrics">
        @for (status of statuses; track status) {
        <article class="metric" [class]="status">
          <span>{{ status | titlecase }}</span>
          <strong>{{ overview.totals[status] }}</strong>
        </article>
        }
      </section>

      @if (processingActivity; as activity) {
      <p class="queue-health" [class.attention]="activity.attention">
        {{ activity.message }}
      </p>
      }

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>Recent jobs</h2>
            @if (lastRefreshed) {
            <p>Last refreshed {{ lastRefreshed | date : 'medium' }}</p>
            }
          </div>
          <button
            type="button"
            class="action-button retry-all"
            (click)="retryFailed()"
            [disabled]="
              loading || retryingAll || !!retryingId || !overview.totals.failed
            "
          >
            {{ retryingAll ? 'Queueing…' : 'Retry all failed' }}
          </button>
        </div>

        @if (!overview.jobs.length) {
        <ot-owner-state kind="empty" message="No videos are being processed." />
        } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Video</th>
                <th>Status</th>
                <th>Updated</th>
                <th>Failure detail</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (job of overview.jobs; track job.id) {
              <tr>
                <td>{{ job.title }}</td>
                <td>
                  <span class="status-badge" [class]="job.processingStatus">{{
                    job.processingStatus
                  }}</span>
                </td>
                <td>{{ job.updatedAt | date : 'short' }}</td>
                <td class="error-detail">{{ job.processingError || '—' }}</td>
                <td>
                  <button
                    type="button"
                    class="action-button"
                    [attr.data-testid]="'retry-' + job.id"
                    (click)="retry(job.id)"
                    [disabled]="
                      loading ||
                      retryingAll ||
                      !!retryingId ||
                      job.processingStatus === 'ready'
                    "
                  >
                    {{ retryingId === job.id ? 'Queueing…' : 'Retry' }}
                  </button>
                </td>
              </tr>
              }
            </tbody>
          </table>
        </div>
        }
      </section>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
        color: var(--foreground);
      }
      .processing-page {
        display: grid;
        gap: 1.25rem;
      }
      .panel {
        border: 1px solid var(--border);
        border-radius: var(--personality-card-radius, var(--border-radius-lg));
        padding: 1.25rem;
        background: var(--surface);
      }
      .panel-heading {
        display: flex;
        justify-content: space-between;
        gap: 1.5rem;
        align-items: start;
      }
      h2,
      p {
        margin: 0;
      }
      h2 {
        font-size: var(--type-h4, 1.25rem);
        font-family: var(--font-heading);
      }
      .panel-heading p {
        margin-top: 0.5rem;
        font-size: var(--type-small, 0.875rem);
        color: var(--foreground-muted);
      }
      .page-message {
        padding: 0.75rem 1rem;
        border: 1px solid var(--danger);
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        color: var(--danger);
        font-size: var(--type-small, 0.875rem);
      }
      .metrics {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
        gap: 0.75rem;
      }
      .metric {
        border: 1px solid var(--border);
        border-left: 4px solid var(--border);
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        padding: 1rem;
        background: var(--surface);
        text-transform: capitalize;
        font-size: var(--type-small, 0.875rem);
      }
      .metric strong {
        display: block;
        margin-top: 0.4rem;
        font-size: var(--type-h2, 2rem);
      }
      .metric.processing {
        border-left-color: var(--primary);
      }
      .metric.failed {
        border-left-color: var(--danger);
      }
      .metric.ready {
        border-left-color: var(--success);
      }
      .action-button {
        border: 1px solid var(--border);
        border-radius: var(--personality-input-radius, var(--border-radius-md));
        padding: 0.5rem 0.75rem;
        background: var(--surface);
        color: var(--foreground);
        cursor: pointer;
        font-weight: 700;
        font-size: var(--type-small, 0.875rem);
      }
      .action-button:disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }
      .retry-all {
        border-color: var(--danger);
        color: var(--danger);
      }
      .queue-health {
        padding: 0.75rem 1rem;
        border: 1px solid var(--border);
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        background: var(--surface);
        color: var(--foreground-muted);
        font-size: var(--type-small, 0.875rem);
        font-weight: 600;
      }
      .queue-health.attention {
        color: var(--danger);
        border-color: var(--danger);
      }
      .table-wrap {
        overflow-x: auto;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 1rem;
        text-align: left;
        font-size: var(--type-small, 0.875rem);
      }
      th,
      td {
        border-top: 1px solid var(--border);
        padding: 0.75rem 0.5rem;
        vertical-align: top;
      }
      th {
        color: var(--foreground-muted);
        font-weight: 600;
      }
      .status-badge {
        display: inline-block;
        border: 1px solid var(--border);
        border-radius: 9999px;
        padding: 0.2rem 0.55rem;
        text-transform: capitalize;
        font-weight: 700;
      }
      .status-badge.failed {
        color: var(--danger);
        border-color: var(--danger);
      }
      .status-badge.ready {
        color: var(--success);
        border-color: var(--success);
      }
      .error-detail {
        max-width: 26rem;
        color: var(--danger);
      }
      @media (max-width: 700px) {
        :host {
          padding: 1rem;
        }
        .panel-heading {
          flex-direction: column;
        }
      }
    `,
  ],
})
export class VideoProcessingMonitorComponent implements OnInit {
  private readonly processingService = inject(VideoProcessingService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly confirm = inject(OwnerConfirmService);
  readonly statuses = ['pending', 'processing', 'ready', 'failed'] as const;
  overview: VideoProcessingOverview | null = null;
  loading = false;
  retryingId: string | null = null;
  retryingAll = false;
  error = '';
  lastRefreshed: Date | null = null;

  ngOnInit(): void {
    this.loadOverview();
    if (isPlatformBrowser(this.platformId)) {
      interval(10_000)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.loadOverview());
    }
  }

  get processingActivity(): { message: string; attention: boolean } | null {
    const queue = this.overview?.queue;
    if (!queue || !this.overview) return null;
    if (queue.activeJobs > 0) {
      return {
        message: `Transcoding ${queue.activeJobs} job(s) · ${queue.queuedJobs} queued`,
        attention: false,
      };
    }
    if (this.overview.totals.processing > 0) {
      return {
        message: `Attention: ${this.overview.totals.processing} processing job(s) have no active transcoder job.`,
        attention: true,
      };
    }
    return { message: 'Transcoder is idle.', attention: false };
  }

  loadOverview(): void {
    if (this.loading) return;
    this.loading = true;
    this.error = '';
    this.processingService
      .getOverview()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (overview) => {
          this.overview = overview;
          this.lastRefreshed = new Date();
        },
        error: () => {
          this.error =
            'The processing overview could not be loaded. Try refreshing the queue.';
        },
      });
  }

  retry(id: string): void {
    if (this.loading || this.retryingAll || this.retryingId) return;
    this.retryingId = id;
    this.processingService
      .retry(id)
      .pipe(finalize(() => (this.retryingId = null)))
      .subscribe({
        next: () => this.loadOverview(),
        error: () => (this.error = 'This video could not be queued for retry.'),
      });
  }

  async retryFailed(): Promise<void> {
    if (
      this.loading ||
      this.retryingAll ||
      this.retryingId ||
      !this.overview?.totals.failed
    )
      return;
    this.retryingAll = true;
    const count = this.overview.totals.failed;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Retry failed videos',
      body: `Queue ${count} failed video job(s) to be processed again?`,
      confirmLabel: 'Retry all failed',
    });
    if (!confirmed) {
      this.retryingAll = false;
      return;
    }
    this.processingService
      .retryFailed()
      .pipe(finalize(() => (this.retryingAll = false)))
      .subscribe({
        next: () => this.loadOverview(),
        error: () =>
          (this.error = 'Failed jobs could not be queued for retry.'),
      });
  }
}
