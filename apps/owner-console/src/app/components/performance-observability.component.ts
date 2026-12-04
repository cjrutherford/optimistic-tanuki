import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import {
  catchError,
  forkJoin,
  interval,
  of,
  startWith,
  switchMap,
  Subscription,
} from 'rxjs';
import {
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import {
  PerformanceAlert,
  PerformanceObservabilityService,
  PerformanceSummary,
  RuntimeSummary,
} from '../services/performance-observability.service';

interface PerformanceRow {
  summary: PerformanceSummary;
  metric: string;
  measurement: PerformanceSummary['metrics'][string];
}

@Component({
  selector: 'app-performance-observability',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  template: `
    <section class="performance-page">
      <ot-owner-page-header
        title="Performance"
        description="How fast each app loads for visitors, from anonymous browser and server measurements. Refreshes every 30 seconds."
      />

      @if (error && !loaded) {
      <ot-owner-state kind="error" [message]="error" (retry)="reload()" />
      } @else if (!loaded) {
      <ot-owner-state kind="loading" message="Loading performance data…" />
      } @else { @if (error) {
      <p class="page-message" role="alert">{{ error }}</p>
      }
      <section class="metrics" aria-label="Performance overview">
        <article>
          <span>Apps reporting</span><strong>{{ appCount }}</strong>
        </article>
        <article>
          <span>Routes reporting</span><strong>{{ routeCount }}</strong>
        </article>
        <article>
          <span>Active alerts</span><strong>{{ activeAlertCount }}</strong>
        </article>
        <article>
          <span>Critical alerts</span><strong>{{ criticalAlertCount }}</strong>
        </article>
      </section>

      <section class="panel">
        <h2>Route measurements</h2>
        <p class="muted">
          Timings are summarised from many visits. No visitor is identified.
        </p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>App</th>
                <th>Route</th>
                <th>Mode</th>
                <th>Metric</th>
                <th>p75</th>
                <th>p95</th>
                <th>Samples</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of rows">
                <td>{{ row.summary.appId }}</td>
                <td>{{ row.summary.route }}</td>
                <td>{{ row.summary.renderMode }}</td>
                <td>{{ row.metric }}</td>
                <td>{{ format(row.measurement.p75, row.metric) }}</td>
                <td>{{ format(row.measurement.p95, row.metric) }}</td>
                <td>{{ row.measurement.samples }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        @if (!rows.length) {
        <ot-owner-state
          kind="empty"
          message="No performance samples have arrived yet."
        />
        }
      </section>

      <section class="panel">
        <h2>Runtime resources</h2>
        <p class="muted">
          Latest CPU, memory and garbage-collection readings from each
          server-rendered app.
        </p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>App</th>
                <th>CPU</th>
                <th>RSS memory</th>
                <th>GC pause</th>
                <th>GC events</th>
                <th>Observed</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let runtime of runtimeSnapshots">
                <td>{{ runtime.appId }}</td>
                <td>{{ formatRuntime(runtime.cpuUtilization, 'cpu') }}</td>
                <td>{{ formatRuntime(runtime.memoryRssBytes, 'bytes') }}</td>
                <td>{{ formatRuntime(runtime.gcPauseMs, 'ms') }}</td>
                <td>{{ runtime.gcPauseCount ?? '—' }}</td>
                <td>{{ runtime.observedAt | date : 'medium' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        @if (!runtimeSnapshots.length) {
        <ot-owner-state
          kind="empty"
          message="No server readings have arrived yet."
        />
        }
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>Alerts</h2>
            <p class="muted">
              An alert is raised only when a timing stays over its limit for a
              sustained period.
            </p>
          </div>
        </div>
        <div class="alert-list">
          <article
            *ngFor="let alert of alerts"
            class="alert"
            [class.critical]="alert.severity === 'critical'"
          >
            <div>
              <strong
                >{{ alert.severity | uppercase }} · {{ alert.appId }}</strong
              >
              <p>
                {{ alert.metric | uppercase }} on {{ alert.route }}:
                {{ format(alert.observed, alert.metric) }} (threshold
                {{ format(alert.threshold, alert.metric) }})
              </p>
            </div>
            <div class="alert-actions">
              <span>{{ alert.state }}</span
              ><button
                *ngIf="alert.state === 'active'"
                (click)="acknowledge(alert)"
              >
                Acknowledge
              </button>
            </div>
            <small>{{ alert.createdAt | date : 'medium' }}</small>
          </article>
        </div>
        @if (!alerts.length) {
        <ot-owner-state kind="empty" message="No alerts recorded." />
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
      .performance-page {
        display: grid;
        gap: 1.25rem;
      }
      .panel-heading {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        align-items: flex-start;
      }
      .muted {
        color: var(--foreground-muted);
        font-size: var(--type-small, 0.875rem);
      }
      h2 {
        margin: 0 0 0.4rem;
        font-family: var(--font-heading);
        font-size: var(--type-h4, 1.25rem);
      }
      .page-message {
        margin: 0;
        padding: 0.75rem 1rem;
        border: 1px solid var(--danger);
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        color: var(--danger);
        font-size: var(--type-small, 0.875rem);
      }
      .metrics {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 1rem;
      }
      .metrics article,
      .panel,
      .alert {
        border: 1px solid var(--border);
        background: var(--surface);
        border-radius: var(--personality-card-radius, var(--border-radius-lg));
        padding: 1rem;
      }
      .metrics span {
        display: block;
        color: var(--foreground-muted);
        font-size: var(--type-small, 0.875rem);
      }
      .metrics strong {
        display: block;
        font-size: var(--type-h2, 1.8rem);
        margin-top: 0.3rem;
      }
      .panel {
        overflow: hidden;
      }
      .table-wrap {
        overflow: auto;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: var(--type-small, 0.875rem);
      }
      th,
      td {
        text-align: left;
        padding: 0.7rem;
        border-bottom: 1px solid var(--border);
        white-space: nowrap;
      }
      th {
        color: var(--foreground-muted);
        font-weight: 600;
      }
      .alert-list {
        display: grid;
        gap: 0.75rem;
        margin-top: 1rem;
      }
      .alert {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.5rem;
        font-size: var(--type-small, 0.875rem);
      }
      .alert.critical {
        border-color: var(--danger);
      }
      .alert p {
        margin: 0.35rem 0 0;
        color: var(--foreground-muted);
      }
      .alert small {
        grid-column: 1/-1;
        color: var(--foreground-muted);
      }
      .alert-actions {
        display: flex;
        align-items: flex-start;
        gap: 0.6rem;
        color: var(--warning);
      }
      button {
        border: 1px solid var(--border);
        border-radius: var(--personality-input-radius, var(--border-radius-md));
        background: transparent;
        color: inherit;
        padding: 0.35rem 0.6rem;
        cursor: pointer;
      }
      @media (max-width: 700px) {
        :host {
          padding: 1rem;
        }
        .metrics {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
    `,
  ],
})
export class PerformanceObservabilityComponent implements OnInit, OnDestroy {
  private readonly service = inject(PerformanceObservabilityService);
  private subscription?: Subscription;
  summaries: PerformanceSummary[] = [];
  alerts: PerformanceAlert[] = [];
  runtimeSnapshots: RuntimeSummary[] = [];
  error = '';
  loaded = false;

