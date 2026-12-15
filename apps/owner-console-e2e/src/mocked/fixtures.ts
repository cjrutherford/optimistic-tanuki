import { flattenNav } from '../../../owner-console/src/app/owner-nav';
import { expect, Page, Route, test as base } from '@playwright/test';

export const MOCK_TOWN = {
  id: '5b1c9d2e-7f34-4a86-8e0b-3c4d5e6f7a81',
  name: 'Testville',
  city: 'Testville',
  adminArea: 'TS',
  localityType: 'city',
};

/** An owner role limited to moderation: Home, Moderation and ungated pages. */
export const MODERATION_ONLY_ROLES: NonNullable<ApiMockOptions['roles']> = [
  {
    role: {
      name: 'owner_console_owner',
      permissions: [{ name: 'takedown.manage' }],
    },
  },
];

export interface ApiMockOptions {
  /**
   * Roles returned for the account; an empty list is a non-owner. A missing permission list fails closed.
   */
  roles?: Array<{
    role: { name: string; permissions?: Array<{ name: string }> };
  }>;
  /** Attention items; null makes `/api/owner/attention` answer 503. */
  attention?: Array<Record<string, unknown>> | null;
  /**
   * Communities returned by `/api/communities` (which also backs the cities
   * list and the town switcher); null makes it answer 503.
   */
  communities?: Array<Record<string, unknown>> | null;
  /**
   * Bodies for `/api/local-hub/operations/<name>` keyed by the last path
   * segment, answered with 200; anything unlisted gets a healthy empty
   * reply. null makes every operation answer 503.
   */
  operations?: Record<string, unknown> | null;
  /**
   * Bodies for any other GET path, keyed by pathname (`/api/store/products`,
   * `/api/owner/health`). They win over the built-in healthy replies, so a
   * caller can populate a page without the stub learning about it.
   */
  overrides?: Record<string, unknown>;
  /**
   * Bodies for GET paths that carry an id, tried in order after `overrides`.
   */
  patternOverrides?: Array<[RegExp, unknown]>;
}

/**
 * Healthy, empty answers for every list a page loads, in the shape the
 * gateway returns. They keep each page on its own empty state; a page that
 * calls an endpoint missing from here gets a 503, which the console guard
 * reports as an unstubbed call.
 */
