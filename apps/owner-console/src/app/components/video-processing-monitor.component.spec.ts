import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';
import { VideoProcessingMonitorComponent } from './video-processing-monitor.component';
import {
  VideoProcessingOverview,
  VideoProcessingService,
} from '../services/video-processing.service';

const overview: VideoProcessingOverview = {
  totals: { pending: 1, processing: 2, ready: 4, failed: 1 },
  queue: { activeJobs: 0, queuedJobs: 0, maxConcurrentJobs: 2 },
  jobs: [
    {
      id: 'video-1',
      title: 'Sample video',
      processingStatus: 'failed',
      processingError: 'ffmpeg exited unexpectedly',
      updatedAt: '2026-07-20T12:00:00.000Z',
    },
  ],
};

describe('VideoProcessingMonitorComponent', () => {
  const processingService = {
    getOverview: jest.fn(() => of(overview)),
    retry: jest.fn(() => of(undefined)),
    retryFailed: jest.fn(() => of({ queued: 1 })),
  };

  let confirmStub: OwnerConfirmStub;

  beforeEach(async () => {
    confirmStub = createOwnerConfirmStub();
    processingService.getOverview.mockClear();
    processingService.retry.mockClear();
    processingService.retryFailed.mockClear();
    await TestBed.configureTestingModule({
      imports: [VideoProcessingMonitorComponent],
      providers: [
        { provide: VideoProcessingService, useValue: processingService },
        { provide: OwnerConfirmService, useValue: confirmStub },
      ],
    }).compileComponents();
  });

  it('renders status totals and recent processing jobs', () => {
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Video processing');
    expect(text).toContain('Ready');
    expect(text).toContain('4');
    expect(text).toContain('Sample video');
    expect(text).toContain('ffmpeg exited unexpectedly');
    expect(text).toContain(
      'Attention: 2 processing job(s) have no active transcoder job.'
    );
  });

  it('reports active transcoding work from queue metrics', () => {
    processingService.getOverview.mockReturnValueOnce(
      of({
        ...overview,
        queue: { activeJobs: 2, queuedJobs: 3, maxConcurrentJobs: 2 },
      })
    );
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Transcoding 2 job(s) · 3 queued'
    );
  });

  it('disables retry controls while an action is in progress', () => {
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();
    fixture.componentInstance.retryingId = 'video-1';
    fixture.detectChanges();

    const retryButton = fixture.nativeElement.querySelector(
      '[data-testid="retry-video-1"]'
    );
    expect(retryButton.disabled).toBe(true);
  });

  it('retries an individual failed job and refreshes the overview', () => {
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();
    processingService.getOverview.mockClear();

    fixture.componentInstance.retry('video-1');

    expect(processingService.retry).toHaveBeenCalledWith('video-1');
    expect(processingService.getOverview).toHaveBeenCalled();
  });

  it('allows retrying a processing job so an operator can recover a stalled job', () => {
    processingService.getOverview.mockReturnValueOnce(
      of({
        ...overview,
        jobs: [
          {
            ...overview.jobs[0],
            processingStatus: 'processing',
            processingError: null,
          },
        ],
      })
    );
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();

    const retryButton = fixture.nativeElement.querySelector(
      '[data-testid="retry-video-1"]'
    );
    expect(retryButton.disabled).toBe(false);
  });

  it('does not retry failed jobs when the confirmation is declined', async () => {
    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();

    await fixture.componentInstance.retryFailed();

    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain' })
    );
    expect(processingService.retryFailed).not.toHaveBeenCalled();
  });

  it('retries all failed jobs once confirmed', async () => {
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const pending = component.retryFailed();
    component.retry('video-1');
    await component.retryFailed();
    await pending;
    expect(processingService.retry).not.toHaveBeenCalled();
    expect(processingService.retryFailed).toHaveBeenCalledTimes(1);
    expect(component.retryingAll).toBe(false);
  });

  it('shows an error with Retry, not zero counts, when the first load fails', () => {
    processingService.getOverview.mockReturnValueOnce(
      throwError(() => new Error('down'))
    );
    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('could not be loaded');
    expect(text).toContain('Retry');
    expect(fixture.nativeElement.querySelector('.metric')).toBeNull();
  });

  it('loads once but does not register polling during server-side rendering', async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VideoProcessingMonitorComponent],
        providers: [
          { provide: VideoProcessingService, useValue: processingService },
          { provide: OwnerConfirmService, useValue: confirmStub },
          { provide: PLATFORM_ID, useValue: 'server' },
        ],
      })
      .compileComponents();
    processingService.getOverview.mockClear();

    const fixture = TestBed.createComponent(VideoProcessingMonitorComponent);
    fixture.detectChanges();
    jest.useFakeTimers();
    jest.advanceTimersByTime(20_000);
    jest.useRealTimers();

    expect(processingService.getOverview).toHaveBeenCalledTimes(1);
  });
});
