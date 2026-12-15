import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { StatocystConflictError, StatocystService } from './statocyst.service';

describe('StatocystService', () => {
  let service: StatocystService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StatocystService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the device header on session and omits it otherwise', async () => {
    const p = service.getSession('dev-1');
    const req = http.expectOne('/api/statocyst/session');
    expect(req.request.headers.get('x-statocyst-device')).toBe('dev-1');
    req.flush({ account: {}, device: null });
    await p;

    const q = service.getSession();
    const req2 = http.expectOne('/api/statocyst/session');
    expect(req2.request.headers.has('x-statocyst-device')).toBe(false);
    req2.flush({ account: {}, device: null });
    await q;
  });

  it('passes the sync cursor as since', async () => {
    const p = service.listLibraries('2026-01-01T00:00:00.000Z', 'dev-1');
    const req = http.expectOne(
      '/api/statocyst/libraries?since=2026-01-01T00:00:00.000Z'
    );
    expect(req.request.headers.get('x-statocyst-device')).toBe('dev-1');
    req.flush({ items: [], cursor: null });
    await expect(p).resolves.toEqual({ items: [], cursor: null });
  });

  it('deletes with baseVersion and revokes devices by id', async () => {
    const p = service.deleteLibrary('srv 1', 3);
    http.expectOne('/api/statocyst/libraries/srv 1?baseVersion=3').flush({});
    await p;
    const q = service.revokeDevice('abc');
    const req = http.expectOne('/api/statocyst/devices/abc');
    expect(req.request.method).toBe('DELETE');
    req.flush({});
    await q;
  });

  it('turns a 409 into a StatocystConflictError carrying the current copy', async () => {
    const p = service.upsertLibrary('srv-1', {
      kind: 'jellyfin',
      name: 'Home',
      urls: [],
      baseVersion: 1,
    });
    http
      .expectOne('/api/statocyst/libraries/srv-1')
      .flush(
        { statusCode: 409, message: 'conflict', current: { version: 2 } },
        { status: 409, statusText: 'Conflict' }
      );
    const error = await p.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StatocystConflictError);
    expect((error as StatocystConflictError).conflict.current).toEqual({
      version: 2,
    });
  });

  it('calls the admin routes', async () => {
    const list = service.adminListAccounts('ann', 2);
    http
      .expectOne('/api/statocyst/admin/accounts?search=ann&page=2')
      .flush({ items: [], page: 2, pageSize: 25, total: 0 });
    await list;
    const detail = service.adminGetAccount('a1');
    http
      .expectOne('/api/statocyst/admin/accounts/a1')
      .flush({ account: {}, devices: [], libraries: [] });
    await detail;
    const revoke = service.adminRevokeDevice('d1');
    const req = http.expectOne('/api/statocyst/admin/devices/d1');
    expect(req.request.method).toBe('DELETE');
    req.flush({});
    await revoke;
  });
});
