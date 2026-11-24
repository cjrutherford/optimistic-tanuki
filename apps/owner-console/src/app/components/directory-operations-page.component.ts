import { DirectoryAdminService } from '../services/directory-admin.service';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import type {
  DirectoryOperatingControl,
  DirectoryOperatingControlKey,
  DirectoryOpsMetrics,
} from '@optimistic-tanuki/social-contracts/directory';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  IconComponent,
} from '@optimistic-tanuki/common-ui';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';

export const CONTROL_LABELS: Record<DirectoryOperatingControlKey, string> = {
  provider_acquisition: 'Provider acquisition',
  export_worker: 'Export worker',
  taxonomy_worker: 'Taxonomy worker',
};

/**
 * Operator operations page: restricted health numbers plus the pause and
 * resume controls. Directory owns every number; a section it could not
 * collect is shown as unavailable rather than as zero.
 */
@Component({
  selector: 'app-directory-operations-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    IconComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './directory-operations-page.component.html',
  styleUrls: ['./directory-operations-page.component.scss'],
})
export class DirectoryOperationsPageComponent implements OnInit {
  private readonly admin = inject(DirectoryAdminService);
  private readonly confirm = inject(OwnerConfirmService);

  metrics: DirectoryOpsMetrics | null = null;
  controls: DirectoryOperatingControl[] = [];
  loading = false;
  failed = false;
  message = '';
  busy: string | null = null;
  reasons: Record<string, string> = {};
  reasonErrors: Record<string, boolean> = {};
  readonly queueNames = ['export', 'taxonomy', 'withdrawal'] as const;

  ngOnInit(): void {
    this.load(true);
  }

  refresh(): void {
    this.message = '';
    this.load(!this.metrics);
  }

  private load(initial = false): void {
    if (initial) this.loading = true;
    this.failed = false;
    let pending = 2;
    const done = () => {
      if (--pending === 0) this.loading = false;
    };
    this.admin.getOperationsMetrics<DirectoryOpsMetrics>().subscribe({
      next: (m) => {
        this.metrics = m;
        done();
      },
      error: () => {
        this.failed = true;
        done();
      },
    });
    this.loadControls(done);
  }

  private loadControls(done?: () => void): void {
    this.admin
      .listOperatingControls<{ controls: DirectoryOperatingControl[] }>()
      .subscribe({
        next: (r) => {
          this.controls = r.controls ?? [];
          done?.();
        },
        error: () => {
          this.failed = true;
          done?.();
        },
      });
  }

  label(key: string): string {
    return CONTROL_LABELS[key as DirectoryOperatingControlKey] ?? key;
  }

  async pause(control: DirectoryOperatingControl): Promise<void> {
    const reason = (this.reasons[control.key] ?? '').trim();
    if (!reason || reason.length > 500) {
      this.reasonErrors[control.key] = true;
      this.message = `Give a reason (up to 500 characters) before pausing ${this.label(
        control.key
      ).toLowerCase()}.`;
      return;
    }
    this.reasonErrors[control.key] = false;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: `Pause ${this.label(control.key).toLowerCase()}`,
      body: 'Its background work stops until you resume it. The reason is recorded.',
      confirmLabel: 'Pause',
      destructive: true,
    });
    if (!confirmed) return;
    this.submit(control, true, reason);
  }

  async resume(control: DirectoryOperatingControl): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: `Resume ${this.label(control.key).toLowerCase()}`,
      body: 'Its background work starts again.',
      confirmLabel: 'Resume',
    });
    if (!confirmed) return;
    this.submit(control, false, null);
  }

  private submit(
    control: DirectoryOperatingControl,
    paused: boolean,
    reason: string | null
  ): void {
    if (this.busy) return;
    this.busy = control.key;
    this.message = '';
    this.admin
      .setOperatingControl<DirectoryOperatingControl>(control.key, {
        paused,
        ...(reason ? { reason } : {}),
        expectedVersion: control.version,
      })
      .subscribe({
        next: (updated) => {
          this.busy = null;
          this.reasons[control.key] = '';
          this.controls = this.controls.map((c) =>
            c.key === updated.key ? updated : c
          );
          this.message = `${this.label(control.key)} ${
            paused ? 'paused' : 'resumed'
          }.`;
          this.load();
        },
        error: (error: HttpErrorResponse) => {
          this.busy = null;
          if (
            error?.status === 409 &&
            (error.error?.code ?? error.error?.response?.code) ===
              'stale_version'
          ) {
            this.message = `${this.label(
              control.key
            )} was changed by someone else. The latest state is shown; check it and try again.`;
            this.load();
            return;
          }
          this.message =
            error?.status === 400
              ? 'The change was refused. Check the reason.'
              : 'The change could not be saved. Try again.';
        },
      });
  }

  unavailable(section: unknown): boolean {
    return section === null || section === undefined;
  }

  money(cents: number): string {
    return `$${(cents / 100).toFixed(2)}`;
  }

  statuses(byStatus: Record<string, number>): [string, number][] {
    return Object.entries(byStatus);
  }

  when(value: string | null): string {
    return value ?? 'never';
  }
}
