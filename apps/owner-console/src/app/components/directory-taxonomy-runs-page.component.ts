import { DirectoryAdminService } from '../services/directory-admin.service';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import {
  TAXONOMY_APPLY_CONFIRMATION,
  type TaxonomyMappingList,
  type TaxonomyRunRecord,
  type TaxonomyRunScope,
} from '@optimistic-tanuki/social-contracts/directory';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  IconComponent,
} from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';

export const TAXONOMY_POLL_MS = 3000;
export const TAXONOMY_ROLLBACK_CONFIRMATION = 'ROLLBACK';
const ACTIVE = ['pending', 'running', 'rolling_back'];

/**
 * Reclassification runs. A dry run plans the change and writes nothing; an apply names the plan hash of a
 * completed dry run and needs a typed confirmation; a completed apply can be rolled back. Runs are processed by a
 * background worker, so the list refreshes itself while any run is in flight.
 */
@Component({
  selector: 'app-directory-taxonomy-runs-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    IconComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
    TextInputComponent,
  ],
  templateUrl: './directory-taxonomy-runs-page.component.html',
  styleUrls: ['./directory-taxonomy-runs-page.component.scss'],
})
export class DirectoryTaxonomyRunsPageComponent implements OnInit, OnDestroy {
  private readonly admin = inject(DirectoryAdminService);
  private readonly confirm = inject(OwnerConfirmService);

  readonly applyWord = TAXONOMY_APPLY_CONFIRMATION;
  readonly rollbackWord = TAXONOMY_ROLLBACK_CONFIRMATION;
  mappings: TaxonomyMappingList = { versions: [], available: [] };
  runs: TaxonomyRunRecord[] = [];
  loading = false;
  loadError = '';
  busy = false;
  message = '';
  scope: TaxonomyRunScope = 'town';
  version = '';
  townInput = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  // One id per attempt: a retry after a network error replays instead of duplicating.
  private readonly ids = new Map<string, string>();

  ngOnInit(): void {
    this.loadMappings();
    this.load(true);
  }

