import { DirectoryAdminService } from '../services/directory-admin.service';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CardComponent } from '@optimistic-tanuki/common-ui';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { forkJoin } from 'rxjs';

type LinkRequest = {
  listingId: string;
  requestId: string;
  businessCommunityId: string;
  ownerId: string;
};
type Queue = { requests: LinkRequest[]; nextCursor: string | null };
@Component({
  selector: 'app-directory-link-review-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    CardComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './directory-link-review-page.component.html',
  styleUrls: ['./directory-link-review-page.component.scss'],
})
export class DirectoryLinkReviewPageComponent {
  private readonly admin = inject(DirectoryAdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = inject(OwnerConfirmService);
  town = '';
  requests: LinkRequest[] = [];
  nextCursor: string | null = null;
  loading = false;
  loadError = '';
  submitting = false;
  message = '';
  selected?: LinkRequest;
  preview?: {
    listing: { name: string; category: string };
    page: { name: string; slug: string };
  };
  private generation = 0;
  private inspectedAdult = false;
  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.town = params.get('townId') ?? (params.get('communityId') || '');
        this.refresh();
      });
  }
  refresh() {
    this.requests = [];
    this.nextCursor = null;
    this.selected = undefined;
    this.preview = undefined;
    this.message = '';
    this.loadError = '';
    this.load();
  }
  loadNext() {
    if (this.nextCursor) this.load(this.nextCursor);
  }
  private load(cursor?: string) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        this.town
      )
    ) {
      this.loadError = 'This town is unavailable.';
      return;
    }
    const town = this.town,
      generation = ++this.generation;
    this.loading = true;
    this.loadError = '';
    this.admin
      .listLinkRequests<Queue>(town, cursor)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (generation !== this.generation) return;
          this.loading = false;
          this.requests = cursor
            ? [...this.requests, ...result.requests]
            : result.requests;
          this.nextCursor = result.nextCursor;
        },
        error: () => {
          if (generation !== this.generation) return;
          this.loading = false;
          this.loadError = 'Requests are unavailable. Please try again.';
        },
      });
  }
  inspect(request: LinkRequest, adult = false) {
    this.inspectedAdult = adult === true;
    this.selected = request;
    this.preview = undefined;
    this.message = 'Loading comparison…';
    const town = this.town,
      chosen = request.requestId;
    forkJoin({
      listing: this.admin.getLinkListing<{ name: string; category: string }>(
        town,
        request.listingId,
        this.inspectedAdult
      ),
      page: this.admin.getCommunity<{ name: string; slug: string }>(
        request.businessCommunityId
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => {
          if (this.town !== town || this.selected?.requestId !== chosen) return;
          if (
            !preview.listing?.name ||
            !preview.page?.name ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(preview.page.slug || '')
          ) {
            this.message = 'The listing or page is unavailable.';
            return;
          }
          this.preview = preview;
          this.message = '';
        },
        error: () => {
          if (this.town === town && this.selected?.requestId === chosen)
            this.message = 'The listing or page is unavailable.';
        },
      });
  }
  async decide(
    request: LinkRequest,
    decision: 'approve' | 'reject',
    evidenceUrl: string,
    attested: boolean
  ): Promise<void> {
    if (
      !attested ||
      !evidenceUrl.trim() ||
      !this.preview ||
      this.selected?.requestId !== request.requestId ||
      this.submitting
    ) {
      this.message =
        'Compare both records, provide an evidence URL and confirm your review.';
      return;
    }
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: decision === 'approve' ? 'Approve link' : 'Reject link',
      body:
        decision === 'approve'
          ? 'Approving makes the connection between this listing and the business page visible while both remain eligible and public.'
          : 'Rejecting declines the request to connect this listing and the business page.',
      confirmLabel: decision === 'approve' ? 'Approve link' : 'Reject link',
      destructive: decision === 'reject',
    });
    if (!confirmed) return;
    const town = this.town;
    this.submitting = true;
    this.message = 'Recording review…';
    this.admin
      .reviewBusinessLink(town, request.listingId, {
        requestId: request.requestId,
        businessCommunityId: request.businessCommunityId,
        ownerId: request.ownerId,
        decision,
        evidenceUrl: evidenceUrl.trim(),
        attested: true,
        adult: this.inspectedAdult,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting = false;
          if (this.town === town) this.refresh();
        },
        error: () => {
          this.submitting = false;
          if (this.town === town)
            this.message =
              'Review could not be recorded. Verify the page and evidence, then try again.';
        },
      });
  }
}
