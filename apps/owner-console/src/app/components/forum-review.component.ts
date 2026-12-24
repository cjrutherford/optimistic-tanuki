import { Component, inject, OnInit } from '@angular/core';
import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import {
  OwnerDataTableComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { AuthService } from '../services/auth.service';
import { ForumService, ForumModerationReport } from '../services/forum.service';

@Component({
  standalone: true,
  selector: 'app-forum-review',
  imports: [
    ButtonComponent,
    OwnerDataTableComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  template: `
    <ot-owner-page-header
      title="Forum review"
      description="Select a pending report to review its details. Marking it reviewed leaves the content in place."
    >
      <otui-button ot-actions variant="secondary" (action)="auth.logout()"
        >Sign out</otui-button
      >
    </ot-owner-page-header>
    @if(selected;as report){
    <section aria-label="Report details">
      <h2>{{ report.reason }}</h2>
      <p>{{ report.contentType }} · {{ report.contentId }}</p>
      <p>{{ report.description }}</p>
      @if(!saving){
      <otui-button (action)="review(report)">Mark reviewed</otui-button>
      <otui-button variant="secondary" (action)="selected = null"
        >Cancel</otui-button
      >
      }
    </section>
    } @if(saveFailed){<ot-owner-state
      kind="error"
      message="The update could not be confirmed. Reload reports to check their status."
      (retry)="load()"
    />}
    <ot-owner-data-table
      [columns]="columns"
      [rows]="reports"
      [error]="error"
      emptyMessage="No pending forum reports."
      (rowClick)="select($event)"
      (retry)="load()"
    />
  `,
})
export class ForumReviewComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly forum = inject(ForumService);
  readonly columns = [
    { field: 'contentType', headerName: 'Content' },
    { field: 'reason', headerName: 'Reason', flex: 1 },
    { field: 'createdAt', headerName: 'Reported' },
  ];
  reports: ForumModerationReport[] | null = null;
  selected: ForumModerationReport | null = null;
  error: string | null = null;
  saving = false;
  saveFailed = false;
  ngOnInit() {
    this.load();
  }
  load() {
    this.selected = null;
    this.saveFailed = false;
    this.error = null;
    this.reports = null;
    this.forum.getReports().subscribe({
      next: (rows) =>
        (this.reports = rows.filter((r) => r.status === 'pending')),
      error: () => (this.error = 'Forum reports could not be loaded.'),
    });
  }
  select(report: ForumModerationReport) {
    if (!this.saving && !this.saveFailed) this.selected = report;
  }
  review(report: ForumModerationReport) {
    if (this.saving || this.selected !== report || report.status !== 'pending')
      return;
    this.saving = true;
    this.forum
      .updateReport(report.id, {
        status: 'reviewed',
        adminNotes: report.adminNotes,
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.load();
        },
        error: () => {
          this.saving = false;
          this.selected = null;
          this.saveFailed = true;
        },
      });
  }
}
