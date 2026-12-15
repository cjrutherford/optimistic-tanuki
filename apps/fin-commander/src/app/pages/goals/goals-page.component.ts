import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import {
  FinCommanderGoal,
  FinCommanderFundingDirectivePreview,
  FinCommanderPlanStore,
} from '@optimistic-tanuki/fin-commander-data-access';
import { Account, FinanceService } from '@optimistic-tanuki/finance-ui';

function createGoalId(): string {
  return `goal-${Date.now()}-${Math.round(Math.random() * 1000)}`;
}

/**
 * Editor draft holds amounts as dollars for a natural input experience.
 * Amounts are converted to integer cents on save, matching the cents-native
 * {@link FinCommanderGoal} model.
 */
interface GoalDraft {
  id: string;
  planId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  dueDate: string;
  strategy: string;
  fundingAccountId: string;
}

/** Convert a dollar amount to integer cents, guarding against NaN. */
function dollarsToCents(dollars: number): number {
  return Math.round((Number(dollars) || 0) * 100);
}

@Component({
  selector: 'fc-goals-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="page">
      <header class="page-header">
        <span class="eyebrow">Goals</span>
        <h2>Plan targets with visible progress</h2>
      </header>

      <!-- ── GOAL EDITOR ──────────────────────────────────────── -->
      <form class="editor-card" (ngSubmit)="saveGoal()" novalidate>
        <div class="editor-header">
          <span class="editor-eyebrow">New Goal</span>
          <h3 class="editor-title">Create a target</h3>
        </div>

        <div class="editor-grid">
          <div class="field field-wide">
            <label class="field-label" for="name">Goal name</label>
            <input
              id="name"
              class="field-input"
              [(ngModel)]="draft.name"
              (ngModelChange)="onDraftChange()"
              name="name"
              placeholder="e.g., Emergency Fund"
              required
            />
          </div>
          <div class="field">
            <label class="field-label" for="targetAmount">Target amount</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">{{
                accountCurrency(draft.fundingAccountId) || '—'
              }}</span>
              <input
                id="targetAmount"
                class="field-input has-prefix"
                [(ngModel)]="draft.targetAmount"
                (ngModelChange)="onDraftChange()"
                name="targetAmount"
                type="number"
                placeholder="10,000"
                required
              />
            </div>
          </div>
          <div class="field">
            <label class="field-label" for="currentAmount"
              >Current amount</label
            >
            <div class="input-prefix-wrap">
              <span class="input-prefix">{{
                accountCurrency(draft.fundingAccountId) || '—'
              }}</span>
              <input
                id="currentAmount"
                class="field-input has-prefix"
                [(ngModel)]="draft.currentAmount"
                (ngModelChange)="onDraftChange()"
                name="currentAmount"
                type="number"
                placeholder="0"
                required
              />
            </div>
          </div>
          <div class="field">
            <label class="field-label" for="dueDate">Due date</label>
            <input
              id="dueDate"
              class="field-input"
              [(ngModel)]="draft.dueDate"
              (ngModelChange)="onDraftChange()"
              name="dueDate"
              type="date"
              required
            />
          </div>
          <div class="field">
            <label class="field-label" for="fundingAccountId"
              >Funding account</label
            >
            <select
              id="fundingAccountId"
              class="field-input field-select"
              [(ngModel)]="draft.fundingAccountId"
              (ngModelChange)="onDraftChange()"
              name="fundingAccountId"
              required
            >
              <option value="">
                Choose the account dedicated to this goal
              </option>
              @for (account of fundingAccounts(); track account.id) {
              <option [value]="account.id">
                {{ account.name }} ·
                {{ formatAccountBalance(account.balance, account.id) }}
              </option>
              }
            </select>
          </div>
          <div class="field field-wide">
            <label class="field-label" for="strategy">Strategy</label>
            <input
              id="strategy"
              class="field-input"
              [(ngModel)]="draft.strategy"
              (ngModelChange)="onDraftChange()"
              name="strategy"
              placeholder="Save monthly from checking"
              required
            />
          </div>
        </div>

        <div class="editor-footer">
          <div class="editor-footer-hint">
            @if (draftErrors().length > 0) {
            <ul class="hint-errors" role="alert" aria-live="assertive">
              @for (err of draftErrors(); track err) {
              <li>{{ err }}</li>
              }
            </ul>
            } @else if (draft.targetAmount > 0 && draft.currentAmount >= 0) {
            <span class="hint-text">
              Starting at {{ getPreviewPercent() }}% of your target
            </span>
            }
          </div>
          <button
            type="submit"
            class="btn-primary"
            [disabled]="draftErrors().length > 0"
          >
            Save Goal
            <span class="btn-arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </form>

      <p class="sr-status" role="status" aria-live="polite">
        {{ statusMessage() }}
      </p>

      <!-- ── GOALS GRID ────────────────────────────────────────── -->
      @if (goals().length > 0) {
      <div class="goals-grid">
        @for (goal of goals(); track goal.id; let i = $index) {
        <article class="goal-card" [style.animation-delay]="i * 0.07 + 's'">
          <div class="goal-header">
            <strong class="goal-name">{{ goal.name }}</strong>
            <span
              class="goal-progress-badge"
              [class.complete]="getProgressPercent(goal) >= 100"
            >
              {{ getProgressPercent(goal) }}%
            </span>
          </div>

          <!-- Progress bar -->
          <div class="progress-track">
            <div
              class="progress-fill"
              [style.width.%]="getProgressPercent(goal)"
              [class.complete]="getProgressPercent(goal) >= 100"
            ></div>
          </div>

          <div class="goal-body">
            <div class="goal-amounts">
              <div class="amount-current">
                <span class="amount-label">Current</span>
                <span class="amount-value current">{{
                  formatCurrency(goal.currentAmountCents, goal.fundingAccountId)
                }}</span>
              </div>
              <div class="amount-sep">of</div>
              <div class="amount-target">
                <span class="amount-label">Target</span>
                <span class="amount-value">{{
                  formatCurrency(goal.targetAmountCents, goal.fundingAccountId)
                }}</span>
              </div>
            </div>

            @if (goal.strategy) {
            <p class="goal-strategy">{{ goal.strategy }}</p>
            } @if (goal.fundingDirective; as directive) {
            <section class="funding-directive" aria-label="Funding directive">
              <span class="directive-eyebrow">Funding directive</span>
              <strong
                >Fund monthly:
                {{
                  formatCurrency(
                    directive.requiredMonthlyContributionCents,
                    directive.fundingAccountId
                  )
                }}</strong
              >
              <span>
                {{ directive.fundingAccountName }} holds
                {{
                  formatCurrency(
                    directive.fundingAccountBalanceCents,
                    directive.fundingAccountId
                  )
                }}
                ·
                {{
                  formatCurrency(
                    directive.remainingAmountCents,
                    directive.fundingAccountId
                  )
                }}
                remaining · {{ directive.monthsRemaining }} months remaining
              </span>
              @if (previewFor(goal.id); as preview) {
              <div class="approval-preview" role="status">
                <strong
                  >Ready to schedule
                  {{
                    formatCurrency(
                      preview.amountCents,
                      preview.fundingAccountId
                    )
                  }}
                  {{ preview.cadence }}</strong
                >
                <span
                  >Starts {{ formatDate(preview.startDate) }} from
                  {{ preview.fundingAccountName }}.</span
                >
                <span>Forecast only — no transaction or balance change.</span>
                <button
                  type="button"
                  class="btn-primary"
                  [disabled]="fundingBusyGoalId() === goal.id"
                  (click)="approveFunding(goal.id)"
                >
                  Approve funding instruction
                </button>
              </div>
              } @else {
              <button
                type="button"
                class="btn-ghost"
                [disabled]="fundingBusyGoalId() === goal.id"
                (click)="previewFunding(goal.id)"
              >
                Preview funding instruction
              </button>
              }
            </section>
            } @else if (goal.fundingAccountId) {
            <p class="funding-unavailable">
              Funding account data is unavailable. Re-select an active tenant
              account.
            </p>
            }
            <span class="goal-due">
              <span class="due-icon">◷</span>
              Due {{ formatDate(goal.dueDate) }}
            </span>
          </div>

          <div class="goal-footer">
            @if (pendingDeleteId() === goal.id) {
            <span class="confirm-prompt" role="alert"> Delete this goal? </span>
            <button type="button" class="btn-ghost" (click)="cancelDelete()">
              Cancel
            </button>
            <button
              type="button"
              class="btn-danger"
              (click)="confirmDelete(goal.id)"
            >
              Confirm remove
            </button>
            } @else {
            <button
              type="button"
              class="btn-danger"
              (click)="requestDelete(goal.id)"
              [attr.aria-label]="'Remove goal ' + goal.name"
            >
              Remove
            </button>
            }
          </div>
        </article>
        }
      </div>
      } @else {
      <div class="goals-empty">
        <span class="empty-glyph">◎</span>
        <p>No goals yet. Create your first target above.</p>
      </div>
      }
    </section>
  `,
  styles: [
    `
      @keyframes cardReveal {
        from {
          opacity: 0;
          transform: translateY(14px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .page {
        display: grid;
        gap: 1.75rem;
      }

      .page-header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .eyebrow {
        display: inline-flex;
        align-items: center;
        padding: 0.25rem 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.16em;
        font-size: 0.62rem;
        font-weight: 700;
        color: var(--primary);
        background: color-mix(in srgb, var(--primary) 12%, transparent);
        border-radius: var(--fc-button-radius, 9999px);
      }

      h2 {
        margin: 0;
        font-family: var(--fc-font-heading, 'Sora', sans-serif);
        font-size: clamp(1.2rem, 2.5vw, 1.5rem);
        font-weight: 700;
        color: var(--foreground);
      }

      /* ─── EDITOR CARD ──────────────────────────────────────── */
      .editor-card {
        background: color-mix(in srgb, var(--surface) 90%, transparent);
        backdrop-filter: blur(14px);
        border: var(--fc-border-width, 2px) solid
          color-mix(in srgb, var(--border) 50%, transparent);
        border-radius: var(--fc-card-radius, 18px);
        overflow: hidden;
        box-shadow: var(--fc-card-shadow, 0 20px 40px rgba(4, 16, 28, 0.24));
      }

      .editor-header {
        padding: 1.25rem 1.5rem;
        border-bottom: 1px solid
          color-mix(in srgb, var(--border) 35%, transparent);
        background: color-mix(in srgb, var(--primary) 4%, transparent);
        display: grid;
        gap: 0.2rem;
      }

      .editor-eyebrow {
        font-size: 0.62rem;
        text-transform: uppercase;
        letter-spacing: 0.14em;
        font-weight: 700;
        color: var(--primary);
      }

      .editor-title {
        margin: 0;
        font-family: var(--fc-font-heading, 'Sora', sans-serif);
        font-size: 1rem;
        font-weight: 700;
        color: var(--foreground);
      }

      .editor-grid {
        display: grid;
        gap: 1.1rem;
        grid-template-columns: repeat(2, 1fr);
        padding: 1.5rem;
      }

      .field {
        display: grid;
        gap: 0.4rem;
      }

      .field-wide {
        grid-column: span 2;
      }

      .field-label {
        font-size: 0.68rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--muted);
      }

      .field-input {
        width: 100%;
        padding: 0.8rem 1rem;
        border-radius: var(--fc-input-radius, 14px);
        border: var(--fc-border-width, 2px) solid
          color-mix(in srgb, var(--border) 55%, transparent);
        background: color-mix(in srgb, var(--surface) 75%, transparent);
        color: var(--foreground);
        font: inherit;
        font-size: 0.9rem;
        transition: border-color 0.2s ease, box-shadow 0.2s ease;
        outline: none;

        &:focus {
          border-color: var(--primary);
          box-shadow: 0 0 0 3px
            color-mix(in srgb, var(--primary) 18%, transparent);
        }

        &::placeholder {
          color: color-mix(in srgb, var(--muted) 55%, transparent);
        }

        &.has-prefix {
          padding-left: 3.5rem;
        }
      }

      .input-prefix-wrap {
        position: relative;
      }

      .input-prefix {
        position: absolute;
        left: 0.9rem;
        top: 50%;
        transform: translateY(-50%);
        font-size: 0.9rem;
        font-weight: 600;
        color: var(--muted);
        pointer-events: none;
        z-index: 1;
      }

      .editor-footer {
        padding: 1rem 1.5rem;
        border-top: 1px solid color-mix(in srgb, var(--border) 35%, transparent);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .editor-footer-hint {
        flex: 1;
      }

      .hint-text {
        font-size: 0.78rem;
        color: var(--muted);
        font-style: italic;
      }

      .hint-errors {
        list-style: disc inside;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 0.25rem;
        font-size: 0.78rem;
        color: var(--danger, #dc2626);
      }

      .sr-status {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      .confirm-prompt {
        margin-right: auto;
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--danger, #dc2626);
      }

      .btn-ghost {
        padding: 0.5rem 1.1rem;
        background: transparent;
        color: var(--foreground);
        font-size: 0.74rem;
        font-weight: 600;
        border: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
        border-radius: var(--fc-button-radius, 9999px);
        cursor: pointer;
        margin-right: 0.5rem;
        transition: var(--fc-transition);

        &:hover {
          border-color: var(--primary);
          color: var(--primary);
        }
      }

      .btn-primary {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.8rem 1.75rem;
        background: var(--primary);
        color: var(--background);
        font-family: var(--fc-font-heading, 'Sora', sans-serif);
        font-size: 0.88rem;
        font-weight: 700;
        border: none;
        border-radius: var(--fc-button-radius, 9999px);
        cursor: pointer;
        transition: var(
          --fc-transition,
          all 0.22s cubic-bezier(0.16, 1, 0.3, 1)
        );

        &:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 6px 18px
            color-mix(in srgb, var(--primary) 38%, transparent);
        }

        &:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
      }

      .btn-arrow {
        font-size: 1rem;
      }

      /* ─── GOALS GRID ───────────────────────────────────────── */
      .goals-grid {
        display: grid;
        gap: 1rem;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      }

      .goal-card {
        display: grid;
        gap: 0.85rem;
        padding: 1.35rem;
        background: color-mix(in srgb, var(--surface) 88%, transparent);
        backdrop-filter: blur(10px);
        border: 1px solid color-mix(in srgb, var(--border) 50%, transparent);
        border-radius: var(--fc-card-radius, 18px);
        transition: var(
          --fc-transition,
          all 0.22s cubic-bezier(0.16, 1, 0.3, 1)
        );
        animation: cardReveal 0.55s
          var(--fc-transition-easing, cubic-bezier(0.16, 1, 0.3, 1)) both;

        &:hover {
          transform: translateY(-4px);
          box-shadow: var(--fc-card-shadow, 0 20px 40px rgba(4, 16, 28, 0.24));
          border-color: color-mix(in srgb, var(--primary) 35%, transparent);
        }
      }

      .goal-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 0.75rem;
      }

      .goal-name {
        font-family: var(--fc-font-heading, 'Sora', sans-serif);
        font-size: 1rem;
        font-weight: 700;
        color: var(--foreground);
        line-height: 1.3;
      }

      .goal-progress-badge {
        flex-shrink: 0;
        padding: 0.28rem 0.7rem;
        background: color-mix(in srgb, var(--primary) 12%, transparent);
        color: var(--primary);
        font-size: 0.72rem;
        font-weight: 700;
        border-radius: var(--fc-button-radius, 9999px);

        &.complete {
          background: color-mix(
            in srgb,
            var(--success, #22c55e) 15%,
            transparent
          );
          color: var(--success, #22c55e);
        }
      }

      /* ─── PROGRESS BAR ─────────────────────────────────────── */
      .progress-track {
        height: 6px;
        background: color-mix(in srgb, var(--border) 40%, transparent);
        border-radius: 999px;
        overflow: hidden;
      }

      .progress-fill {
        height: 100%;
        background: linear-gradient(
          90deg,
          var(--primary),
          color-mix(in srgb, var(--primary) 75%, var(--success, #22c55e))
        );
        border-radius: 999px;
        transition: width 0.6s cubic-bezier(0.16, 1, 0.3, 1);

        &.complete {
          background: linear-gradient(
            90deg,
            var(--primary),
            var(--success, #22c55e)
          );
        }
      }

      /* ─── GOAL BODY ────────────────────────────────────────── */
      .goal-body {
        display: grid;
        gap: 0.6rem;
      }

      .goal-amounts {
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }

      .amount-current,
      .amount-target {
        display: grid;
        gap: 0.1rem;
      }

      .amount-label {
        font-size: 0.6rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        font-weight: 600;
        color: var(--muted);
      }

      .amount-value {
        font-family: var(--fc-font-heading, 'Sora', sans-serif);
        font-size: 1.15rem;
        font-weight: 700;
        color: var(--foreground);
        font-variant-numeric: tabular-nums;

        &.current {
          color: var(--primary);
        }
      }

      .amount-sep {
        font-size: 0.75rem;
        color: var(--muted);
        padding-top: 1rem;
      }

      .goal-strategy {
        margin: 0;
        font-size: 0.82rem;
        color: var(--muted);
        line-height: 1.5;
      }

      .funding-directive {
        display: grid;
        gap: 0.2rem;
        padding: 0.85rem;
        border: 1px solid color-mix(in srgb, var(--primary) 45%, transparent);
        border-radius: 0.75rem;
        background: color-mix(in srgb, var(--primary) 10%, transparent);
        color: var(--muted);
        font-size: 0.86rem;
      }

      .funding-directive strong {
        color: var(--foreground);
        font-size: 1rem;
      }
      .approval-preview {
        display: grid;
        gap: 0.45rem;
        padding-top: 0.7rem;
        border-top: 1px solid
          color-mix(in srgb, var(--primary) 25%, transparent);
      }
      .approval-preview .btn-primary,
      .funding-directive .btn-ghost {
        justify-self: start;
        margin: 0.25rem 0 0;
      }
      .directive-eyebrow {
        color: var(--primary);
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }
      .funding-unavailable {
        color: var(--warning);
        font-size: 0.85rem;
      }

      .goal-due {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.72rem;
        color: var(--muted);
        font-weight: 500;
      }

      .due-icon {
        opacity: 0.7;
        font-size: 0.85rem;
      }

      .goal-footer {
        padding-top: 0.5rem;
        border-top: 1px solid color-mix(in srgb, var(--border) 25%, transparent);
        display: flex;
        justify-content: flex-end;
      }

      .btn-danger {
        padding: 0.5rem 1.1rem;
        background: color-mix(in srgb, var(--danger, #dc2626) 10%, transparent);
        color: var(--danger, #dc2626);
        font-size: 0.74rem;
        font-weight: 600;
        border: 1px solid
          color-mix(in srgb, var(--danger, #dc2626) 25%, transparent);
        border-radius: var(--fc-button-radius, 9999px);
        cursor: pointer;
        transition: var(
          --fc-transition,
          all 0.22s cubic-bezier(0.16, 1, 0.3, 1)
        );

        &:hover {
          background: var(--danger, #dc2626);
          color: #fff;
          border-color: var(--danger, #dc2626);
        }
      }

      /* ─── EMPTY STATE ──────────────────────────────────────── */
      .goals-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
        padding: 3rem 2rem;
        text-align: center;
        background: color-mix(in srgb, var(--surface) 85%, transparent);
        border: 1px dashed color-mix(in srgb, var(--border) 50%, transparent);
        border-radius: var(--fc-card-radius, 18px);

        p {
          margin: 0;
          font-size: 0.9rem;
          color: var(--muted);
        }
      }

      .empty-glyph {
        font-size: 2rem;
        color: var(--primary);
        opacity: 0.4;
      }

      /* ─── RESPONSIVE ───────────────────────────────────────── */
      @media (max-width: 640px) {
        .editor-grid {
          grid-template-columns: 1fr;
        }

        .field-wide {
          grid-column: span 1;
        }

        .goals-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class GoalsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(FinCommanderPlanStore);
  private readonly finance = inject(FinanceService);
  private readonly routePlanId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('planId'))),
    { initialValue: this.route.snapshot.paramMap.get('planId') }
  );

  readonly goals = signal<FinCommanderGoal[]>([]);
  readonly pendingDeleteId = signal<string | null>(null);
  readonly statusMessage = signal('');
  readonly fundingAccounts = signal<Account[]>([]);
  readonly fundingPreview = signal<FinCommanderFundingDirectivePreview | null>(
    null
  );
  readonly fundingBusyGoalId = signal<string | null>(null);
  // Re-evaluate `draftErrors` whenever the draft mutates by bumping this tick.
  readonly draftVersion = signal(0);
  readonly draftErrors = computed(() => {
    this.draftVersion();
    const errors: string[] = [];
    if (!this.draft.name.trim()) errors.push('Goal name is required.');
    if (!(this.draft.targetAmount > 0))
      errors.push('Target amount must be greater than zero.');
    if (this.draft.currentAmount < 0)
      errors.push('Current amount cannot be negative.');
    if (this.draft.currentAmount > this.draft.targetAmount)
      errors.push('Current amount cannot exceed the target.');
    if (!this.draft.dueDate) errors.push('Due date is required.');
    if (!this.draft.fundingAccountId)
      errors.push('A funding account is required.');
    if (!this.draft.strategy.trim()) errors.push('Strategy is required.');
    return errors;
  });
  private planId = '';

  draft: GoalDraft = {
    id: 'goal-new',
    planId: this.planId,
    name: '',
    targetAmount: 0,
    currentAmount: 0,
    dueDate: new Date().toISOString().slice(0, 10),
    strategy: '',
    fundingAccountId: '',
  };

  constructor() {
    effect(() => {
      this.store.getScope();
      this.planId = this.routePlanId() ?? this.store.listPlans()[0]?.id ?? '';
      this.resetDraft();
      untracked(() => {
        this.loadGoals();
        void this.loadFundingAccounts();
        void this.store.refreshGoals(this.planId).then(() => this.loadGoals());
      });
    });
  }

  getProgressPercent(goal: FinCommanderGoal): number {
    if (!goal.targetAmountCents) return 0;
    return Math.min(
      100,
      Math.round((goal.currentAmountCents / goal.targetAmountCents) * 100)
    );
  }

  getPreviewPercent(): number {
    if (!this.draft.targetAmount) return 0;
    return Math.min(
      100,
      Math.round((this.draft.currentAmount / this.draft.targetAmount) * 100)
    );
  }

  accountCurrency(id?: string | null): string | null {
    const code = this.fundingAccounts()
      .find((a) => a.id === id)
      ?.currency?.trim()
      .toUpperCase();
    return code && /^[A-Z]{3}$/.test(code) ? code : null;
  }

  formatCurrency(amountCents: number, id?: string | null): string {
    return this.formatAccountBalance(Number(amountCents) / 100, id);
  }

  formatAccountBalance(balance: number, id?: string | null): string {
    const currency = this.accountCurrency(id);
    if (!Number.isFinite(Number(balance))) return '—';
    if (!currency) return Number(balance).toFixed(2) + ' (currency unknown)';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(balance));
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  async saveGoal(): Promise<void> {
    this.bumpDraft();
    if (this.draftErrors().length > 0) return;
    const goal: FinCommanderGoal = {
      id: createGoalId(),
      planId: this.draft.planId,
      name: this.draft.name,
      targetAmountCents: dollarsToCents(this.draft.targetAmount),
      currentAmountCents: dollarsToCents(this.draft.currentAmount),
      dueDate: this.draft.dueDate,
      strategy: this.draft.strategy,
      fundingAccountId: this.draft.fundingAccountId,
    };
    await this.store.saveGoal(goal);
    this.statusMessage.set(`Goal "${this.draft.name.trim()}" saved.`);
    this.resetDraft();
    this.loadGoals();
  }

  requestDelete(goalId: string) {
    this.pendingDeleteId.set(goalId);
  }

  cancelDelete() {
    this.pendingDeleteId.set(null);
  }

  async confirmDelete(goalId: string): Promise<void> {
    const removed = this.goals().find((goal) => goal.id === goalId);
    await this.store.deleteGoal(goalId);
    this.pendingDeleteId.set(null);
    this.statusMessage.set(
      removed ? `Removed goal "${removed.name}".` : 'Goal removed.'
    );
    this.loadGoals();
  }

  async previewFunding(goalId: string): Promise<void> {
    this.fundingBusyGoalId.set(goalId);
    try {
      const preview = await this.store.previewFundingDirective(goalId);
      this.fundingPreview.set(preview);
      this.statusMessage.set(
        preview
          ? 'Review the funding instruction before approval. It will not move money.'
          : 'A funding instruction is unavailable until this goal has an active funding account.'
      );
    } catch {
      this.statusMessage.set('Unable to preview this funding instruction.');
    } finally {
      this.fundingBusyGoalId.set(null);
    }
  }

  async approveFunding(goalId: string): Promise<void> {
    this.fundingBusyGoalId.set(goalId);
    try {
      const directive = await this.store.approveFundingDirective(goalId);
      this.statusMessage.set(
        `Funding instruction approved. ${this.formatCurrency(
          directive.amountCents,
          directive.fundingAccountId
        )} is forecast monthly; no money was moved.`
      );
      this.fundingPreview.set(null);
    } catch {
      this.statusMessage.set('Unable to approve this funding instruction.');
    } finally {
      this.fundingBusyGoalId.set(null);
    }
  }

  previewFor(goalId: string): FinCommanderFundingDirectivePreview | null {
    const preview = this.fundingPreview();
    return preview?.goalId === goalId ? preview : null;
  }

  /** Bump the draft version signal so `draftErrors` re-evaluates after ngModel writes. */
  onDraftChange() {
    this.bumpDraft();
  }

  private bumpDraft() {
    this.draftVersion.update((value) => value + 1);
  }

  /** @deprecated Use {@link requestDelete} + {@link confirmDelete}; kept for backwards compatibility in tests. */
  async deleteGoal(goalId: string): Promise<void> {
    await this.confirmDelete(goalId);
  }

  private loadGoals() {
    this.goals.set(this.planId ? this.store.listGoals(this.planId) : []);
  }

  private resetDraft() {
    this.draft = {
      id: 'goal-new',
      planId: this.planId,
      name: '',
      targetAmount: 0,
      currentAmount: 0,
      dueDate: new Date().toISOString().slice(0, 10),
      strategy: '',
      fundingAccountId: '',
    };
    this.bumpDraft();
  }

  private async loadFundingAccounts() {
    this.fundingAccounts.set(
      (await this.finance.getAccounts()).filter((account) => account.isActive)
    );
  }
}
