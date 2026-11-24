import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  ForumPostDto,
  ThreadDto,
  TopicDto,
} from '@optimistic-tanuki/ui-models';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { scrollToFocused } from '../focus-item';
import { ForumModerationReport, ForumService } from '../services/forum.service';
import { describeHttpError } from '../services/describe-http-error';

@Component({
  selector: 'app-forum-governance',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  template: `
    <section class="governance-page">
      <ot-owner-page-header
        title="Forum moderation"
        description="Review forum topics, threads, posts and reports. Hide or restore content here; hiding can always be undone."
      />

      <section class="summary-grid">
        @if (loaded.topics) {
        <article class="summary-card">
          <span class="eyebrow">Topics</span>
          <strong>{{ topics.length }}</strong>
          <p>{{ lockedTopicCount }} locked, {{ privateTopicCount }} private</p>
        </article>
        } @if (loaded.threads) {
        <article class="summary-card">
          <span class="eyebrow">Threads</span>
          <strong>{{ threads.length }}</strong>
          <p>
            {{ lockedThreadCount }} locked, {{ privateThreadCount }} private
          </p>
        </article>
        } @if (loaded.reports) {
        <article class="summary-card">
          <span class="eyebrow">Reports</span>
          <strong>{{ reports.length }}</strong>
          <p>{{ pendingReportCount }} pending review</p>
        </article>
        }
      </section>

      <p class="page-message" role="alert" *ngIf="error">{{ error }}</p>

      <section class="panel" *ngIf="handoffContext">
        <div class="panel-heading">
          <h2>Opened from a town page</h2>
          <p>
            Looking into the {{ handoffContext.entityType }}
            {{ handoffContext.entityTitle }} in
            {{ handoffContext.communityName }}.
          </p>
        </div>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <h2>Topic moderation</h2>
          <p>
            Change who can see a topic, pin it to the top, or lock it against
            new replies.
          </p>
        </div>
        @if (failed.topics) {
        <ot-owner-state
          kind="error"
          message="Topics could not be loaded."
          (retry)="loadTopics()"
        />
        } @else if (!loaded.topics) {
        <ot-owner-state kind="loading" message="Loading topics…" />
        } @else if (!topics.length) {
        <ot-owner-state kind="empty" message="No topics yet." />
        } @else {
        <div class="moderation-list">
          <article class="moderation-card" *ngFor="let topic of topics">
            <div class="card-copy">
              <h3>{{ topic.title }}</h3>
              <p>{{ topic.description }}</p>
              <div class="status-row">
                <span class="status-pill">{{ topic.visibility }}</span>
                <span class="status-pill" *ngIf="topic.isPinned">pinned</span>
                <span class="status-pill warning" *ngIf="topic.isLocked">
                  locked
                </span>
              </div>
            </div>
            <div class="card-actions">
              <select
                [ngModel]="topic.visibility"
                (ngModelChange)="setTopicVisibility(topic, $event)"
              >
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
              <button class="btn" (click)="toggleTopicPinned(topic)">
                {{ topic.isPinned ? 'Unpin' : 'Pin' }}
              </button>
              <button class="btn warning" (click)="toggleTopicLock(topic)">
                {{ topic.isLocked ? 'Unlock' : 'Lock' }}
              </button>
            </div>
          </article>
        </div>
        }
      </section>

      <section class="panel">
        <div class="panel-heading">
          <h2>Thread moderation</h2>
          <p>
            Change who can see a thread, pin or lock it, or hide it from
            everyone.
          </p>
        </div>
        @if (failed.threads) {
        <ot-owner-state
          kind="error"
          message="Threads could not be loaded."
          (retry)="loadThreads()"
        />
        } @else if (!loaded.threads) {
        <ot-owner-state kind="loading" message="Loading threads…" />
        } @else if (!threads.length) {
        <ot-owner-state kind="empty" message="No threads yet." />
        } @else {
        <div class="moderation-list">
          <article class="moderation-card" *ngFor="let thread of threads">
            <div class="card-copy">
              <h3>{{ thread.title }}</h3>
              <p>{{ thread.description }}</p>
              <div class="status-row">
                <span class="status-pill">{{ thread.visibility }}</span>
                <span class="status-pill soft">
                  {{ getModerationStatus(thread) }}
                </span>
                <span class="status-pill" *ngIf="thread.isPinned">pinned</span>
                <span class="status-pill warning" *ngIf="thread.isLocked">
                  locked
                </span>
              </div>
            </div>
            <div class="card-actions">
              <select
                [ngModel]="thread.visibility"
                (ngModelChange)="setThreadVisibility(thread, $event)"
              >
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
              <button class="btn" (click)="toggleThreadPinned(thread)">
                {{ thread.isPinned ? 'Unpin' : 'Pin' }}
              </button>
              <button class="btn warning" (click)="toggleThreadLock(thread)">
                {{ thread.isLocked ? 'Unlock' : 'Lock' }}
              </button>
              <button
                class="btn warning"
                (click)="applyThreadModeration(thread, 'hidden')"
              >
                Hide
              </button>
              <button
                class="btn"
                (click)="applyThreadModeration(thread, 'visible')"
              >
                Restore
              </button>
            </div>
          </article>
        </div>
        }
      </section>

      <section class="panel">
        <div class="panel-heading">
          <h2>Forum posts</h2>
          <p>Hide a reply from everyone, or restore one you hid earlier.</p>
        </div>
        @if (failed.posts) {
        <ot-owner-state
          kind="error"
          message="Posts could not be loaded."
          (retry)="loadPosts()"
        />
        } @else if (!loaded.posts) {
        <ot-owner-state kind="loading" message="Loading posts…" />
        } @else if (!posts.length) {
        <ot-owner-state kind="empty" message="No forum posts yet." />
        } @else {
        <div class="moderation-list">
          <article class="moderation-card" *ngFor="let post of posts">
            <div class="card-copy">
              <h3>Reply · {{ post.id }}</h3>
              <p>{{ post.content }}</p>
              <div class="status-row">
                <span class="status-pill soft">
                  {{ getModerationStatus(post) }}
                </span>
                <span class="status-pill soft">thread {{ post.threadId }}</span>
              </div>
            </div>
            <div class="card-actions">
              <button
                class="btn warning"
                (click)="applyPostModeration(post, 'hidden')"
              >
                Hide
              </button>
              <button
                class="btn"
                (click)="applyPostModeration(post, 'visible')"
              >
                Restore
              </button>
            </div>
          </article>
        </div>
        }
      </section>

      <section class="panel">
        <div class="panel-heading">
          <h2>Report triage queue</h2>
          <p>
            Mark each report as reviewed, actioned or dismissed, and hide the
            reported content if it breaks the rules.
          </p>
        </div>
        @if (failed.reports) {
        <ot-owner-state
          kind="error"
          message="Reports could not be loaded."
          (retry)="loadReports()"
        />
        } @else if (!loaded.reports) {
        <ot-owner-state kind="loading" message="Loading reports…" />
        } @else if (!reports.length) {
        <ot-owner-state
          kind="empty"
          message="No reports are waiting for review."
        />
        } @else {
        <div class="moderation-list">
          <article
            class="moderation-card"
            *ngFor="let report of reports"
            [attr.id]="'report-' + report.id"
            [class.focused]="report.id === focusId"
          >
            <div class="card-copy">
              <h3>{{ report.contentType }} · {{ report.contentId }}</h3>
              <p>
                {{ report.description || 'The reporter left no details.' }}
              </p>
              <div class="status-row">
                <span class="status-pill">{{ report.status }}</span>
                <span class="status-pill soft">{{ report.reason }}</span>
              </div>
            </div>
            <div class="card-actions">
              <select
                [ngModel]="getReportDraft(report).status"
                (ngModelChange)="updateReportDraft(report.id, 'status', $event)"
              >
                <option value="pending">Pending</option>
                <option value="reviewed">Reviewed</option>
                <option value="actioned">Actioned</option>
                <option value="dismissed">Dismissed</option>
              </select>
              <textarea
                rows="3"
                [ngModel]="getReportDraft(report).adminNotes"
                (ngModelChange)="
                  updateReportDraft(report.id, 'adminNotes', $event)
                "
                placeholder="Notes for other moderators"
              ></textarea>
              <div class="action-row">
                <button class="btn" (click)="saveReport(report)">Save</button>
                <button
                  class="btn warning"
                  *ngIf="report.contentType === 'thread'"
                  (click)="applyReportContentModeration(report, 'hidden')"
                >
                  Hide thread
                </button>
                <button
                  class="btn warning"
                  *ngIf="report.contentType === 'post'"
                  (click)="applyReportContentModeration(report, 'hidden')"
                >
                  Hide post
                </button>
              </div>
            </div>
          </article>
        </div>
        }
      </section>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .governance-page {
        display: grid;
        gap: 1.25rem;
      }

      .panel,
      .summary-card {
        border: 1px solid var(--border);
        border-radius: var(--personality-card-radius, var(--border-radius-lg));
        background: var(--surface);
        padding: 1.25rem;
        color: var(--foreground);
      }

      .panel-heading h2 {
        margin: 0;
        font-family: var(--font-heading);
        font-size: var(--type-h4, 1.25rem);
      }

      .panel-heading p,
      .summary-card p {
        margin: 0.25rem 0 0;
        color: var(--foreground-muted);
        font-size: var(--type-small, 0.875rem);
      }

      .eyebrow {
        color: var(--foreground-muted);
        font-size: var(--type-small, 0.875rem);
        font-weight: 700;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: 1rem;
      }

      .summary-card strong {
        display: block;
        font-size: var(--type-h2, 2rem);
        margin: 0.5rem 0;
      }

      .panel-heading {
        margin-bottom: 1rem;
      }

      .moderation-list {
        display: grid;
        gap: 1rem;
      }

      .moderation-card.focused {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
      }

      .moderation-card {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--border);
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        background: var(--surface);
      }

      .moderation-card h3 {
        margin: 0;
        font-family: var(--font-heading);
        font-size: var(--type-h5, 1.05rem);
      }

      .moderation-card p {
        margin: 0;
        font-size: var(--type-body);
      }

      .card-copy,
      .card-actions {
        display: grid;
        gap: 0.5rem;
      }

      .card-actions {
        align-content: start;
        min-width: 14rem;
      }

      .status-row,
      .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      .status-pill {
        padding: 0.25rem 0.65rem;
        border: 1px solid var(--border);
        border-radius: 9999px;
        color: var(--foreground);
        font-size: var(--type-small, 0.875rem);
        font-weight: 700;
      }

      .status-pill.warning {
        border-color: var(--warning);
      }

      .btn,
      select,
      textarea {
        padding: 0.55rem 0.85rem;
        border-radius: var(--personality-input-radius, var(--border-radius-md));
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--foreground);
        font-size: var(--type-small, 0.875rem);
      }

      textarea {
        resize: vertical;
      }

      .btn {
        cursor: pointer;
      }

      .btn.warning {
        border-color: var(--warning);
      }

      .page-message {
        margin: 0;
        padding: 0.75rem 1rem;
        border: 1px solid var(--danger);
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        color: var(--danger);
        font-size: var(--type-small, 0.875rem);
        font-weight: 600;
      }

      @media (max-width: 700px) {
        .moderation-card {
          flex-direction: column;
        }
      }
    `,
  ],
})
export class ForumGovernanceComponent implements OnInit {
  private readonly forumService = inject(ForumService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirm = inject(OwnerConfirmService);

  topics: TopicDto[] = [];
  threads: ThreadDto[] = [];
  posts: ForumPostDto[] = [];
  reports: ForumModerationReport[] = [];
  /** Report to mark, from `?focus=` (set by the moderation queue). */
  focusId: string | null = null;
  error: string | null = null;
  /** Which lists have loaded, and which failed, so a failure never reads as empty. */
  loaded = { topics: false, threads: false, posts: false, reports: false };
  failed = { topics: false, threads: false, posts: false, reports: false };
  handoffContext: {
    source: string;
    entityType: string;
    entityId: string;
    communityId: string;
    communityName: string;
    entityTitle: string;
  } | null = null;
  reportDrafts: Record<
    string,
    { status: ForumModerationReport['status']; adminNotes: string }
  > = {};

  get lockedTopicCount(): number {
    return this.topics.filter((topic) => topic.isLocked).length;
  }

  get privateTopicCount(): number {
    return this.topics.filter((topic) => topic.visibility === 'private').length;
  }

  get lockedThreadCount(): number {
    return this.threads.filter((thread) => thread.isLocked).length;
  }

  get privateThreadCount(): number {
    return this.threads.filter((thread) => thread.visibility === 'private')
      .length;
  }

  get pendingReportCount(): number {
    return this.reports.filter((report) => report.status === 'pending').length;
  }

  ngOnInit(): void {
    this.focusId = this.route.snapshot.queryParamMap.get('focus');
    this.loadHandoffContext();
    this.loadTopics();
    this.loadThreads();
    this.loadPosts();
    this.loadReports();
  }

  private clearLoadError(): void {
    if (!Object.values(this.failed).some(Boolean)) this.error = null;
  }

  loadHandoffContext(): void {
    const queryParams = this.route.snapshot.queryParamMap;
    const source = queryParams.get('source');
    if (source !== 'community-ops') {
      this.handoffContext = null;
      return;
    }

    this.handoffContext = {
      source,
      entityType: queryParams.get('entityType') ?? 'entity',
      entityId: queryParams.get('entityId') ?? '',
      communityId: queryParams.get('communityId') ?? '',
      communityName: queryParams.get('communityName') ?? 'Unknown community',
      entityTitle: queryParams.get('entityTitle') ?? 'Unknown entity',
    };
  }

  loadTopics(): void {
    this.forumService.getTopics().subscribe({
      next: (topics) => {
        this.topics = topics;
        this.loaded.topics = true;
        this.failed.topics = false;
        this.clearLoadError();
      },
      error: (err) => {
        this.failed.topics = true;
        this.error = describeHttpError(err, 'Failed to load forum topics');
      },
    });
  }

  loadThreads(): void {
    this.forumService.getThreads().subscribe({
      next: (threads) => {
        this.threads = threads;
        this.loaded.threads = true;
        this.failed.threads = false;
        this.clearLoadError();
      },
      error: (err) => {
        this.failed.threads = true;
        this.error = describeHttpError(err, 'Failed to load forum threads');
      },
    });
  }

  loadPosts(): void {
    this.forumService.getPosts().subscribe({
      next: (posts) => {
        this.posts = posts;
        this.loaded.posts = true;
        this.failed.posts = false;
        this.clearLoadError();
      },
      error: (err) => {
        this.failed.posts = true;
        this.error = describeHttpError(err, 'Failed to load forum posts');
      },
    });
  }

  loadReports(): void {
    this.forumService.getReports().subscribe({
      next: (reports) => {
        this.reports = reports;
        this.loaded.reports = true;
        this.failed.reports = false;
        this.clearLoadError();
        this.reportDrafts = {};
        for (const report of reports) {
          this.reportDrafts[report.id] = {
            status: report.status,
            adminNotes: report.adminNotes ?? '',
          };
        }
        scrollToFocused(this.focusId);
      },
      error: (err) => {
        this.failed.reports = true;
        this.error = describeHttpError(err, 'Failed to load forum reports');
      },
    });
  }

  toggleTopicLock(topic: TopicDto): void {
    this.forumService
      .updateTopic(topic.id, { isLocked: !topic.isLocked })
      .subscribe({
        next: () => {
          topic.isLocked = !topic.isLocked;
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update forum topic');
        },
      });
  }

  toggleTopicPinned(topic: TopicDto): void {
    this.forumService
      .updateTopic(topic.id, { isPinned: !topic.isPinned })
      .subscribe({
        next: () => {
          topic.isPinned = !topic.isPinned;
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update forum topic');
        },
      });
  }

  setTopicVisibility(topic: TopicDto, visibility: 'public' | 'private'): void {
    if (topic.visibility === visibility) {
      return;
    }
    this.forumService.updateTopic(topic.id, { visibility }).subscribe({
      next: () => {
        topic.visibility = visibility;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to update forum topic');
      },
    });
  }

  toggleThreadLock(thread: ThreadDto): void {
    this.forumService
      .updateThread(thread.id, { isLocked: !thread.isLocked })
      .subscribe({
        next: () => {
          thread.isLocked = !thread.isLocked;
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update forum thread');
        },
      });
  }

  toggleThreadPinned(thread: ThreadDto): void {
    this.forumService
      .updateThread(thread.id, { isPinned: !thread.isPinned })
      .subscribe({
        next: () => {
          thread.isPinned = !thread.isPinned;
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update forum thread');
        },
      });
  }

  setThreadVisibility(
    thread: ThreadDto,
    visibility: 'public' | 'private'
  ): void {
    if (thread.visibility === visibility) {
      return;
    }
    this.forumService.updateThread(thread.id, { visibility }).subscribe({
      next: () => {
        thread.visibility = visibility;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to update forum thread');
      },
    });
  }

  getReportDraft(report: ForumModerationReport): {
    status: ForumModerationReport['status'];
    adminNotes: string;
  } {
    return (
      this.reportDrafts[report.id] ?? {
        status: report.status,
        adminNotes: report.adminNotes ?? '',
      }
    );
  }

  updateReportDraft(
    reportId: string,
    key: 'status' | 'adminNotes',
    value: string
  ): void {
    const current = this.reportDrafts[reportId] ?? {
      status: 'pending' as const,
      adminNotes: '',
    };
    this.reportDrafts[reportId] = {
      ...current,
      [key]: value,
    };
  }

  saveReport(report: ForumModerationReport): void {
    const draft = this.getReportDraft(report);
    this.forumService
      .updateReport(report.id, {
        status: draft.status,
        adminNotes: draft.adminNotes,
      })
      .subscribe({
        next: (updated) => {
          this.reports = this.reports.map((existing) =>
            existing.id === updated.id ? updated : existing
          );
          this.reportDrafts[updated.id] = {
            status: updated.status,
            adminNotes: updated.adminNotes ?? '',
          };
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update forum report');
        },
      });
  }

  findThread(id: string): ThreadDto | undefined {
    return this.threads.find((thread) => thread.id === id);
  }

  findPost(id: string): ForumPostDto | undefined {
    return this.posts.find((post) => post.id === id);
  }

  getModerationStatus(
    target: Partial<{ moderationStatus: 'visible' | 'hidden' }>
  ): 'visible' | 'hidden' {
    return target.moderationStatus ?? 'visible';
  }

  /**
   * Hiding content affects its author and asks for a reason; restoring is
   * reversible and needs one click. Resolves to the note to send, or null when
   * the moderator backed out.
   */
  private async confirmModeration(
    kind: 'thread' | 'post',
    moderationStatus: 'visible' | 'hidden',
    existingNotes?: string
  ): Promise<{ adminNotes: string | undefined } | null> {
    const hiding = moderationStatus === 'hidden';
    const result = await this.confirm.confirm(
      hiding
        ? {
            level: 'reason',
            title: `Hide this ${kind}`,
            body: `Hide this ${kind} from everyone. Its author is affected. You can restore it later.`,
            confirmLabel: `Hide ${kind}`,
            destructive: true,
          }
        : {
            level: 'plain',
            title: `Restore this ${kind}`,
            body: `Make this ${kind} visible again.`,
            confirmLabel: `Restore ${kind}`,
          }
    );
    if (!result.confirmed) return null;
    // The moderation API has no reason field, so the reason is kept as the
    // note when none was typed.
    const note = existingNotes || (hiding ? result.reason : undefined);
    return { adminNotes: note ?? existingNotes };
  }

  async applyThreadModeration(
    thread: ThreadDto | undefined,
    moderationStatus: 'visible' | 'hidden',
    report?: ForumModerationReport
  ): Promise<void> {
    if (!thread) {
      return;
    }

    const draft = report ? this.getReportDraft(report) : undefined;
    const confirmed = await this.confirmModeration(
      'thread',
      moderationStatus,
      draft?.adminNotes
    );
    if (!confirmed) return;
    this.forumService
      .moderateThread(thread.id, {
        moderationStatus,
        adminNotes: confirmed.adminNotes,
      })
      .subscribe({
        next: () => {
          (thread as any).moderationStatus = moderationStatus;
          if (report) {
            this.finalizeReportModeration(report, draft?.adminNotes ?? '');
          }
        },
        error: (err) => {
          this.error = describeHttpError(
            err,
            'Failed to moderate forum thread'
          );
        },
      });
  }

  async applyPostModeration(
    post: ForumPostDto | undefined,
    moderationStatus: 'visible' | 'hidden',
    report?: ForumModerationReport
  ): Promise<void> {
    if (!post) {
      return;
    }

    const draft = report ? this.getReportDraft(report) : undefined;
    const confirmed = await this.confirmModeration(
      'post',
      moderationStatus,
      draft?.adminNotes
    );
    if (!confirmed) return;
    this.forumService
      .moderatePost(post.id, {
        moderationStatus,
        adminNotes: confirmed.adminNotes,
      })
      .subscribe({
        next: () => {
          (post as any).moderationStatus = moderationStatus;
          if (report) {
            this.finalizeReportModeration(report, draft?.adminNotes ?? '');
          }
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to moderate forum post');
        },
      });
  }

  async applyReportContentModeration(
    report: ForumModerationReport,
    moderationStatus: 'visible' | 'hidden'
  ): Promise<void> {
    const kind = report.contentType === 'thread' ? 'thread' : 'post';
    const confirmed = await this.confirmModeration(
      kind,
      moderationStatus,
      this.getReportDraft(report).adminNotes
    );
    if (!confirmed) return;
    if (report.contentType === 'thread') {
      this.forumService
        .moderateThread(report.contentId, {
          moderationStatus,
          adminNotes: confirmed.adminNotes,
        })
        .subscribe({
          next: () => {
            const thread = this.findThread(report.contentId);
            if (thread) {
              (thread as any).moderationStatus = moderationStatus;
            }
            this.finalizeReportModeration(
              report,
              this.getReportDraft(report).adminNotes
            );
          },
          error: (err) => {
            this.error = describeHttpError(
              err,
              'Failed to moderate forum thread'
            );
          },
        });
      return;
    }

    this.forumService
      .moderatePost(report.contentId, {
        moderationStatus,
        adminNotes: confirmed.adminNotes,
      })
      .subscribe({
        next: () => {
          const post = this.findPost(report.contentId);
          if (post) {
            (post as any).moderationStatus = moderationStatus;
          }
          this.finalizeReportModeration(
            report,
            this.getReportDraft(report).adminNotes
          );
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to moderate forum post');
        },
      });
  }

  private finalizeReportModeration(
    report: ForumModerationReport,
    adminNotes: string
  ): void {
    this.forumService
      .updateReport(report.id, {
        status: 'actioned',
        adminNotes,
      })
      .subscribe({
        next: (updated) => {
          this.reports = this.reports.map((existing) =>
            existing.id === updated.id ? updated : existing
          );
          this.reportDrafts[updated.id] = {
            status: updated.status,
            adminNotes: updated.adminNotes ?? '',
          };
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update forum report');
        },
      });
  }
}
