import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import type { AcquisitionRunDetail } from '@optimistic-tanuki/social-contracts';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';
import {
  ACQUISITION_POLL_MS,
  DirectoryAcquisitionRunsPageComponent,
} from './directory-acquisition-runs-page.component';

const base = 'http://localhost:3000/api/directory/runs';
const listUrl = `${base}?limit=25`;
const token = 'b'.repeat(64);
const runId = 'd0000000-0000-4000-8000-0000000000aa';
const summary = (over: Record<string, unknown> = {}) => ({
  id: runId,
  provider: 'overture',
  release: '2026-10-15',
  kind: 'overture-stage',
  townIds: [],
  status: 'partial',
  blockedReason: null,
  startedBy: 'system',
  startedById: null,
  reason: 'stage',
  createdAt: '2026-11-10T00:00:00.000Z',
  startedAt: null,
  heartbeatAt: null,
  finishedAt: null,
  stale: false,
  observed: 12,
  accepted: 10,
  rejected: 2,
  budgetReservedCents: 0,
  budgetUsedCents: 0,
  lastError: null,
  ...over,
});
const job = (over: Record<string, unknown> = {}) => ({
  unitKey: 'asset-1',
  townId: null,
  scanId: null,
  status: 'failed_retryable',
  blockedReason: null,
  checkpoint: null,
  attempt: 1,
  observed: 5,
  accepted: 4,
  rejected: 1,
  lastError: 'network',
  startedAt: null,
  finishedAt: null,
  updatedAt: '2026-11-10T00:00:00.000Z',
  ...over,
});
const detail = (over: Record<string, unknown> = {}) => ({
  ...summary(),
  jobs: [job(), job({ unitKey: 'asset-2', status: 'succeeded' })],
  events: [],
  completeness: { done: 1, total: 2 },
  versionToken: token,
  pendingRequest: false,
  resumeCommand: null,
  ...over,
});
const budget = {
  period: '2026-11',
  ceilingCents: 2500,
  reservedCents: 100,
  usedCents: 40,
  remainingCents: 2400,
  anonymousAttempts: 3,
  hardStop: false,
  acquisitionAuthorized: false,
};

const heldPanel = {
  active: { release: '2026-10-21.0', source: 'pinned' },
  candidates: [
    {
      release: '2026-11-18.0',
      status: 'held',
      rightsStatus: 'approved',
      holdReason: 'quality_limit',
      lastError: null,
      canary: [
        {
          townId: 't1',
          townName: 'Aaa',
          runId: runId,
          status: 'failed_permanent',
          outcome: 'failed',
          reason: 'quality_limit',
        },
      ],
      canaryTownCount: 1,
      detectedAt: '2026-11-18T00:00:00.000Z',
      updatedAt: '2026-11-18T01:00:00.000Z',
      decidedAt: null,
    },
  ],
};