  ngOnDestroy(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  async deactivateMapping(id: string): Promise<void> {
    if (this.busy) return;
    const { confirmed, reason } = await this.confirm.confirm({
      level: 'reason',
      title: `Deactivate mapping ${id}`,
      body: 'New runs stop using this version. Listings already classified keep their categories. It is refused when the version is the only active one and its policy does not allow a fallback.',
      confirmLabel: 'Deactivate',
      destructive: true,
    });
    if (!confirmed || !reason) return;
    this.changeMapping('deactivate', id, { reason }, 'deactivated');
  }

  async activateMapping(id: string): Promise<void> {
    if (this.busy) return;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: `Activate mapping ${id}`,
      body: 'New runs may use this version again.',
      confirmLabel: 'Activate',
    });
    if (!confirmed) return;
    this.changeMapping('activate', id, {}, 'activated');
  }

  private changeMapping(
    action: 'deactivate' | 'activate',
    id: string,
    body: object,
    done: string
  ): void {
    this.busy = true;
    this.message = '';
    const call =
      action === 'deactivate'
        ? this.admin.deactivateTaxonomyMapping<unknown>(id, body)
        : this.admin.activateTaxonomyMapping<unknown>(id, body);
    call.subscribe({
      next: () => {
        this.busy = false;
        this.message = `Mapping ${id} ${done}.`;
        this.loadMappings();
      },
      error: (err: { status?: number; error?: { detail?: string } }) => {
        this.busy = false;
        this.message =
          err?.error?.detail === 'unmapped_policy_excludes'
            ? `Mapping ${id} is the only active version and its unmapped policy does not allow a fallback, so it cannot be deactivated.`
            : `Mapping ${id} could not be ${done}.`;
      },
    });
  }

  inFlight(): boolean {
    return this.runs.some((r) => ACTIVE.includes(r.status));
  }

  private loadMappings(): void {
    this.admin.listTaxonomyMappings<TaxonomyMappingList>().subscribe({
      next: (result) => {
        this.mappings = result;
        if (!this.version)
          this.version =
            result.versions.find((v) => v.active)?.id ??
            result.available[0]?.id ??
            '';
      },
      error: () => {
        this.message = 'Mapping versions are unavailable.';
      },
    });
  }

  private load(initial = false): void {
    if (initial) this.loading = true;
    this.admin.listTaxonomyRuns<{ runs: TaxonomyRunRecord[] }>(25).subscribe({
      next: (result) => {
        this.loading = false;
        this.loadError = '';
        this.runs = result.runs ?? [];
        this.schedule();
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Runs are unavailable.';
        this.schedule();
      },
    });
  }

  retryLoad(): void {
    this.loadError = '';
    this.load(true);
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.stopped || !this.inFlight()) return;
    this.timer = setTimeout(() => this.load(), TAXONOMY_POLL_MS);
  }

  private idFor(key: string): string {
    const id = this.ids.get(key) ?? crypto.randomUUID();
    this.ids.set(key, id);
    return id;
  }

  private failed(key: string, error: HttpErrorResponse, what: string): void {
    this.busy = false;
    if (error?.status === 409 || error?.status === 400) this.ids.delete(key);
    this.message =
      error?.status === 409
        ? `${what} was refused: it conflicts with the current state (another run may be active, or the plan has moved).`
        : error?.status === 400
        ? `${what} was refused. Check the inputs and the typed confirmation.`
        : `${what} could not be recorded. Try again.`;
  }

  setVersion(event: Event): void {
    this.version = (event.target as HTMLSelectElement).value;
  }

  setScope(scope: TaxonomyRunScope): void {
    this.scope = scope;
    this.ids.clear();
  }

  async install(activate: boolean): Promise<void> {
    if (this.busy || !this.version) return;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: `Install mapping ${this.version}`,
      body: activate
        ? 'This installs the version and makes it active for new runs.'
        : 'This installs the version without activating it.',
      confirmLabel: 'Install',
    });
    if (!confirmed) return;
    this.busy = true;
    this.message = '';
    this.admin
      .installTaxonomyMappings<{ replayed: boolean }>({
        version: this.version,
        activate,
      })
      .subscribe({
        next: (result) => {
          this.busy = false;
          this.message = result.replayed
            ? 'That mapping version is already installed.'
            : 'Mapping version installed.';
          this.loadMappings();
        },
        error: (error: HttpErrorResponse) =>
          this.failed('install', error, 'The install'),
      });
  }

  dryRun(townId: string, reason: string): void {
    if (this.busy) return;
    if (
      !this.version ||
      !reason.trim() ||
      (this.scope === 'town' && !townId.trim())
    ) {
      this.message =
        'A mapping version, a reason, and a town id (for a town run) are required.';
      return;
    }
    const key = `dry:${this.version}:${
      this.scope
    }:${townId.trim()}:${reason.trim()}`;
    this.busy = true;
    this.message = '';
    this.admin
      .startTaxonomyRun<{ replayed: boolean; run: TaxonomyRunRecord }>({
        id: this.idFor(key),
        mappingVersion: this.version,
        scope: this.scope,
        ...(this.scope === 'town' ? { townId: townId.trim() } : {}),
        mode: 'dry_run',
        reason: reason.trim(),
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.ids.delete(key);
          this.message = 'Dry run queued. Nothing is changed by a dry run.';
          this.load();
        },
        error: (error: HttpErrorResponse) =>
          this.failed(key, error, 'The dry run'),
      });
  }

  canApply(r: TaxonomyRunRecord): boolean {
    return r.mode === 'dry_run' && r.status === 'complete' && !!r.planHash;
  }

  canCancel(r: TaxonomyRunRecord): boolean {
    return r.status === 'pending' || r.status === 'running';
  }

  canRollback(r: TaxonomyRunRecord): boolean {
    return r.mode === 'apply' && r.status === 'complete';
  }

  async apply(r: TaxonomyRunRecord, reason: string): Promise<void> {
    if (this.busy || !this.canApply(r)) return;
    if (!reason.trim()) {
      this.message = 'A reason is required to apply a plan.';
      return;
    }
    const { confirmed } = await this.confirm.confirm({
      level: 'typed',
      title: 'Apply this plan',
      body: 'This rewrites the category of the listings in the plan. It stops with no changes if the data has moved since the plan. A completed apply can be rolled back.',
      confirmLabel: 'Apply this plan',
      typedPhrase: this.applyWord,
      destructive: true,
    });
    if (!confirmed) return;
    const key = `apply:${r.id}`;
    this.busy = true;
    this.message = '';
    this.admin
      .startTaxonomyRun<{ replayed: boolean; run: TaxonomyRunRecord }>({
        id: this.idFor(key),
        mappingVersion: r.mappingVersion,
        scope: r.scope,
        ...(r.townId ? { townId: r.townId } : {}),
        mode: 'apply',
        reason: reason.trim(),
        expectedPlanHash: r.planHash,
        confirm: this.applyWord,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.ids.delete(key);
          this.message =
            'Apply queued. It runs in the background and can be cancelled or rolled back.';
          this.load();
        },
        error: (error: HttpErrorResponse) =>
          this.failed(key, error, 'The apply'),
      });
  }

  async cancel(r: TaxonomyRunRecord, reason: string): Promise<void> {
    if (this.busy || !this.canCancel(r)) return;
    if (!reason.trim()) {
      this.message = 'A reason is required to cancel.';
      return;
    }
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Cancel run',
      body: 'The run stops after its current batch.',
      confirmLabel: 'Cancel run',
      destructive: true,
    });
    if (!confirmed) return;
    const key = `cancel:${r.id}`;
    this.busy = true;
    this.admin
      .cancelTaxonomyRun(r.id, {
        reason: reason.trim(),
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.message =
            'Cancel requested. The run stops after its current batch.';
          this.load();
        },
        error: (error: HttpErrorResponse) =>
          this.failed(key, error, 'The cancel'),
      });
  }

  async rollback(r: TaxonomyRunRecord, reason: string): Promise<void> {
    if (this.busy || !this.canRollback(r)) return;
    if (!reason.trim()) {
      this.message = 'A reason is required to roll back.';
      return;
    }
    const { confirmed } = await this.confirm.confirm({
      level: 'typed',
      title: 'Roll back this run',
      body: 'Rows changed by this run are restored. Rows an operator has since changed by hand are left alone.',
      confirmLabel: 'Roll back',
      typedPhrase: this.rollbackWord,
      destructive: true,
    });
    if (!confirmed) return;
    const key = `rollback:${r.id}`;
    this.busy = true;
    this.admin
      .rollbackTaxonomyRun(r.id, {
        reason: reason.trim(),
        confirm: this.rollbackWord,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.message =
            'Rollback started. Rows changed by this run are being restored.';
          this.load();
        },
        error: (error: HttpErrorResponse) =>
          this.failed(key, error, 'The rollback'),
      });
  }

  progressText(r: TaxonomyRunRecord): string {
    if (r.phase === 'rollback')
      return `${r.restoredRows} of ${r.appliedRows} rows restored`;
    if (r.mode === 'apply')
      return `${r.appliedRows} of ${r.changedRows} rows applied`;
    return `${r.scannedRows} rows scanned, ${r.changedRows} would change`;
  }

  badgeTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
    if (status === 'complete') return 'success';
    if (status === 'failed') return 'danger';
    if (ACTIVE.includes(status)) return 'warning';
    return 'neutral';
  }
}
