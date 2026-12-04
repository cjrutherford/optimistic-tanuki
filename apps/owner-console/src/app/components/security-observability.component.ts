import { CommonModule, DatePipe, isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  AfterViewChecked,
  OnInit,
  PLATFORM_ID,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, interval, of, startWith, switchMap } from 'rxjs';
import { Chart, registerables } from 'chart.js';
import {
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import {
  SecurityEvent,
  SecurityObservabilityService,
  SecurityMetrics,
} from '../services/security-observability.service';

Chart.register(...registerables);

@Component({
  selector: 'app-security-observability',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  template: `
    <section class="security-page">
      <ot-owner-page-header
        title="Security"
        description="Traffic reaching the public site, including blocked and unsupported requests. Updates every 5 seconds; events are kept for 7 days."
      />

      @if (error && !metrics) {
      <ot-owner-state kind="error" [message]="error" (retry)="reload()" />
      } @else if (loading) {
      <ot-owner-state kind="loading" message="Loading security activity…" />
      } @else { @if (error) {
      <p class="page-message" role="alert">{{ error }}</p>
      }
      <section class="metrics">
        <article>
          <span>Unsupported URLs</span><strong>{{ unsupportedUrls }}</strong>
        </article>
        <article>
          <span>Denied requests</span><strong>{{ deniedRequests }}</strong>
        </article>
        <article>
          <span>Blocked requests</span><strong>{{ blockedRequests }}</strong>
        </article>
        <article>
          <span>Requests (60m)</span
          ><strong>{{ metrics?.totals?.requests ?? 0 }}</strong>
        </article>
        <article>
          <span>Server errors (60m)</span
          ><strong>{{ metrics?.totals?.serverErrors ?? 0 }}</strong>
        </article>
      </section>

      <label class="range-control"
        >Time range
        <select
          [value]="rangeMinutes"
          (change)="setRange($any($event.target).value)"
        >
          <option value="15">Last 15 minutes</option>
          <option value="60">Last hour</option>
          <option value="360">Last 6 hours</option>
        </select>
      </label>

      <section class="panel chart-panel" *ngIf="metrics">
        <div>
          <h2>Request activity</h2>
          <p>
            Requests, denied traffic, and server errors over the selected range
          </p>
        </div>
        <div class="chart-wrap">
          <canvas
            #activityChart
            aria-label="Security request activity chart"
            role="img"
          ></canvas>
        </div>
      </section>

      <section class="rankings" *ngIf="metrics">
        <article>
          <h2>Top paths</h2>
          <p *ngFor="let path of metrics.topPaths">
            <code>{{ path.path }}</code> <strong>{{ path.count }}</strong>
          </p>
        </article>
        <article>
          <h2>Active hosts</h2>
          <p *ngFor="let host of metrics.topHosts">
            <code>{{ host.host }}</code> <strong>{{ host.count }}</strong>
          </p>
        </article>
      </section>

      <section class="panel">
        <div>
          <h2>Recent security events</h2>
          <p>
            Client addresses are masked. Only an enforcement investigation
            reveals the full address.
          </p>
        </div>
        @if (!events.length) {
        <ot-owner-state kind="empty" message="No recent edge events." />
        }
        <div class="table-wrap" *ngIf="events.length">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Host</th>
                <th>Request</th>
                <th>Status</th>
                <th>Class</th>
                <th>Client</th>
              </tr>
            </thead>
            <tbody>
              @for (event of events; track event.timestamp + event.path +
              event.clientAddress) {
              <tr>
                <td>{{ event.timestamp | date : 'shortTime' }}</td>
                <td>{{ event.host }}</td>
                <td>
                  <code>{{ event.method }} {{ event.path }}</code>
                </td>
                <td>{{ event.status }}</td>
                <td>{{ event.classification }}</td>
                <td>{{ event.clientAddress || '—' }}</td>
              </tr>
              }
            </tbody>
          </table>
        </div>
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
      .security-page {
        display: grid;
        gap: 1.25rem;
      }
      .panel,
      article {
        border: 1px solid var(--border);
        border-radius: var(--personality-card-radius, var(--border-radius-lg));
        background: var(--surface);
        padding: 1.25rem;
      }
      h2 {
        margin: 0;
        font-family: var(--font-heading);
        font-size: var(--type-h4, 1.25rem);
      }
      .panel p {
        color: var(--foreground-muted);
        display: block;
        margin: 0.5rem 0 0;
        font-size: var(--type-small, 0.875rem);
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
        grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
        gap: 1rem;
      }
      article span {
        color: var(--foreground-muted);
        font-size: var(--type-small, 0.875rem);
      }
      article strong {
        display: block;
        font-size: var(--type-h2, 2rem);
        margin-top: 0.5rem;
      }
      .table-wrap {
        overflow: auto;
        margin-top: 1rem;
      }
      .chart-wrap {
        height: 280px;
        margin-top: 1rem;
        position: relative;
      }
      .range-control {
        display: flex;
        gap: 0.6rem;
        align-items: center;
        font-weight: 700;
        font-size: var(--type-small, 0.875rem);
      }
      select {
        border: 1px solid var(--border);
        border-radius: var(--personality-input-radius, var(--border-radius-md));
        padding: 0.5rem;
        background: var(--surface);
        color: var(--foreground);
      }
      .rankings {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
        gap: 1rem;
      }
      .rankings article p {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        margin: 0.5rem 0 0;
        font-size: var(--type-small, 0.875rem);
      }
      table {
        width: 100%;
        border-collapse: collapse;
        text-align: left;
        font-size: var(--type-small, 0.875rem);
      }
      th,
      td {
        border-top: 1px solid var(--border);
        padding: 0.6rem 0.5rem;
        white-space: nowrap;
      }
      th {
        color: var(--foreground-muted);
        font-weight: 600;
      }
      code {
        font-family: var(--font-mono);
      }
    `,
  ],
})
export class SecurityObservabilityComponent
  implements OnInit, AfterViewChecked
{
  private readonly telemetry = inject(SecurityObservabilityService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  events: SecurityEvent[] = [];
  metrics: SecurityMetrics | null = null;
  loading = true;
  error = '';
  rangeMinutes = 60;
  @ViewChild('activityChart') activityChartRef?: ElementRef<HTMLCanvasElement>;
  private activityChart?: Chart;
  private chartRendered = false;

  get unsupportedUrls() {
    return this.count('unsupported_url');
  }

  get deniedRequests() {
    return this.count('denied') + this.count('rate_limited');
  }

  get blockedRequests() {
    return this.count('blocked');
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    interval(5000)
      .pipe(
        startWith(0),
        switchMap(() => this.loadSafely()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => this.apply(result));
  }

  /** Try again after a failed load. */
  reload(): void {
    this.loading = true;
    this.error = '';
    this.loadSafely().subscribe((result) => this.apply(result));
  }

  private loadSafely() {
    return this.load().pipe(catchError(() => of(null)));
  }

  private apply(
    result: {
      events: { events: SecurityEvent[] };
      metrics: SecurityMetrics;
    } | null
  ): void {
    this.loading = false;
    if (!result) {
      this.error = 'Security activity is temporarily unavailable.';
      return;
    }
    this.error = '';
    this.events = result.events.events;
    this.metrics = result.metrics;
    this.chartRendered = false;
  }

  ngAfterViewChecked(): void {
    if (
      !this.chartRendered &&
      this.metrics &&
      isPlatformBrowser(this.platformId)
    )
      this.renderActivityChart();
  }

  private load() {
    const to = new Date();
    const from = new Date(to.valueOf() - this.rangeMinutes * 60 * 1000);
    return forkJoin({
      events: this.telemetry.events({ from: from.toISOString(), limit: 100 }),
      metrics: this.telemetry.metrics({
        from: from.toISOString(),
        to: to.toISOString(),
        bucket: this.rangeMinutes <= 60 ? '5m' : '15m',
      }),
    });
  }

  setRange(value: string): void {
    this.rangeMinutes = Number(value);
    this.loadSafely().subscribe((result) => this.apply(result));
  }

  private renderActivityChart(): void {
    const canvas = this.activityChartRef?.nativeElement;
    const context = canvas?.getContext('2d');
    if (!context || !this.metrics) return;
    this.activityChart?.destroy();
    this.activityChart = new Chart(context, {
      type: 'line',
      data: {
        labels: this.metrics.series.map((point) =>
          new Date(point.start).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        ),
        datasets: [
          {
            label: 'Requests',
            data: this.metrics.series.map((point) => point.requests),
            borderColor: this.themeColor('--accent'),
            backgroundColor: this.translucentThemeColor('--accent', 0.12),
            fill: true,
            tension: 0.32,
          },
          {
            label: 'Denied',
            data: this.metrics.series.map(
              (point) => point.denied + point.rateLimited
            ),
            borderColor: this.themeColor('--warning'),
            tension: 0.32,
          },
          {
            label: 'Server errors',
            data: this.metrics.series.map((point) => point.serverErrors),
            borderColor: this.themeColor('--danger'),
            tension: 0.32,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true } },
      },
    });
    this.chartRendered = true;
  }

  private count(classification: SecurityEvent['classification']): number {
    return this.events.filter(
      (event) => event.classification === classification
    ).length;
  }

  private themeColor(name: string): string {
    return getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
  }

  private translucentThemeColor(name: string, opacity: number): string {
    const color = this.themeColor(name);
    const match = color.match(/^#([\da-f]{6})$/i);
    if (!match) return color;

    const channels = [0, 2, 4].map((offset) =>
      Number.parseInt(match[1].slice(offset, offset + 2), 16)
    );
    return `rgba(${channels.join(', ')}, ${opacity})`;
  }
}
