import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  FinanceService,
  FinanceWorkspaceSummary,
} from '@optimistic-tanuki/finance-ui';
import { TenantContextService } from '../../tenant-context.service';
import { ActivatedRoute } from '@angular/router';
import { tenantAccountsRoute, tenantPlansRoute } from '../../tenant-routes';

@Component({
  selector: 'fc-account-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="account-shell">
      <header class="hero">
        <div>
          <p class="eyebrow">Tenant Overview</p>
          <h1>{{ tenantName() }}</h1>
          <p class="lede">
            Keep the tenant's accounts, transactions, and planning workflows
            connected from one overview.
          </p>
        </div>
        <div class="actions">
          <a routerLink="/settings">Edit settings</a>
          <a [routerLink]="accountsRoute('accounts')">Open accounts</a>
          <a [routerLink]="plansRoute()">Open plans</a>
        </div>
      </header>

      <section class="grid">
        <article class="card">
          <h2>Tenant context</h2>
          <div class="metric-pair">
            <span>Type</span>
            <strong>{{ tenantType() }}</strong>
          </div>
          <div class="metric-pair">
            <span>Primary flow</span>
            <strong>Accounts, transactions, plans</strong>
          </div>
        </article>

        <article class="card">
          <h2>Finance health</h2>
          @if (summary()) { @for (total of summary()?.currencyTotals ?? [];
          track total.currency) {
          <div class="metric-pair">
            <span>{{ total.currency || 'Unresolved currency' }} balance</span>
            <strong>{{
              formatCurrency(total.totalBalance, total.currency)
            }}</strong>
          </div>
          <div class="metric-pair">
            <span>{{ total.currency || 'Unresolved currency' }} net worth</span>
            <strong>{{
              formatCurrency(total.netWorth, total.currency)
            }}</strong>
          </div>
          }
          <div class="metric-pair">
            <span>Budgets at risk</span>
            <strong>{{ summary()?.metrics?.budgetsAtRiskCount ?? 0 }}</strong>
          </div>
          } @else if (loadError()) {
          <p role="alert" class="error-copy">
            {{ loadError() }}
            <button type="button" class="retry-btn" (click)="reloadSummary()">
              Try again
            </button>
          </p>
          } @else {
          <p aria-live="polite">Loading account health…</p>
          }
        </article>

        <article class="card">
          <h2>Related workflows</h2>
          <div class="link-list">
            <a [routerLink]="accountsRoute('accounts')"
              >Linked and manual accounts</a
            >
            <a [routerLink]="accountsRoute('transactions')"
              >Review transactions</a
            >
            <a [routerLink]="plansRoute()">Browse plans</a>
            <a routerLink="/onboarding">Onboarding and setup</a>
          </div>
        </article>
      </section>
    </section>
  `,
  styles: [
    `
      .account-shell {
        width: min(1180px, calc(100% - 2rem));
        margin: 0 auto;
        padding: 1.5rem 0 4rem;
        display: grid;
        gap: 1rem;
      }
      .hero,
      .card {
        background: color-mix(in srgb, var(--surface) 90%, transparent);
        backdrop-filter: blur(14px);
        border: var(--fc-border-width, 2px) solid
          color-mix(in srgb, var(--border) 50%, transparent);
        border-radius: var(--fc-card-radius, 18px);
        padding: 1.4rem;
        box-shadow: var(--fc-card-shadow, 0 20px 40px rgba(4, 16, 28, 0.24));
      }
      .hero {
        display: grid;
        grid-template-columns: minmax(0, 1.6fr) minmax(220px, 0.9fr);
        gap: 1rem;
        align-items: center;
      }
      .eyebrow {
        display: inline-flex;
        align-items: center;
        padding: 0.25rem 0.7rem;
        margin: 0 0 0.4rem;
        text-transform: uppercase;
        letter-spacing: 0.14em;
        font-size: 0.66rem;
        font-weight: 700;
        color: var(--primary);
        background: color-mix(in srgb, var(--primary) 12%, transparent);
        border-radius: var(--fc-button-radius, 9999px);
        width: fit-content;
      }
      h1,
      h2 {
        margin: 0 0 0.5rem;
        font-family: var(--fc-font-heading, 'Sora', sans-serif);
        color: var(--foreground);
      }
      .lede,
      p {
        margin: 0;
        color: var(--muted);
        line-height: 1.5;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 1rem;
      }
      .actions,
      .link-list {
        display: grid;
        gap: 0.75rem;
      }
      .metric-pair {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        align-items: baseline;
        padding: 0.5rem 0;
        border-bottom: 1px solid
          color-mix(in srgb, var(--border) 35%, transparent);
      }
      .metric-pair:last-child {
        border-bottom: none;
        padding-bottom: 0;
      }
      .metric-pair span {
        color: var(--muted);
      }
      a {
        color: var(--primary);
        text-decoration: none;
        font-weight: 600;
      }
      .error-copy {
        color: var(--danger, #b91c1c);
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      .retry-btn {
        align-self: flex-start;
        background: transparent;
        color: var(--primary);
        border: 1px solid color-mix(in srgb, var(--primary) 40%, transparent);
        border-radius: var(--fc-button-radius, 9999px);
        padding: 0.35rem 0.9rem;
        font-weight: 600;
        cursor: pointer;
      }
      @media (max-width: 800px) {
        .hero {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class AccountPageComponent implements OnInit {
  readonly tenantContext = inject(TenantContextService);
  private readonly financeService = inject(FinanceService);
  private readonly route = inject(ActivatedRoute);
  readonly summary = signal<FinanceWorkspaceSummary | null>(null);
  readonly loadError = signal<string>('');
  readonly tenantName = computed(
    () => this.tenantContext.activeTenant()?.name ?? 'Active account'
  );
  readonly tenantType = computed(
    () => this.tenantContext.activeTenant()?.type ?? 'Unspecified'
  );

  async ngOnInit() {
    await this.reloadSummary();
  }

  formatCurrency(
    value: number | undefined | null,
    currency: string | null = 'USD'
  ): string {
    if (value == null) return '—';
    currency = currency?.trim().toUpperCase() ?? null;
    if (!currency || !/^[A-Z]{3}$/.test(currency))
      return value.toFixed(2) + ' (currency unresolved)';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(value);
  }

  async reloadSummary(): Promise<void> {
    this.loadError.set('');
    try {
      this.summary.set(
        await this.financeService.getWorkspaceSummary('personal')
      );
    } catch {
      this.summary.set(null);
      this.loadError.set(
        "We couldn't load finance health for this account. Check your connection and try again."
      );
    }
  }

  plansRoute(): string[] {
    return tenantPlansRoute(this.route.snapshot.paramMap.get('tenantId'));
  }

  accountsRoute(section: string): string[] {
    return tenantAccountsRoute(
      this.route.snapshot.paramMap.get('tenantId'),
      'personal',
      section
    );
  }
}
