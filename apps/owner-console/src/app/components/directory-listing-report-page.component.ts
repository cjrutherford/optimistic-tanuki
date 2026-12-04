import { DirectoryAdminService } from '../services/directory-admin.service';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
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
import { scrollToFocused } from '../focus-item';
import type {
  ListingReportReviewItem,
  ListingReportStatus,
} from '@optimistic-tanuki/social-contracts';

export type ReportFilter = 'open' | ListingReportStatus;
export const REPORT_FILTERS: readonly ReportFilter[] = [
  'open',
  'received',
  'under_review',
  'resolved',
  'declined',
];
const STATUS_LABELS: Record<ListingReportStatus, string> = {
  received: 'Received',
  under_review: 'Under review',
  resolved: 'Resolved',
  declined: 'Declined',
};

@Component({
  selector: 'app-directory-listing-report-page',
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
  ],
  templateUrl: './directory-listing-report-page.component.html',
  styleUrls: ['./directory-listing-report-page.component.scss'],
})
export class DirectoryListingReportPageComponent implements OnInit {
  private readonly admin = inject(DirectoryAdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirm = inject(OwnerConfirmService);

  readonly filters = REPORT_FILTERS;
  town = '';
  /** Report to mark, from `?focus=` (set by the moderation queue). */
  focusId: string | null = null;
  filter: ReportFilter = 'open';
  reports: ListingReportReviewItem[] | null = null;
  loading = false;
  loadError = '';
  submitting = false;
  message = '';

  ngOnInit(): void {
    const query = this.route.snapshot?.queryParamMap;
    this.focusId = query?.get('focus') ?? null;
    const status = (query?.get('status') ?? null) as ReportFilter | null;
    if (status && REPORT_FILTERS.includes(status)) this.filter = status;
    this.route.paramMap.subscribe((params) => {
      this.town = params.get('townId') ?? params.get('communityId') ?? '';
      this.reports = null;
      this.load();
    });
  }

  statusLabel(status: ListingReportStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  filterLabel(filter: ReportFilter): string {
    return filter === 'open' ? 'Open' : STATUS_LABELS[filter];
  }

  reasonLabel(code: string): string {
    return code.split('-').join(' ');
  }

  isOpen(report: ListingReportReviewItem): boolean {
    return report.status === 'received' || report.status === 'under_review';
  }

  setFilter(filter: ReportFilter): void {
    this.filter = filter;
    this.load();
  }

  load(): void {
    if (!this.town) return;
    const town = this.town;
    this.loading = true;
    this.loadError = '';
    this.admin
      .listListingReports<{ reports: ListingReportReviewItem[] }>(
        this.town,
        this.filter
      )
      .subscribe({
        next: (result) => {
          if (this.town !== town) return;
          this.loading = false;
          this.reports = result?.reports ?? [];
          scrollToFocused(this.focusId);
        },
        error: (error: HttpErrorResponse) => {
          if (this.town !== town) return;
          this.loading = false;
          this.loadError = this.failure(error);
        },
      });
  }

  markUnderReview(report: ListingReportReviewItem): void {
    this.act(report, 'review', {}, 'Report marked under review.');
  }

  /** A decline is explained to the reporter's record, so it asks for a reason. */
  async decline(report: ListingReportReviewItem): Promise<void> {
    if (this.submitting) return;
    const { confirmed, reason } = await this.confirm.confirm({
      level: 'reason',
      title: 'Decline report',
      body: `Decline the report about ${
        report.listingName || 'this listing'
      }. Nothing is hidden. Say why the report is not a listing issue.`,
      confirmLabel: 'Decline report',
    });
    const note = (reason ?? '').trim();
    if (!confirmed || !note) return;
    this.act(report, 'decline', { note }, 'Report declined.');
  }

  /**
   * Suppress the reported listing using the existing suppression route, then
   * resolve the report linking the suppression. Both calls are replay-safe.
   */
  async openSuppression(report: ListingReportReviewItem): Promise<void> {
    if (this.submitting || !this.isOpen(report)) return;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Suppress listing',
      body: `Hide ${
        report.listingName || 'this listing'
      } from public display for "${this.reasonLabel(
        report.reasonCode
      )}" and resolve this report. The suppression can be lifted from Listing suppressions.`,
      confirmLabel: 'Suppress listing',
      destructive: true,
    });
    if (!confirmed || this.submitting) return;
    const suppressionId = report.suppressionId ?? crypto.randomUUID();
    const town = this.town;
    this.message = '';
    this.submitting = true;
    this.admin
      .suppressListing(town, {
        suppressionId,
        listingId: report.listingId,
        reasonCode: report.reasonCode,
        attested: true,
      })
      .subscribe({
        next: () => {
          if (this.town !== town) return;
          this.submitting = false;
          this.act(
            report,
            'resolve',
            { suppressionId },
            'Listing suppressed and report resolved.'
          );
        },
        error: (error: HttpErrorResponse) => {
          if (this.town !== town) return;
          this.submitting = false;
          this.message = this.failure(error);
        },
      });
  }

  private act(
    report: ListingReportReviewItem,
    action: 'review' | 'decline' | 'resolve',
    body: Record<string, string>,
    done: string
  ): void {
    if (this.submitting) return;
    const town = this.town;
    this.message = '';
    this.submitting = true;
    this.admin
      .actOnListingReport(this.town, report.reportId, action, body)
      .subscribe({
        next: () => {
          if (this.town !== town) return;
          this.submitting = false;
          this.message = done;
          this.load();
        },
        error: (error: HttpErrorResponse) => {
          if (this.town !== town) return;
          this.submitting = false;
          this.message = this.failure(error);
        },
      });
  }

  private failure(error: HttpErrorResponse): string {
    if (error?.status === 409)
      return 'That report was already handled. Refresh to see its current state.';
    if (error?.status === 404) return 'That report is not available.';
    if (error?.status === 400 || error?.status === 403)
      return 'That action was not accepted.';
    return 'Listing reports are unavailable. Try again.';
  }
}