const HEALTHY_GETS: Record<string, unknown> = {
  '/api/statocyst/admin/accounts': {
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
  },
  '/api/app-config': [],
  '/api/blog/catalogs/mine': [],
  '/api/profile': [],
  '/api/permissions/role': [],
  '/api/permissions/app-scope': [],
  '/api/permissions/permission': [],
  '/api/store/products': [],
  '/api/store/orders': [],
  '/api/store/subscriptions': [],
  '/api/donations': [],
  '/api/store/appointments': [],
  '/api/store/availabilities': [],
  '/api/store/resources': [],
  '/api/contact/leads': [],
  '/api/contact/hai/leads': [],
  '/api/privacy/admin/reports': [],
  '/api/forum/admin/reports': [],
  '/api/forum/topics': [],
  '/api/forum/threads': [],
  '/api/forum/posts': [],
  '/api/business/site-config': { configId: null, config: null },
  '/api/hardware/operator/supplier-offers': [],
  '/api/security/events': { events: [] },
  '/api/security/metrics': {
    totals: {
      requests: 0,
      denied: 0,
      rateLimited: 0,
      blocked: 0,
      errors: 0,
      serverErrors: 0,
    },
    series: [],
    topPaths: [],
    topHosts: [],
  },
  '/api/directory/runs': { runs: [], total: 0 },
  '/api/directory/runs/budget': {
    period: '2026-11',
    ceilingCents: 0,
    reservedCents: 0,
    usedCents: 0,
    remainingCents: 0,
    anonymousAttempts: 0,
    hardStop: false,
    acquisitionAuthorized: false,
  },
  '/api/directory/runs/releases': {
    active: { release: 'none', source: 'pinned' },
    candidates: [],
  },
  '/api/directory/taxonomy/cases': { cases: [], total: 0 },
  '/api/directory/taxonomy/mappings': { versions: [], available: [] },
  '/api/directory/taxonomy/runs': { runs: [], total: 0 },
  '/api/directory/reviewed-bindings': {
    bindings: [],
    total: 0,
    nextCursor: null,
  },
  '/api/directory/rights-cases': { cases: [], total: 0 },
  '/api/directory/withdrawals': { requests: [], total: 0 },
  '/api/directory/exports': { items: [], total: 0 },
  '/api/directory/operations/controls': { controls: [] },
  '/api/directory/operations/metrics': {
    generatedAt: '2026-11-23T00:00:00.000Z',
    infrastructure: null,
    towns: null,
    coverage: null,
    freshness: null,
    policy: null,
    spend: null,
    queues: null,
    controls: [],
    errors: [],
  },
  '/api/registry/working': {
    success: true,
    data: {
      registry: {
        version: '1',
        generatedAt: '2026-11-23T00:00:00.000Z',
        apps: [],
      },
      links: [],
      release: { status: 'published', history: [] },
    },
  },
  '/api/registry/apps': {
    success: true,
    data: { version: 1, generatedAt: '2026-11-23T00:00:00.000Z', apps: [] },
  },
  '/api/registry/links': { success: true, data: [] },
  '/api/registry/drift': {
    success: true,
    data: {
      state: 'in-sync',
      sourceHash: 'stub',
      publishedHash: 'stub',
      publishedVersion: 1,
      changedApps: [],
      addedInDatabase: [],
      missingFromDatabase: [],
      hasUnpublishedChanges: false,
    },
  },
  '/api/registry/audit-log': { success: true, data: [] },
  '/admin-api/api/status/public': {
    deploymentName: 'optimistic-tanuki',
    namespace: 'production',
    provider: 'compose',
    defaultTag: 'latest',
    serviceCount: 0,
    appCount: 0,
    publicHosts: [],
    oauthEnabled: false,
    oauthProviders: 0,
  },
  '/admin-api/api/rollouts/preview': {
    deploymentName: 'optimistic-tanuki',
    currentTag: 'latest',
    targetTag: 'latest',
    strategy: 'rolling',
    batchSize: 1,
    services: [],
    waves: [],
  },
  '/admin-api/api/rollouts/history': [],
  '/admin-api/api/rollouts/latest': { status: 'pending' },
  '/admin-api/api/oauth/providers': { providers: [] },
  '/admin-api/api/deployment/health': {
    configStatus: 'current',
    infrastructure: 'compose-up',
    databaseReadiness: 'all-slots-ready',
    secretsHealth: 'all-keys-present',
  },
  '/admin-api/api/deployment/images': [],
  '/admin-api/api/deployment/images/refresh': [],
  '/api/workspaces': [],
  '/api/performance/summary': [],
  '/api/performance/alerts': [],
  '/api/performance/runtime': [],
  '/api/videos/processing/overview': {
    totals: { pending: 0, processing: 0, ready: 0, failed: 0 },
    jobs: [],
  },
};

/** A quiet day on the Daylight pipeline dashboard. */
const QUIET_DIGEST = {
  since: '2026-11-22T12:00:00.000Z',
  until: '2026-11-23T12:00:00.000Z',
  verdict: 'idle',
  towns: { ran: 0, succeeded: 0, failedOnly: 0 },
  runs: {
    total: 0,
    succeeded: 0,
    partial: 0,
    failed: 0,
    skipped: 0,
    running: 0,
  },
  runFailures: [],
  calls: { total: 0, successful: 0, unavailable: 0 },
  models: [],
  rejections: [],
  outageHours: 0,
  sources: { failing: [], stale: 0, staleTowns: 0 },
  noSources: [],
  alerts: { opened: 0, resolved: 0 },
  improvements: [],
};

