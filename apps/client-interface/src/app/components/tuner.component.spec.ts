import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { TunerComponent } from './tuner.component';

describe('Tuner settings', () => {
  const origin = 'https://tv.example',
    challenge = 'challenge';
  const url = '/api/tuner/v1/settings';
  let http: HttpTestingController;
  let view: TunerComponent;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ origin, challenge }),
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    view = TestBed.runInInjectionContext(() => new TunerComponent());
  });
  afterEach(() => http.verify());
  it('does not submit an installation on navigation and requires a registration action', async () => {
    const load = view.save({ action: 'list' });
    const list = http.expectOne(url);
    expect(list.request.body).toEqual({ action: 'list' });
    list.flush({ servers: [] });
    await Promise.resolve();
    http.expectOne(url).flush({ name: 'Viewer', policy: 'following' });
    await load;
    expect(view.registered()).toBeNull();
    const save = view.save({
      action: 'register',
      origin: view.origin,
      challenge: view.challenge,
      name: 'TV',
    });
    const register = http.expectOne(url);
    expect(register.request.body).toEqual({
      action: 'register',
      origin,
      challenge,
      name: 'TV',
    });
    register.flush({
      serverId: 'one',
      origin,
      listed: false,
      issuer: 'https://ot.example',
    });
    await Promise.resolve();
    http.expectOne(url).flush({ servers: [{ serverId: 'one', owned: true }] });
    await Promise.resolve();
    http.expectOne(url).flush({ name: 'Viewer', policy: 'following' });
    await save;
    expect(view.registered()?.serverId).toBe('one');
    expect(view.servers()[0].owned).toBe(true);
  });
  it('leaves a failed disconnect visible for retry', async () => {
    const request = view.save({ action: 'disconnect', serverId: 'one' });
    http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
    await request;
    expect(view.notice()).toContain('try again');
    expect(view.busy()).toBe(false);
  });
});