  ngOnInit(): void {
    this.subscription = interval(30_000)
      .pipe(
        startWith(0),
        switchMap(() => this.fetch())
      )
      .subscribe((result) => this.apply(result));
  }

  /** Try again after a failed load. */
  reload(): void {
    this.error = '';
    this.fetch().subscribe((result) => this.apply(result));
  }

  private fetch() {
    return forkJoin({
      summary: this.service.summary(),
      alerts: this.service.alerts(),
      runtime: this.service.runtime(),
    }).pipe(catchError(() => of(null)));
  }

  private apply(
    result: {
      summary: PerformanceSummary[];
      alerts: PerformanceAlert[];
      runtime: RuntimeSummary[];
    } | null
  ): void {
    if (!result) {
      this.error = 'Performance data is temporarily unavailable.';
      return;
    }
    this.summaries = result.summary;
    this.rows = this.buildRows();
    this.alerts = result.alerts;
    this.runtimeSnapshots = result.runtime;
    this.loaded = true;
    this.error = '';
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  acknowledge(alert: PerformanceAlert): void {
    this.service.acknowledge(alert.id).subscribe({
      next: (updated) => {
        this.alerts = this.alerts.map((item) =>
          item.id === updated.id ? updated : item
        );
      },
      error: () => (this.error = 'The alert could not be acknowledged.'),
    });
  }

  get appCount(): number {
    return new Set(this.summaries.map((summary) => summary.appId)).size;
  }
  get routeCount(): number {
    return new Set(
      this.summaries.map((summary) => `${summary.appId}|${summary.route}`)
    ).size;
  }
  get activeAlertCount(): number {
    return this.alerts.filter((alert) => alert.state === 'active').length;
  }
  get criticalAlertCount(): number {
    return this.alerts.filter(
      (alert) => alert.severity === 'critical' && alert.state === 'active'
    ).length;
  }
  /**
   * Built once per load, not per change-detection pass: a getter that returns
   * fresh objects makes *ngFor rebuild every row on every pass and, after
   * another polling page, locks the renderer up.
   */
  rows: PerformanceRow[] = [];

  private buildRows(): PerformanceRow[] {
    return this.summaries.flatMap((summary) =>
      Object.entries(summary.metrics).map(([metric, measurement]) => ({
        summary,
        metric,
        measurement,
      }))
    );
  }
  format(value: number, metric: string): string {
    return metric === 'cls' ? value.toFixed(3) : `${Math.round(value)} ms`;
  }
  formatRuntime(
    value: number | undefined,
    unit: 'cpu' | 'bytes' | 'ms'
  ): string {
    if (value === undefined) return '—';
    if (unit === 'cpu') return `${(value * 100).toFixed(1)}%`;
    if (unit === 'bytes') return `${(value / 1024 / 1024).toFixed(1)} MB`;
    return `${value.toFixed(1)} ms`;
  }
}