/** Healthy empty replies for `/api/local-hub/operations/<name>`. */
const HEALTHY_OPERATIONS: Record<string, unknown> = {
  'pipeline-dashboard': {
    data: {
      health: { towns: [] },
      digest: QUIET_DIGEST,
      trend: [],
      timeZone: 'America/New_York',
    },
  },
  'official-candidates': { data: [] },
  backfill: { data: null },
  density: { data: { rows: [] } },
  'takedown-notices': { data: [] },
  'source-requests': { data: { items: [], total: 0 } },
};

/** The same, for paths that carry an id. */
const HEALTHY_PATTERNS: Array<[RegExp, unknown]> = [
  [
    /^\/api\/directory\/towns\/[^/]+\/duplicate-cases$/,
    { cases: [], total: 0 },
  ],
  [
    /^\/api\/directory\/towns\/[^/]+\/listing-reports$/,
    { reports: [], total: 0 },
  ],
  [
    /^\/api\/directory\/towns\/[^/]+\/business-link-requests$/,
    { requests: [], nextCursor: null },
  ],
  [
    /^\/api\/directory\/towns\/[^/]+\/boundary-lock$/,
    { locked: false, townName: 'Testville', lock: null },
  ],
  [/^\/api\/directory\/towns\/[^/]+\/boundary-candidate$/, { candidate: null }],
  [
    /^\/api\/directory\/towns\/[^/]+\/address-review-candidates$/,
    { candidates: [] },
  ],
  [
    /^\/api\/directory\/towns\/[^/]+\/business-identity-review$/,
    {
      health: {
        unresolved: 0,
        absent: 0,
        awaitingOwner: 0,
        carryIncomplete: 0,
        carriedUnbound: 0,
      },
      queue: { carriedUnbound: [], unresolved: [], awaitingOwner: [] },
    },
  ],
  [
    /^\/api\/directory\/towns\/[^/]+\/listing-suppressions$/,
    { suppressions: [] },
  ],
  [/^\/api\/social\/community\/[^/]+\/members$/, []],
  // The gateway answers null when a community has no elected manager.
  [/^\/api\/communities\/[^/]+\/manager$/, null],
];

/** Calls the stub did not know, per page, for the console guard to report. */
export const unstubbedByPage = new WeakMap<Page, string[]>();

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

/**
 * Stub the gateway the console talks to. The session starts signed out and
 * becomes valid once the login call has been made, as the real cookie would.
 * Anything not listed answers 503 so a page shows "Unavailable" rather than
 * an empty list that looks healthy.
 */
