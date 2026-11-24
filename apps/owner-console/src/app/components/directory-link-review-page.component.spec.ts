import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { of } from 'rxjs';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';
import { DirectoryLinkReviewPageComponent } from './directory-link-review-page.component';
const town = '11111111-1111-4111-8111-111111111111',
  listing = '22222222-2222-4222-8222-222222222222',
  page = '33333333-3333-4333-8333-333333333333',
  owner = '44444444-4444-4444-8444-444444444444',
  requestId = '55555555-5555-4555-8555-555555555555';
describe('DirectoryLinkReviewPageComponent', () => {
  let confirmStub: OwnerConfirmStub;
  beforeEach(async () => {
    confirmStub = createOwnerConfirmStub();
    await TestBed.configureTestingModule({
      imports: [DirectoryLinkReviewPageComponent, HttpClientTestingModule],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ communityId: town })) },
        },
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: OwnerConfirmService, useValue: confirmStub },
      ],
    }).compileComponents();
  });
  it('requires a comparison and evidence before approving a request', async () => {
    const fixture = TestBed.createComponent(DirectoryLinkReviewPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const request = {
      listingId: listing,
      businessCommunityId: page,
      ownerId: owner,
      requestId,
    };
    http
      .expectOne(`/api/directory/towns/${town}/business-link-requests`)
      .flush({ requests: [request], nextCursor: null });
    const component = fixture.componentInstance;
    component.inspect(request);
    http
      .expectOne(
        `/api/directory/towns/${town}/local-evaluation-listings/${listing}`
      )
      .flush({ name: 'Cafe', category: 'restaurant' });
    http
      .expectOne(`/api/social/community/${page}`)
      .flush({ id: page, name: 'Cafe page', slug: 'cafe' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Cafe page');
    await component.decide(
      request,
      'approve',
      'https://example.org/business',
      false
    );
    http.expectNone(
      `/api/directory/towns/${town}/local-evaluation-listings/${listing}/business-link/reviews`
    );
    await component.decide(
      request,
      'approve',
      'https://example.org/business',
      true
    );
    const review = http.expectOne(
      `/api/directory/towns/${town}/local-evaluation-listings/${listing}/business-link/reviews`
    );
    expect(review.request.body.attested).toBe(true);
    review.flush({ recorded: true });
    http
      .expectOne(`/api/directory/towns/${town}/business-link-requests`)
      .flush({ requests: [], nextCursor: null });
    http.verify();
  });

  const setup = () => {
    const fixture = TestBed.createComponent(DirectoryLinkReviewPageComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    return { fixture, http };
  };
  const queueUrl = `/api/directory/towns/${town}/business-link-requests`;

  it('shows a failed load as an error state with retry, not an empty list', () => {
    const { fixture, http } = setup();
    http
      .expectOne(queueUrl)
      .flush('', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ot-owner-state[data-kind="error"]')).toBeTruthy();
    expect(el.querySelector('ot-owner-state[data-kind="empty"]')).toBeNull();
    fixture.componentInstance.refresh();
    http.expectOne(queueUrl).flush({ requests: [], nextCursor: null });
    http.verify();
  });

  it('confirms a rejection, sends nothing when declined, and reports a failed review', async () => {
    const { fixture, http } = setup();
    const request = {
      listingId: listing,
      businessCommunityId: page,
      ownerId: owner,
      requestId,
    };
    http.expectOne(queueUrl).flush({ requests: [request], nextCursor: null });
    const component = fixture.componentInstance;
    component.inspect(request);
    http
      .expectOne(
        `/api/directory/towns/${town}/local-evaluation-listings/${listing}`
      )
      .flush({ name: 'Cafe', category: 'restaurant' });
    http
      .expectOne(`/api/social/community/${page}`)
      .flush({ id: page, name: 'Cafe page', slug: 'cafe' });
    const reviewUrl = `/api/directory/towns/${town}/local-evaluation-listings/${listing}/business-link/reviews`;
    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    await component.decide(request, 'reject', 'https://example.org/b', true);
    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain', destructive: true })
    );
    http.expectNone(reviewUrl);
    confirmStub.confirm.mockResolvedValue({ confirmed: true });
    await component.decide(request, 'reject', 'https://example.org/b', true);
    http
      .expectOne(reviewUrl)
      .flush('', { status: 500, statusText: 'Server Error' });
    expect(component.message).toContain('could not be recorded');
    http.verify();
  });
});
