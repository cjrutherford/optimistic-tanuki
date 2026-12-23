import { ClientProxy } from '@nestjs/microservices';
import { Observable, NEVER, of, throwError } from 'rxjs';
import {
  AttentionItem,
  OwnerAttentionService,
  SOURCE_TIMEOUT_MS,
} from './owner-attention.service';

interface ClientDouble {
  send: jest.Mock;
}

const TOWN = '11111111-1111-4111-8111-111111111111';

const client = (
  reply: (pattern: { cmd: string }) => Observable<unknown>
): ClientDouble => ({
  send: jest.fn((pattern: { cmd: string }) => reply(pattern)),
});

const NONE = { total: 0, oldest: null };

/** Answers every count with nothing waiting and every list with no rows. */
const quiet = (pattern: { cmd: string }): Observable<unknown> =>
  of(/count/i.test(pattern.cmd) ? NONE : []);

const asProxy = (c: ClientDouble) => c as unknown as ClientProxy;

describe('OwnerAttentionService', () => {
  const env = { ...process.env };
  const fetchSpy = jest.spyOn(globalThis, 'fetch');

  beforeEach(() => {
    jest.useFakeTimers();
    process.env = { ...env };
    delete process.env['DIRECTORY_LOCAL_EVALUATION'];
    fetchSpy.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
    process.env = env;
  });

  const build = (overrides: {
    store?: ClientDouble;
    social?: ClientDouble;
    forum?: ClientDouble;
    leads?: ClientDouble;
    civic?: ClientDouble;
  }) =>
    new OwnerAttentionService(
      asProxy(overrides.store ?? client(quiet)),
      asProxy(overrides.social ?? client(quiet)),
      asProxy(overrides.forum ?? client(quiet)),
      asProxy(overrides.leads ?? client(quiet)),
      asProxy(overrides.civic ?? client(quiet))
    );

  const find = (items: AttentionItem[], source: string) =>
    items.find((item) => item.source === source);

  it('takes the order total and oldest from the count command, not a list', async () => {
    const store = client((p) =>
      p.cmd === 'countOpenOrders'
        ? of({ total: 340, oldest: '2026-01-01T00:00:00Z' })
        : quiet(p)
    );
    const report = await build({ store }).collect({ profileId: 'p' });
    const orders = find(report.items, 'commerce.orders');
    expect(orders).toMatchObject({
      status: 'ok',
      count: 340,
      oldest: '2026-01-01T00:00:00.000Z',
      link: '/dashboard/store/orders',
    });
    expect(orders?.capped).toBeUndefined();
    const asked = store.send.mock.calls.map(
      (c) => (c[0] as { cmd: string }).cmd
    );
    expect(asked).not.toContain('findAllOrders');
    expect(asked).not.toContain('findAllAppointments');
  });

  it('reports true totals for appointments, leads, reports and takedown notices', async () => {
    const reply = (cmd: string) => (p: { cmd: string }) =>
      p.cmd === cmd ? of({ total: 250, oldest: null }) : quiet(p);
    const report = await build({
      store: client(reply('countPendingAppointments')),
      leads: client(reply('lead.count')),
      civic: client(reply('Community:CountTakedownNotices')),
      forum: client(reply('COUNT_PENDING_FORUM_REPORTS')),
      social: client(reply('COUNT_PENDING_REPORTS')),
    }).collect({ profileId: 'p', userId: 'u' });
    for (const source of [
      'commerce.appointments',
      'leads.new',
      'daylight.takedowns',
    ]) {
      expect(find(report.items, source)).toMatchObject({
        status: 'ok',
        count: 250,
      });
      expect(find(report.items, source)?.capped).toBeUndefined();
    }
    // Reports are summed over the three app scopes.
    expect(find(report.items, 'moderation.social')?.count).toBe(750);
    expect(find(report.items, 'moderation.forum')?.count).toBe(750);
  });

  it('asks for new leads with the actor profile', async () => {
    const leads = client(quiet);
    await build({ leads }).collect({ profileId: 'p', userId: 'u' });
    expect(leads.send).toHaveBeenCalledWith(
      { cmd: 'lead.count' },
      {
        status: 'new',
        userId: 'u',
        profileId: 'p',
        appScope: 'owner-console',
      }
    );
  });

  it('shows a malformed count reply as unavailable, never zero', async () => {
    const store = client((p) =>
      p.cmd === 'countOpenOrders' ? of([]) : quiet(p)
    );
    const report = await build({ store }).collect({ profileId: 'p' });
    expect(find(report.items, 'commerce.orders')).toMatchObject({
      status: 'unavailable',
      count: null,
      error: 'Unexpected reply',
    });
  });

  it('reports a failing source as unavailable with null count, not zero', async () => {
    const store = client(() => throwError(() => new Error('secret://dsn')));
    const report = await build({ store }).collect({ profileId: 'p' });
    const orders = find(report.items, 'commerce.orders');
    expect(orders).toMatchObject({
      status: 'unavailable',
      count: null,
      oldest: null,
    });
    expect(orders?.error).toBe('Service unreachable');
    expect(JSON.stringify(report)).not.toContain('secret://');
    // The other sources still answered.
    expect(find(report.items, 'moderation.forum')?.status).toBe('ok');
  });

  it('times a hung source out after the deadline', async () => {
    const leads = client(() => NEVER);
    const pending = build({ leads }).collect({ profileId: 'p' });
    await jest.advanceTimersByTimeAsync(SOURCE_TIMEOUT_MS + 100);
    const report = await pending;
    expect(find(report.items, 'leads.new')).toMatchObject({
      status: 'unavailable',
      count: null,
      error: 'Timed out after 3s',
    });
  });

  it('reports leads unavailable when the session has no profile', async () => {
    const report = await build({}).collect({});
    expect(find(report.items, 'leads.new')).toMatchObject({
      status: 'unavailable',
      count: null,
    });
  });

  it('marks every directory queue unavailable when Directory is not configured', async () => {
    const report = await build({}).collect({ profileId: 'p' });
    const queues = report.items.filter((i) =>
      i.source.startsWith('directory.')
    );
    expect(queues.length).toBeGreaterThanOrEqual(6);
    for (const item of queues) {
      expect(item).toMatchObject({ status: 'unavailable', count: null });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('only checks the selected canary town and separates review and listing credentials', async () => {
    process.env.DIRECTORY_CANARY_TOWNS = 'tifton-ga=' + TOWN;
    process.env.DIRECTORY_INTERNAL_URL = 'http://directory:3120';
    process.env.DIRECTORY_OWNER_READ_SECRET = 'o'.repeat(40);
    process.env.DIRECTORY_CANARY_SECRET = 'c'.repeat(40);
    fetchSpy.mockImplementation(async () => new Response('{}'));
    const service = build({});
    expect((await service.collect({})).chooseTown).toBe(true);
    expect(
      fetchSpy.mock.calls.every(([url]) => !String(url).includes('/towns/'))
    ).toBe(true);
    fetchSpy.mockClear();
    await service.collect({ townId: TOWN });
    const calls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/towns/')
    );
    expect(calls).toHaveLength(6);
    for (const [url, init] of calls) {
      expect(String(url)).toContain(TOWN);
      const key = String(url).includes('/listing-') ? 'c' : 'o';
      expect(init?.headers).toEqual({
        authorization: 'Bearer ' + key.repeat(40),
      });
    }
  });

  it('reads a town queue and skips towns with nothing waiting', async () => {
    process.env['DIRECTORY_LOCAL_EVALUATION'] = 'true';
    process.env['DIRECTORY_INTERNAL_URL'] = 'http://directory:3120';
    process.env['DIRECTORY_LOCAL_EVALUATION_SECRET'] = 'x'.repeat(40);
    process.env['DIRECTORY_BUSINESS_LINK_SECRET'] = 'y'.repeat(40);
    const social = client((p) =>
      p.cmd === 'LIST_LOCALITY_COMMUNITIES'
        ? of([{ id: TOWN, name: 'Springfield' }, { id: 'not-a-uuid' }])
        : quiet(p)
    );
    fetchSpy.mockImplementation(async (input) => {
      const url = String(input);
      const body = url.includes('duplicate-cases')
        ? { cases: [{ createdAt: '2026-03-01T00:00:00Z' }], total: 7 }
        : url.includes('listing-reports')
        ? { reports: [] }
        : url.includes('address-review')
        ? { error: true }
        : { candidates: [], requests: [], suppressions: [], health: null };
      return new Response(JSON.stringify(body), {
        status: url.includes('address-review') ? 500 : 200,
      });
    });
    const report = await build({ social }).collect({ profileId: 'p' });
    const duplicates = report.items.filter(
      (i) => i.source === 'directory.duplicates'
    );
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]).toMatchObject({
      count: 7,
      townId: TOWN,
      link: `/dashboard/towns/${TOWN}/directory-duplicates`,
    });
    // Empty queues add no row; a failing one does.
    expect(report.items.some((i) => i.source === 'directory.reports')).toBe(
      false
    );
    const address = find(report.items, 'directory.address');
    expect(address).toMatchObject({ status: 'unavailable', count: null });
    expect(address?.error).toBe('Directory answered 500');
    // The identity queue got a malformed reply: unavailable, not zero.
    expect(find(report.items, 'directory.identity')?.status).toBe(
      'unavailable'
    );
  });

  it('counts suspended reviewed bindings from the list total, and never reports zero for a bad reply', async () => {
    process.env['DIRECTORY_LOCAL_EVALUATION'] = 'true';
    process.env['DIRECTORY_INTERNAL_URL'] = 'http://directory:3120';
    process.env['DIRECTORY_LOCAL_EVALUATION_SECRET'] = 'x'.repeat(40);
    process.env['DIRECTORY_BUSINESS_LINK_SECRET'] = 'y'.repeat(40);
    let reply: unknown = { bindings: [], total: 4, nextCursor: null };
    fetchSpy.mockImplementation(async (input) =>
      String(input).includes('reviewed-bindings')
        ? new Response(JSON.stringify(reply), { status: 200 })
        : new Response(JSON.stringify({}), { status: 200 })
    );
    let report = await build({}).collect({ profileId: 'p' });
    expect(find(report.items, 'directory.suspendedBindings')).toMatchObject({
      status: 'ok',
      count: 4,
      link: '/dashboard/directory-suspended-bindings',
    });
    expect(String(fetchSpy.mock.calls.map((c) => c[0]))).toContain(
      '/internal/reviewed-bindings?state=suspended&limit=1'
    );
    reply = { bindings: [] };
    report = await build({}).collect({ profileId: 'p' });
    expect(find(report.items, 'directory.suspendedBindings')).toMatchObject({
      status: 'unavailable',
      count: null,
    });
  });
});