export async function installApiMocks(
  page: Page,
  options: ApiMockOptions = {}
): Promise<void> {
  const roles = options.roles ?? [
    {
      role: {
        name: 'owner_console_owner',
        permissions: [
          ...flattenNav().flatMap(({ leaf }) =>
            leaf.requiredPermission ? [{ name: leaf.requiredPermission }] : []
          ),
          { name: 'contact-leads.update' },
          { name: 'contact-leads.respond' },
        ],
      },
    },
  ];
  const attention = options.attention === undefined ? [] : options.attention;
  const communities =
    options.communities === undefined ? [MOCK_TOWN] : options.communities;
  let signedIn = false;
  // Membership decisions made through the stub, so a reload shows them.
  const memberStatuses = new Map<string, string>();
  const withMemberStatuses = (body: unknown): unknown =>
    Array.isArray(body) && memberStatuses.size > 0
      ? body.map((item) =>
          item && typeof item === 'object' && memberStatuses.has(item.id)
            ? { ...item, status: memberStatuses.get(item.id) }
            : item
        )
      : body;
  const unstubbed: string[] = [];
  unstubbedByPage.set(page, unstubbed);

  // The offline console exercises fallback fonts without contacting Google.
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ contentType: 'text/css', body: '' })
  );
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    if (path === '/api/authentication/login' && method === 'POST') {
      signedIn = true;
      return json(route, { data: { userId: 'u1' } }, 201);
    }
    if (path === '/api/authentication/session') {
      return signedIn
        ? json(route, {
            data: {
              userId: 'u1',
              profileId: 'p1',
              email: 'owner@example.test',
              name: 'Owner',
            },
          })
        : json(route, { message: 'Unauthorized' }, 401);
    }
    if (path === '/api/authentication/logout') {
      signedIn = false;
      return json(route, {});
    }
    if (path === '/api/oauth/config') {
      return json(route, { providers: [] });
    }
    const decision = path.match(
      /^\/api\/social\/community\/members\/([^/]+)\/(approve|reject|suspend|reactivate)$/
    );
    if (decision && method === 'POST') {
      const [, memberId, action] = decision;
      const status = {
        approve: 'approved',
        reject: 'rejected',
        suspend: 'suspended',
        reactivate: 'approved',
      }[action as 'approve' | 'reject' | 'suspend' | 'reactivate'];
      memberStatuses.set(memberId, status);
      return json(route, { id: memberId, status }, 201);
    }
    if (method === 'GET') {
      const override = options.overrides?.[path];
      if (override !== undefined) return json(route, override);
      const patterned = options.patternOverrides?.find(([pattern]) =>
        pattern.test(path)
      );
      if (patterned) return json(route, withMemberStatuses(patterned[1]));
    }
    if (path.startsWith('/api/permissions/user-roles/')) {
      return json(route, roles);
    }
    if (path === '/api/communities') {
      return communities === null
        ? json(route, { message: 'unavailable' }, 503)
        : json(route, communities);
    }
    if (path.startsWith('/api/local-hub/operations/')) {
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (options.operations === null) {
        return json(route, { message: 'unavailable' }, 503);
      }
      const body = options.operations?.[name] ?? HEALTHY_OPERATIONS[name];
      if (body !== undefined) return json(route, body);
    }
    if (path === '/api/owner/attention') {
      return attention === null
        ? json(route, { message: 'unavailable' }, 503)
        : json(route, {
            generatedAt: new Date().toISOString(),
            items: attention,
          });
    }
    if (path === '/api/owner/health') {
      return json(route, []);
    }
    if (method === 'GET') {
      const exact = HEALTHY_GETS[path];
      if (exact !== undefined) return json(route, exact);
      const match = HEALTHY_PATTERNS.find(([pattern]) => pattern.test(path));
      if (match) return json(route, match[1]);
    }
    // Fire-and-forget telemetry the console posts about itself.
    if (path === '/api/performance/rum' && method === 'POST') {
      return json(route, {}, 202);
    }
    unstubbed.push(`${method} ${path}`);
    return json(route, { message: 'not stubbed' }, 503);
  });
}

/**
 * Lets one test name the console errors it provokes on purpose (a stub that
 * answers 503 so a page shows Unavailable, say). Nothing is allowed unless a
 * test asks, and each entry should say why.
 */
export interface ConsoleGuard {
  allow(...patterns: RegExp[]): void;
}

/**
 * `test` for the mocked suite. An auto fixture watches every page the test
 * opens and fails it, once the body is done, on any uncaught page error, any
 * console.error, or any /api call the stub does not cover. Specs import this
 * instead of `@playwright/test`'s own `test`, so no mocked test can skip it.
 */
export const test = base.extend<{ consoleGuard: ConsoleGuard }>({
  consoleGuard: [
    async ({ page }, use) => {
      const allowed: RegExp[] = [];
      const problems: string[] = [];
      page.on('pageerror', (error) =>
        problems.push(`pageerror: ${error.message}`)
      );
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        const url = message.location().url;
        // Browsers ask for /favicon.ico on their own; the console ships none.
        if (/\/favicon\.ico$/.test(url)) return;
        // Every signed-out visit probes the session first and gets a 401: that
        // is the sign-in redirect working, and the browser logs it.
        if (
          /status of 401/.test(text) &&
          new URL(url).pathname === '/api/authentication/session'
        ) {
          return;
        }
        if (allowed.some((pattern) => pattern.test(text))) return;
        problems.push(
          `console.error on ${new URL(page.url()).pathname}: ${text} (${url})`
        );
      });

      await use({ allow: (...patterns) => allowed.push(...patterns) });

      expect.soft(problems, 'unexpected console errors').toEqual([]);
      expect
        .soft(
          unstubbedByPage.get(page) ?? [],
          'API calls the mock does not stub'
        )
        .toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
