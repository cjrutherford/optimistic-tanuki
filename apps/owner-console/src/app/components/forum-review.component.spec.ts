import { TestBed } from '@angular/core/testing';
import { of, throwError, Subject } from 'rxjs';
import { ForumService, ForumModerationReport } from '../services/forum.service';
import { AuthService } from '../services/auth.service';
import { ForumReviewComponent } from './forum-review.component';

describe('Restricted forum review', () => {
  const pending = {
    id: 'report',
    status: 'pending',
    reason: 'spam',
    adminNotes: 'note',
  } as ForumModerationReport;
  const forum = { getReports: jest.fn(), updateReport: jest.fn() };
  beforeEach(() => {
    jest.resetAllMocks();
    forum.getReports.mockReturnValue(
      of([pending, { id: 'closed', status: 'dismissed' }])
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ForumService, useValue: forum },
        { provide: AuthService, useValue: { logout: jest.fn() } },
      ],
    });
  });
  it('shows only pending items and submits a single selected review', () => {
    const c = TestBed.runInInjectionContext(() => new ForumReviewComponent());
    c.ngOnInit();
    expect(c.reports).toEqual([pending]);
    c.review(pending);
    expect(forum.updateReport).not.toHaveBeenCalled();
    const update = new Subject<ForumModerationReport>();
    forum.updateReport.mockReturnValue(update);
    c.select(pending);
    c.review(pending);
    c.review(pending);
    expect(forum.updateReport).toHaveBeenCalledTimes(1);
    expect(forum.updateReport).toHaveBeenCalledWith('report', {
      status: 'reviewed',
      adminNotes: 'note',
    });
    forum.getReports.mockReturnValue(of([]));
    update.next({ ...pending, status: 'reviewed' });
    expect(c.reports).toEqual([]);
    expect(c.selected).toBeNull();
  });
  it('keeps failed reads distinct from an empty forum', () => {
    forum.getReports.mockReturnValue(throwError(() => new Error('offline')));
    const c = TestBed.runInInjectionContext(() => new ForumReviewComponent());
    c.ngOnInit();
    expect(c.error).toBeTruthy();
    expect(c.reports).toBeNull();
  });
});
