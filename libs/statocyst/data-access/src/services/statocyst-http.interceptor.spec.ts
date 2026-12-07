import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { STATOCYST_APP_SCOPE } from '@optimistic-tanuki/constants';
import {
  provideStatocystDataAccess,
  statocystHttpInterceptor,
} from './statocyst-http.interceptor';

describe('statocystHttpInterceptor', () => {
  let http: HttpClient;
  let ctl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([statocystHttpInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    ctl = TestBed.inject(HttpTestingController);
  });

  it.each(['/api/statocyst/session', '/api/authentication/login'])(
    'sets scope, app id, session mode and credentials on %s',
    (url) => {
      http.get(url).subscribe();
      const req = ctl.expectOne(url);
      expect(req.request.headers.get('x-ot-appscope')).toBe(
        STATOCYST_APP_SCOPE
      );
      expect(req.request.headers.get('x-ot-app-id')).toBe('statocyst');
      expect(req.request.headers.get('X-ot-session-mode')).toBe('cookie');
      expect(req.request.withCredentials).toBe(true);
    }
  );

  it('leaves other URLs untouched', () => {
    http.get('/api/finance/tenant').subscribe();
    http.get('/api/statocyst/admin/accounts').subscribe();
    http.get('https://example.com/api/statocyst/session').subscribe();
    for (const req of ctl.match(() => true)) {
      expect(req.request.headers.has('x-ot-appscope')).toBe(false);
      expect(req.request.withCredentials).toBe(false);
    }
  });

  it('provideStatocystDataAccess installs the interceptor', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideStatocystDataAccess(), provideHttpClientTesting()],
    });
    TestBed.inject(HttpClient).get('/api/statocyst/session').subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne(
      '/api/statocyst/session'
    );
    expect(req.request.withCredentials).toBe(true);
  });
});