describe('DirectoryAcquisitionRunsPageComponent', () => {
  let fixture: ComponentFixture<DirectoryAcquisitionRunsPageComponent>;
  let http: HttpTestingController;
  let component: DirectoryAcquisitionRunsPageComponent;
  let confirmStub: OwnerConfirmStub;

  beforeEach(async () => {
    jest.useFakeTimers();
    let n = 0;
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {
        randomUUID: () =>
          `d0000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      },
    });
    confirmStub = createOwnerConfirmStub({ confirmed: true });
    await TestBed.configureTestingModule({
      imports: [
        DirectoryAcquisitionRunsPageComponent,
        HttpClientTestingModule,
        RouterTestingModule,
      ],
      providers: [
        { provide: OwnerConfirmService, useValue: confirmStub },
        { provide: API_BASE_URL, useValue: 'http://localhost:3000/api' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DirectoryAcquisitionRunsPageComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${base}/budget`).flush(budget);
    http.expectOne(`${base}/releases`).flush(heldPanel);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    jest.useRealTimers();
  });

  const open = () => {
    http
      .expectOne(listUrl)
      .flush({ runs: [summary({ blockedReason: null })], total: 1 });
    component.select(component.runs[0]);
    http.expectOne(`${base}/${runId}`).flush(detail());
    fixture.detectChanges();
  };

  it('shows the quality scorecard of a run and marks the breached limit', () => {
    http
      .expectOne(listUrl)
      .flush({ runs: [summary({ blockedReason: null })], total: 1 });
    component.select(component.runs[0]);
    http.expectOne(`${base}/${runId}`).flush(
      detail({
        status: 'failed_permanent',
        failureReason: 'quality_limit',
        quality: {
          version: 'quality-v1',
          normalizerVersion: 'normalize-v1',
          computedAt: '2026-11-18T00:00:00.000Z',
          rows: 200,
          completeness: {
            name: 1,
            address: 0,
            phone: 0,
            website: 0,
            category: 1,
            hours: 0,
          },
          invalid: { address: 0, phone: 0, addressRate: 0, phoneRate: 0 },
          outOfBoundary: { count: 100, rate: 0.5 },
          duplicates: { count: 2, rate: 0.01 },
          limits: { maxOutOfBoundaryRate: 0.05, maxDuplicateRate: 0.08 },
          breaches: ['maxOutOfBoundaryRate'],
          passed: false,
        },
      })
    );
    fixture.detectChanges();
    const table = fixture.nativeElement.querySelector(
      'table[aria-label="Quality scorecard"]'
    ) as HTMLElement;
    expect(table.textContent).toContain('past a limit');
    const row = Array.from(table.querySelectorAll('tr')).find((r) =>
      r.textContent?.includes('Outside boundary')
    ) as HTMLElement;
    expect(row.textContent).toContain('50.0%');
    expect(row.textContent).toContain('Past limit');
  });

  it('shows a held Overture release with its reason and canary, and decides it only when confirmed', async () => {
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Overture release');
    expect(text).toContain('2026-11-18.0');
    expect(text).toContain('Held: quality_limit');
    expect(text).toContain('Aaa');
    await component.decideRelease('2026-11-18.0', 'reject', ' ');
    expect(component.message).toContain('reason');
    expect(confirmStub.confirm).not.toHaveBeenCalled();
    confirmStub.confirm.mockResolvedValueOnce({ confirmed: false });
    await component.decideRelease('2026-11-18.0', 'retry', 'looked');
    http.expectNone(`${base}/releases/2026-11-18.0/retry`);
    await component.decideRelease('2026-11-18.0', 'retry', 'looked');
    expect(confirmStub.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: 'typed', typedPhrase: 'RETRY' })
    );
    const req = http.expectOne(`${base}/releases/2026-11-18.0/retry`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      decisionId: expect.stringMatching(/^d0000000-/),
      reason: 'looked',
      confirm: 'RETRY',
    });
    req.flush({ release: '2026-11-18.0', status: 'detected', replayed: false });
    http.expectOne(`${base}/releases`).flush({ ...heldPanel, candidates: [] });
    fixture.detectChanges();
    expect(component.message).toContain('Retry recorded');
    expect(fixture.nativeElement.textContent).toContain(
      'No newer release has been found'
    );
  });

  it('shows the budget panel and blocked reasons in the list', () => {
    http.expectOne(listUrl).flush({
      runs: [
        summary({
          status: 'blocked',
          blockedReason: 'acquisition_unauthorized',
        }),
      ],
      total: 1,
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Reserved 100 of 2500 cents');
    expect(text).toContain('Acquisition is not authorised');
    expect(text).toContain('Blocked: acquisition unauthorized');
  });

  it('shows per-unit progress and offers a retry for a failed unit only', () => {
    open();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('1 of 2 units finished');
    expect(text).toContain('asset-1');
    expect(
      component.canRetry(component.selected!, component.selected!.jobs[0])
    ).toBe(true);
    expect(
      component.canRetry(component.selected!, component.selected!.jobs[1])
    ).toBe(false);
  });

  it('will not resume without a reason or the typed word, then sends the token and one id', async () => {
    open();
    await component.act('resume', ' ');
    expect(component.message).toContain('reason');
    expect(confirmStub.confirm).not.toHaveBeenCalled();
    confirmStub.confirm.mockResolvedValueOnce({ confirmed: false });
    await component.act('resume', 'go');
    http.expectNone(`${base}/${runId}/resume`);
    await component.act('resume', ' go ');
    expect(confirmStub.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: 'typed', typedPhrase: 'RESUME' })
    );
    const first = http.expectOne(`${base}/${runId}/resume`);
    expect(first.request.body).toMatchObject({
      reason: 'go',
      expectedVersionToken: token,
      confirm: 'RESUME',
    });
    first.error(new ProgressEvent('error'));
    await component.act('resume', 'go');
    const again = http.expectOne(`${base}/${runId}/resume`);
    expect(again.request.body.decisionId).toBe(first.request.body.decisionId);
    again.flush({
      replayed: false,
      run: detail({
        status: 'queued',
        pendingRequest: true,
        resumeCommand: 'node scripts/x.cjs --resume y',
      }),
      resumeCommand: 'node scripts/x.cjs --resume y',
    });
    expect(component.command).toContain('--resume');
    http.expectOne(`${base}/budget`).flush(budget);
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    http.expectOne(`${base}/${runId}`).flush(detail({ status: 'queued' }));
  });

  it('cancels a run behind a typed CANCEL confirmation', async () => {
    open();
    await component.act('cancel', 'stop it');
    expect(confirmStub.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({
        level: 'typed',
        typedPhrase: 'CANCEL',
        destructive: true,
      })
    );
    const req = http.expectOne(`${base}/${runId}/cancel`);
    expect(req.request.body).toMatchObject({
      reason: 'stop it',
      confirm: 'CANCEL',
    });
    req.flush({ replayed: false, run: detail(), resumeCommand: null });
    expect(component.message).toContain('Cancel recorded');
    http.expectOne(`${base}/budget`).flush(budget);
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    http.expectOne(`${base}/${runId}`).flush(detail());
  });

  it('shows an error with Retry when the runs fail to load, not an empty list', () => {
    http
      .expectOne(listUrl)
      .flush('boom', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ot-owner-state[data-kind="error"]')).toBeTruthy();
    expect(el.querySelector('ot-owner-state[data-kind="empty"]')).toBeNull();
    component.retryLoad();
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    fixture.detectChanges();
    expect(el.querySelector('ot-owner-state[data-kind="error"]')).toBeNull();
    expect(el.querySelector('ot-owner-state[data-kind="empty"]')).toBeTruthy();
  });

  it('retries one unit by key', async () => {
    open();
    await component.act('retry', 'again', 'asset-1');
    const req = http.expectOne(`${base}/${runId}/retry`);
    expect(req.request.body).toMatchObject({
      unitKey: 'asset-1',
      confirm: 'RETRY',
    });
    req.flush({ replayed: false, run: detail(), resumeCommand: null });
    http.expectOne(`${base}/budget`).flush(budget);
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    http.expectOne(`${base}/${runId}`).flush(detail());
  });

  it('explains a blocked refusal and a stale token, and reloads the run', async () => {
    open();
    await component.act('resume', 'go');
    http
      .expectOne(`${base}/${runId}/resume`)
      .flush(
        { code: 'run_blocked', reason: 'quota_exhausted' },
        { status: 409, statusText: 'Conflict' }
      );
    expect(component.message).toContain('quota is exhausted');
    http.expectOne(`${base}/${runId}`).flush(detail());
    await component.act('resume', 'go');
    http
      .expectOne(`${base}/${runId}/resume`)
      .flush(
        { code: 'stale_decision' },
        { status: 409, statusText: 'Conflict' }
      );
    expect(component.message).toContain('changed since you opened it');
    http.expectOne(`${base}/${runId}`).flush(detail());
  });

  it('does not offer a resume that the run cannot take', () => {
    open();
    const blocked = detail({
      status: 'blocked',
      blockedReason: 'acquisition_unauthorized',
    }) as unknown as AcquisitionRunDetail;
    expect(component.resumeBlock(blocked)).toContain('not authorised');
    const historical = detail({
      kind: 'historical',
    }) as unknown as AcquisitionRunDetail;
    expect(component.resumeBlock(historical)).toContain('history');
    expect(component.canRetry(historical, historical.jobs[0])).toBe(false);
  });

  it('refreshes while a run is in flight and stops once it ends', () => {
    http.expectOne(listUrl).flush({
      runs: [summary({ status: 'running' })],
      total: 1,
    });
    expect(component.inFlight()).toBe(true);
    jest.advanceTimersByTime(ACQUISITION_POLL_MS);
    http.expectOne(`${base}/budget`).flush(budget);
    http.expectOne(listUrl).flush({
      runs: [summary({ status: 'succeeded' })],
      total: 1,
    });
    expect(component.inFlight()).toBe(false);
    jest.advanceTimersByTime(ACQUISITION_POLL_MS * 2);
    http.expectNone(listUrl);
  });

  it('imports history with a reason and reports the counts', async () => {
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    await component.importHistory(' ');
    expect(component.message).toContain('reason');
    expect(confirmStub.confirm).not.toHaveBeenCalled();
    await component.importHistory('backfill');
    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain' })
    );
    const req = http.expectOne(`${base}/history/import`);
    expect(req.request.body).toMatchObject({ reason: 'backfill' });
    req.flush({ replayed: false, created: 4, existing: 1 });
    expect(component.message).toContain('4 added');
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
  });
  it('asks for a town run now only with a town id, a reason and a typed RUN', async () => {
    const town = '77777777-7777-4777-8777-777777777777';
    http.expectOne(listUrl).flush({ runs: [], total: 0 });
    await component.runTownNow('nope', 'why');
    expect(component.message).toContain('town id');
    await component.runTownNow(town, ' ');
    expect(component.message).toContain('reason');
    confirmStub.confirm.mockResolvedValueOnce({ confirmed: false });
    await component.runTownNow(town, 'why');
    http.expectNone(`${base}/towns/${town}/run`);
    await component.runTownNow(town, 'why');
    expect(confirmStub.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: 'typed', typedPhrase: 'RUN' })
    );
    const req = http.expectOne(`${base}/towns/${town}/run`);
    expect(req.request.body).toMatchObject({ reason: 'why', confirm: 'RUN' });
    req.flush({
      communityId: town,
      replayed: false,
      alreadyPending: true,
      requestedAt: '2026-11-18T00:00:00.000Z',
      providers: ['overture'],
    });
    expect(component.message).toContain('already has a pending request');
    expect(component.busy).toBe(false);
  });
});
