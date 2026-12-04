import { DirectoryAdminService } from '../services/directory-admin.service';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonComponent, CardComponent } from '@optimistic-tanuki/common-ui';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { Subject, combineLatest, of } from 'rxjs';
import { catchError, map, startWith, switchMap } from 'rxjs/operators';

type Candidate = {
  communityId: string;
  changeToken: string;
  geographyHash: string;
  geoid: string;
  layer: 'place' | 'cousub';
  vintage: string;
  stateFips: string;
  archiveSha256: string;
  reviewContext: {
    name: string;
    city: string;
    adminArea: string;
    countryCode: string;
    localityType: 'city' | 'town';
  };
};
type LockState = {
  locked: boolean;
  townName: string | null;
  lock: {
    lockedAt: string;
    version: number;
    geoid: string;
    source: 'owner_console' | 'manifest';
    lockedBy: string | null;
    reason: string | null;
  } | null;
};
type View = {
  state: 'loading' | 'empty' | 'error' | 'candidate';
  candidate?: Candidate;
};

@Component({
  selector: 'app-boundary-review-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ButtonComponent,
    CardComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './boundary-review-page.component.html',
  styleUrls: ['./boundary-review-page.component.scss'],
})
export class BoundaryReviewPageComponent {
  private readonly admin = inject(DirectoryAdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = inject(OwnerConfirmService);
  private readonly refreshes = new Subject<void>();
  view: View = { state: 'loading' };
  submitting = false;
  townId = '';
  lockState: LockState | null = null;
  lockLoading = false;
  lockError = false;
  lockBusy = false;
  lockMessage = '';
  lockReason = '';
  message = '';
  private pendingRequest?: { key: string; id: string };
  constructor() {
    combineLatest([
      this.route.paramMap,
      this.refreshes.pipe(startWith(undefined)),
    ])
      .pipe(
        switchMap(([params]) => {
          const id = params.get('townId') ?? params.get('communityId');
          this.view = { state: 'loading' };
          const valid =
            !!id &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              id
            );
          this.townId = valid ? id : '';
          if (valid) this.loadLock();
          if (
            !id ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              id
            )
          )
            return of<View>({ state: 'error' });
          return this.admin
            .getBoundaryCandidate<{ candidate: Candidate | null }>(id)
            .pipe(
              map((result) =>
                result.candidate
                  ? { state: 'candidate' as const, candidate: result.candidate }
                  : { state: 'empty' as const }
              ),
              catchError(() => of<View>({ state: 'error' }))
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        this.view = result;
      });
  }
  async recordDecision(
    c: Candidate,
    sourceUrl: string,
    confirmed: boolean
  ): Promise<void> {
    if (!confirmed || !sourceUrl.trim() || this.submitting) {
      this.message =
        'Confirm your comparison and provide an official source URL.';
      return;
    }
    const candidate = {
      communityId: c.communityId,
      changeToken: c.changeToken,
      geographyHash: c.geographyHash,
      geoid: c.geoid,
      layer: c.layer,
      vintage: c.vintage,
      stateFips: c.stateFips,
      archiveSha256: c.archiveSha256,
    };
    const key = JSON.stringify([candidate, sourceUrl]);
    if (!this.pendingRequest || this.pendingRequest.key !== key) {
      if (typeof globalThis.crypto?.randomUUID !== 'function') {
        this.message =
          'A secure browser context is required to record a review.';
        return;
      }
      this.pendingRequest = { key, id: globalThis.crypto.randomUUID() };
    }
    const { confirmed: accepted } = await this.confirm.confirm({
      level: 'plain',
      title: 'Record verification',
      body: `Record that the boundary and identifier for ${c.reviewContext.name} (${c.geoid}) match the official source you entered. This does not install a boundary or release it publicly.`,
      confirmLabel: 'Record verification',
    });
    if (!accepted || this.submitting) return;
    this.submitting = true;
    this.message = 'Recording review…';
    this.admin
      .recordBoundaryDecision<{ recorded: boolean }>(c.communityId, {
        requestId: this.pendingRequest.id,
        decision: 'verified',
        attested: true,
        sourceUrl,
        candidate,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting = false;
          this.message =
            'Review recorded. Boundary installation and public release remain pending.';
        },
        error: () => {
          this.submitting = false;
          this.message =
            'Review could not be recorded. Check the source and refresh the candidate before trying again.';
        },
      });
  }
  loadLock() {
    if (!this.townId) return;
    this.lockLoading = true;
    this.lockError = false;
    this.admin
      .getBoundaryLock<LockState>(this.townId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => {
          this.lockLoading = false;
          this.lockState = state;
        },
        error: () => {
          this.lockLoading = false;
          this.lockError = true;
        },
      });
  }
  async lock() {
    const name = this.lockState?.townName;
    const reason = this.lockReason.trim();
    if (this.lockBusy || !name) return;
    if (!reason) {
      this.lockMessage = 'A lock needs a reason.';
      return;
    }
    const { confirmed } = await this.confirm.confirm({
      level: 'typed',
      title: 'Lock town boundary',
      body: `Locking pins the boundary ${name} serves now and keeps it through recovery. Type the town name to continue.`,
      confirmLabel: 'Lock boundary',
      typedPhrase: name,
      destructive: true,
    });
    if (!confirmed) return;
    this.changeLock('lockBoundary', reason, 'Boundary locked.');
  }
  async unlock() {
    if (this.lockBusy) return;
    const { confirmed, reason } = await this.confirm.confirm({
      level: 'reason',
      title: 'Unlock town boundary',
      body: 'Unlocking returns the town to boundary review. Its boundary-dependent searches stay pending until it is verified again.',
      confirmLabel: 'Unlock boundary',
      destructive: true,
    });
    if (!confirmed || !reason) return;
    this.changeLock('unlockBoundary', reason, 'Boundary unlocked.');
  }
  private changeLock(
    call: 'lockBoundary' | 'unlockBoundary',
    reason: string,
    done: string
  ) {
    this.lockBusy = true;
    this.lockMessage = '';
    this.admin[call]<unknown>(this.townId, { reason })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.lockBusy = false;
          this.lockReason = '';
          this.lockMessage = done;
          this.loadLock();
        },
        error: (err: { status?: number; error?: { detail?: string } }) => {
          this.lockBusy = false;
          const detail = err?.error?.detail;
          this.lockMessage =
            detail === 'no_verified_boundary'
              ? 'This town has no verified current boundary to lock.'
              : detail === 'already_locked'
              ? 'The boundary is already locked.'
              : detail === 'not_locked'
              ? 'The boundary is not locked.'
              : 'The lock could not be changed.';
          if (err?.status === 409) this.loadLock();
        },
      });
  }
  refresh() {
    this.message = '';
    this.pendingRequest = undefined;
    this.refreshes.next();
  }
}
