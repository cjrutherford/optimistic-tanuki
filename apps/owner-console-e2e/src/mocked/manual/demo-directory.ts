import { ApiMockOptions } from '../fixtures';

/**
 * Rows for every Directory and Daylight queue, plus the system pages
 * (performance, video) that the other demo data leaves empty. Every town
 * route matches any town id, so a spec may pick any town.
 */
const NOW = '2026-11-23T15:00:00.000Z';
const EARLIER = '2026-11-22T09:30:00.000Z';

/** Version 4 UUIDs: the console refuses a town or business id that is not one. */
const id = (n: number): string =>
  `${n.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;

const TOWN = '/api/directory/towns/[^/]+';
const at = (suffix: string, flags = ''): RegExp =>
  new RegExp(`^${TOWN}/${suffix}$`, flags);

/* --------------------------- Per-town queues --------------------------- */

const geocode = {
  status: 'matched',
  normalizedAddress: '12 Main St, Maple Hollow, VT 05001',
  precision: 'rooftop',
  distanceMeters: 14,
  provider: 'geoapify',
  checkedAt: EARLIER,
};

const candidate = (
  n: number,
  name: string,
  category: string,
  address: string
) => ({
  id: id(0xa000 + n),
  communityId: id(0xc000),
  scanId: 'scan-2026-10-22',
  sourceFileRowNumber: String(120 + n),
  name,
  category,
  point: { lat: 43.7 + n / 1000, lon: -72.3 - n / 1000 },
  addresses: [address],
  websites: [`https://${name.toLowerCase().replace(/\W+/g, '')}.example.com`],
  phones: [`+1802555010${n}`],
  rights: 'reviewed',
  risk: { residential: n === 2, sensitive: false, adult: false },
  geocode: { ...geocode, normalizedAddress: address },
  officialEvidence: {
    url: 'https://www.maplehollow.example.gov/business-licenses',
    status: 'fetched',
    nameMatch: true,
    addressMatch: n !== 2,
    phoneMatch: false,
    websiteMatch: true,
    fetchedAt: EARLIER,
    evidenceHash: 'e3b0c44298fc1c149afbf4c8996fb924',
    transport: 'https',
  },
  verdict: n === 2 ? 'needs_human' : 'likely_valid',
  reasons: n === 2 ? ['residential_address'] : ['address_not_on_official_list'],
  checks: {},
  policyVersion: '2026.10',
  versionToken: `v${n}-token`,
  status: 'needs_human',
  createdAt: EARLIER,
  updatedAt: EARLIER,
});

const ADDRESS_CANDIDATES = [
  candidate(1, 'Hollow Hardware', 'stores', '12 Main St, Maple Hollow, VT'),
  candidate(
    2,
    'Birch Street Bakery',
    'restaurants',
    '7 Birch St, Maple Hollow'
  ),
  candidate(3, 'Ridge Realty', 'services', '41 Ridge Rd, Maple Hollow, VT'),
];

const BUSINESS = (n: number) => id(0xb000 + n);
const identityRow = (n: number, cause?: string) => ({
  businessId: BUSINESS(n),
  scanId: 'scan-2026-10-22',
  sourceFileRowNumber: String(200 + n),
  versionToken: `b${n}-token`,
  ...(cause ? { cause } : {}),
});

const IDENTITY_QUEUE = {
  health: {
    unresolved: 2,
    absent: 0,
    awaitingOwner: 1,
    carryIncomplete: 0,
    carriedUnbound: 1,
  },
  queue: {
    carriedUnbound: [identityRow(4)],
    unresolved: [
      identityRow(1, 'name_changed'),
      identityRow(2, 'address_changed'),
    ],
    awaitingOwner: [identityRow(3)],
  },
};

const listing = (name: string, category: string) => ({
  name,
  category,
  addresses: ['12 Main St, Maple Hollow, VT'],
  phones: ['+18025550101'],
  websites: ['https://example.com'],
  sources: ['overture'],
  scanId: 'scan-2026-10-22',
  sourceFileRowNumber: '121',
  hidden: false,
});

const DUPLICATE_LIST = {
  cases: [
    {
      caseId: id(0xd001),
      state: 'queued',
      rule: 'same_address_similar_name',
      weakerBasis: false,
      distanceMeters: 8,
      keptName: 'Hollow Hardware',
      hiddenName: 'Hollow Hardware & Supply',
      createdAt: EARLIER,
      status: 'open',
    },
    {
      caseId: id(0xd002),
      state: 'queued',
      rule: 'same_phone',
      weakerBasis: true,
      distanceMeters: 120,
      keptName: 'Maple Diner',
      hiddenName: 'The Maple Diner',
      createdAt: EARLIER,
      status: 'open',
    },
  ],
  total: 2,
  limit: 25,
  offset: 0,
  counts: { open: 2, autoResolved: 5, stale: 0, reviewed: 11 },
};

const duplicateDetail = {
  ...DUPLICATE_LIST.cases[0],
  decidedAt: null,
  keptListing: listing('Hollow Hardware', 'stores'),
  hiddenListing: {
    ...listing('Hollow Hardware & Supply', 'stores'),
    hidden: true,
  },
  history: [],
};

const REPORTS = {
  reports: [
    {
      reportId: id(0xe001),
      listingId: id(0xb001),
      listingName: 'Hollow Hardware',
      reasonCode: 'closed',
      note: 'The shop closed in September.',
      status: 'received',
      priority: 'normal',
      createdAt: EARLIER,
      decidedById: null,
      decidedAt: null,
      decisionNote: null,
      suppressionId: null,
    },
    {
      reportId: id(0xe002),
      listingId: id(0xb002),
      listingName: 'Birch Street Bakery',
      reasonCode: 'wrong_address',
      note: 'It moved to Elm Street.',
      status: 'received',
      priority: 'normal',
      createdAt: EARLIER,
      decidedById: null,
      decidedAt: null,
      decisionNote: null,
      suppressionId: null,
    },
  ],
  total: 2,
};

const SUPPRESSIONS = {
  suppressions: [
    {
      suppressionId: id(0xf001),
      listingId: id(0xb005),
      listingName: 'Old Mill Antiques',
      reasonCode: 'closed',
      note: 'Confirmed closed by the owner.',
      actorId: id(1),
      createdAt: EARLIER,
      liftedAt: null,
      liftReasonCode: null,
      liftedById: null,
    },
  ],
};

const LINK_REQUESTS = {
  requests: [
    {
      listingId: id(0xb001),
      requestId: id(0x9001),
      businessCommunityId: id(0x9101),
      ownerId: id(0x9201),
    },
  ],
  nextCursor: null,
};

const BOUNDARY_CANDIDATE = {
  candidate: {
    communityId: id(0xc000),
    changeToken: 'change-1',
    geographyHash: 'a1b2c3d4e5f60718',
    geoid: '5043750',
    layer: 'place',
    vintage: 2024,
    stateFips: '50',
    archiveSha256: '9f86d081884c7d659a2feaa0c55ad015',
    reviewContext: {
      name: 'Maple Hollow',
      city: 'Maple Hollow',
      adminArea: 'VT',
      countryCode: 'US',
      localityType: 'town',
    },
  },
};

/* ----------------------------- Global queues ----------------------------- */

const TAXONOMY_CASES = {
  cases: [
    {
      id: id(0x7001),
      townId: id(0xc000),
      listingId: id(0xb001),
      reason: 'unmapped_taxonomy',
      name: 'WVMT Community Radio',
      observedCategory: 'radio_station',
      status: 'open',
      assignedCategoryId: null,
      assignedPlaceTypeId: null,
      createdAt: EARLIER,
      updatedAt: EARLIER,
      versionToken: 'tc1',
    },
    {
      id: id(0x7002),
      townId: id(0xc000),
      listingId: id(0xb002),
      reason: 'ambiguous_taxonomy',
      name: 'Valley Auto Sales',
      observedCategory: 'auto_dealer',
      status: 'open',
      assignedCategoryId: null,
      assignedPlaceTypeId: null,
      createdAt: EARLIER,
      updatedAt: EARLIER,
      versionToken: 'tc2',
    },
  ],
  total: 2,
};

const TAXONOMY_MAPPINGS = {
  versions: [
    {
      id: '2026.10',
      sourceHash: 'abc123def456',
      unmappedPolicy: 'keep_legacy',
      active: true,
      installedById: id(1),
      createdAt: EARLIER,
      activatedAt: EARLIER,
      rowCount: 412,
    },
    {
      id: '2026.09',
      sourceHash: '0f1e2d3c4b5a',
      unmappedPolicy: 'keep_legacy',
      active: false,
      installedById: id(1),
      createdAt: '2026-10-01T09:00:00.000Z',
      activatedAt: null,
      rowCount: 398,
    },
  ],
  available: [
    { id: '2026.10', installed: true },
    { id: '2026.09', installed: true },
    { id: '2026.11', installed: false },
  ],
};

const taxonomyRun = (n: number, mode: string, status: string) => ({
  id: id(0x6000 + n),
  mappingVersion: '2026.10',
  scope: 'all',
  townId: null,
  mode,
  phase: mode === 'apply' ? 'apply' : 'plan',
  status,
  actorId: id(1),
  reason: 'Install the October taxonomy.',
  expectedPlanHash: null,
  planHash: 'plan-hash-' + n,
  scannedRows: 4120,
  changedRows: 96,
  appliedRows: mode === 'apply' ? 96 : 0,
  restoredRows: 0,
  driftedRows: 0,
  attempts: 1,
  cancelRequested: false,
  summary: {
    transitions: [
      {
        from: 'restaurants',
        to: 'places_and_landmarks',
        count: 12,
        samples: [{ scanId: 'scan-2026-10-22', row: '14', name: 'Town Green' }],
      },
    ],
    unchanged: 3980,
    unmapped: 31,
    excluded: 13,
    truncatedTransitions: 0,
  },
  lastError: null,
  createdAt: EARLIER,
  updatedAt: EARLIER,
  completedAt: status === 'running' ? null : EARLIER,
});

const TAXONOMY_RUNS = {
  runs: [
    taxonomyRun(1, 'dry_run', 'complete'),
    taxonomyRun(2, 'apply', 'running'),
    taxonomyRun(3, 'apply', 'complete'),
  ],
  total: 3,
};

const BINDINGS = {
  bindings: [
    {
      id: id(0x5001),
      townId: id(0xc000),
      townName: 'Maple Hollow, VT',
      listing: { scanId: 'scan-2026-10-22', sourceFileRowNumber: '121' },
      provenance: 'reviewed',
      stateCause: 'source_changed',
      suspendedAt: EARLIER,
    },
    {
      id: id(0x5002),
      townId: id(0xc000),
      townName: 'Maple Hollow, VT',
      listing: { scanId: 'scan-2026-10-22', sourceFileRowNumber: '122' },
      provenance: 'reviewed',
      stateCause: 'name_changed',
      suspendedAt: EARLIER,
    },
  ],
  total: 2,
  nextCursor: null,
};

const RIGHTS = {
  cases: [
    {
      id: id(0x4001),
      scope: 'field',
      subjectKey: 'overture:phones',
      provider: 'overture',
      releaseId: '2026-10-22.0',
      field: 'phones',
      dataset: null,
      license: 'CC BY 4.0',
      sourcePointer: null,
      ambiguous: true,
      reasons: ['license_unclear'],
      observedRows: 1840,
      status: 'in_review',
      createdAt: EARLIER,
      updatedAt: EARLIER,
      versionToken: 'r1',
    },
  ],
  total: 1,
};

const EXPORTS = {
  items: [
    {
      id: id(0x3001),
      actorId: id(1),
      releaseId: '2026-10-22.0',
      scope: {},
      format: 'jsonl',
      status: 'complete',
      attempts: 1,
      errorCode: null,
      rowCount: 4120,
      excludedRows: 38,
      byteCount: 5242880,
      sha256: 'b94d27b9934d3e08a52e52d7da7dabfade',
      schemaVersion: '1',
      expiresAt: '2026-12-22T00:00:00.000Z',
      completedAt: EARLIER,
      withdrawnAt: null,
      createdAt: EARLIER,
      updatedAt: EARLIER,
    },
    {
      id: id(0x3002),
      actorId: id(1),
      releaseId: '2026-10-22.0',
      scope: { communityId: id(0xc000) },
      format: 'jsonl',
      status: 'failed',
      attempts: 3,
      errorCode: 'storage_unavailable',
      rowCount: null,
      excludedRows: null,
      byteCount: null,
      sha256: null,
      schemaVersion: null,
      expiresAt: null,
      completedAt: null,
      withdrawnAt: null,
      createdAt: EARLIER,
      updatedAt: EARLIER,
    },
  ],
  total: 2,
};

const CONTROLS = {
  controls: [
    {
      key: 'provider_acquisition',
      paused: false,
      reason: null,
      version: 0,
      updatedBy: null,
      updatedAt: null,
    },
    {
      key: 'export_worker',
      paused: false,
      reason: null,
      version: 1,
      updatedBy: id(1),
      updatedAt: EARLIER,
    },
    {
      key: 'taxonomy_worker',
      paused: true,
      reason: 'Waiting on the November mapping.',
      version: 2,
      updatedBy: id(1),
      updatedAt: EARLIER,
    },
  ],
};

/* ------------------------------- Daylight ------------------------------- */

const PIPELINE_HEALTH = {
  data: {
    configured: true,
    checkedAt: NOW,
    towns: [
      {
        slug: 'maple-hollow',
        name: 'Maple Hollow',
        lastRun: {
          runId: 412,
          status: 'completed',
          cadence: 'daily',
          startedAt: '2026-11-23T06:00:00.000Z',
          completedAt: '2026-11-23T06:04:12.000Z',
          currentStage: null,
          error: null,
        },
        problems: [
          {
            sourceId: 'select-board-agendas',
            adapter: 'civicplus-agenda',
            status: 'stale',
            stalenessDays: 9,
            consecutiveFailures: 0,
            lastSuccessAt: '2026-11-14T06:00:00.000Z',
          },
        ],
        requestCount: 2,
      },
      {
        slug: 'brook-landing',
        name: 'Brook Landing',
        lastRun: null,
        problems: [],
        noSources: true,
        requestCount: 4,
      },
    ],
  },
};

const DAYLIGHT_OPERATIONS: Record<string, unknown> = {
  'pipeline-dashboard': {
    data: {
      health: PIPELINE_HEALTH.data,
      digest: {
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
      },
      trend: [],
      timeZone: 'America/New_York',
    },
  },
  'official-candidates': {
    data: [
      {
        id: id(0x2001),
        slug: 'maple-hollow',
        townName: 'Maple Hollow',
        name: 'Dana Whitcomb',
        role: 'Select Board Chair',
        sourceAgendaId: 'agenda-2026-11-10',
        firstSeen: '2026-11-10T00:00:00.000Z',
        lastSeen: '2026-11-17T00:00:00.000Z',
        status: 'pending',
        townHasOfficials: true,
      },
    ],
  },
  density: {
    data: {
      rows: [
        {
          localitySlug: 'maple-hollow',
          town: 'Maple Hollow',
          active: 38,
          everContributed: 61,
          reports: 44,
          corroborations: 19,
          corroborated: 12,
          quotable: 9,
          confirmed: 7,
          contradicted: 1,
          meetings: 6,
          meetingsWithContributions: 4,
          officials: 5,
        },
      ],
    },
  },
  'takedown-notices': { data: [] },
  'source-requests': {
    data: {
      items: [
        {
          id: id(0x1001),
          slug: 'maple-hollow',
          townName: 'Maple Hollow',
          userId: id(0x1101),
          note: 'The planning board posts its agendas on a separate site.',
          status: 'pending',
          createdAt: EARLIER,
          decidedBy: null,
          decidedAt: null,
          decisionReason: null,
        },
      ],
      total: 1,
    },
  },
  health: {
    data: {
      slug: 'maple-hollow',
      name: 'Maple Hollow',
      sources: [
        {
          sourceKey: 'select-board-agendas',
          name: 'Select Board agendas',
          adapter: 'civicplus-agenda',
          status: 'quiet',
          lastAttemptAt: NOW,
          lastSuccessAt: '2026-11-14T06:00:00.000Z',
          consecutiveFailures: 0,
          items7d: 0,
          errors7d: 0,
          newestPublished: '2026-11-10T00:00:00.000Z',
        },
        {
          sourceKey: 'town-news-feed',
          name: 'Town news feed',
          adapter: 'rss',
          status: 'healthy',
          lastAttemptAt: NOW,
          lastSuccessAt: NOW,
          consecutiveFailures: 0,
          items7d: 11,
          errors7d: 0,
          newestPublished: '2026-11-22T00:00:00.000Z',
        },
      ],
    },
  },
  overrides: {
    data: [
      {
        id: id(0x1201),
        slug: 'maple-hollow',
        sourceKey: 'legacy-bulletin',
        kind: 'block',
        reason: 'Posts personal notices.',
        actor: 'owner@example.test',
        createdAt: EARLIER,
      },
    ],
  },
  decisions: { data: { items: [], total: 0 } },
};

/* ------------------------------- System ------------------------------- */

const PERFORMANCE_SUMMARY = [
  {
    appId: 'towne-square',
    route: '/',
    renderMode: 'ssr',
    metrics: {
      lcp: { samples: 412, p50: 1480, p75: 2210, p95: 3640 },
      ttfb: { samples: 412, p50: 210, p75: 340, p95: 720 },
    },
  },
];

const PERFORMANCE_ALERTS = [
  {
    id: id(0x8001),
    appId: 'towne-square',
    route: '/',
    metric: 'lcp',
    severity: 'warning',
    state: 'active',
    threshold: 2500,
    observed: 3640,
    createdAt: EARLIER,
  },
];

const PERFORMANCE_RUNTIME = [
  {
    appId: 'towne-square',
    source: 'otel',
    observedAt: NOW,
    cpuUtilization: 0.31,
    memoryRssBytes: 412_000_000,
    gcPauseMs: 14,
    gcPauseCount: 22,
  },
];

const videoJob = (n: number, status: string, error: string | null) => ({
  id: id(0x1f00 + n),
  title: `Selectboard meeting ${n}`,
  processingStatus: status,
  processingError: error,
  updatedAt: EARLIER,
});

const VIDEO_OVERVIEW = {
  totals: { pending: 1, processing: 1, ready: 14, failed: 2 },
  jobs: [
    videoJob(1, 'failed', 'Transcoder exited with code 1'),
    videoJob(2, 'failed', 'Source file is corrupt'),
    videoJob(3, 'processing', null),
    videoJob(4, 'pending', null),
    videoJob(5, 'ready', null),
  ],
  queue: { activeJobs: 1, queuedJobs: 1, maxConcurrentJobs: 2 },
};

/* ------------------------------ Assembly ------------------------------ */

export function demoDirectoryOptions(): ApiMockOptions {
  return {
    overrides: {
      '/api/directory/taxonomy/cases': TAXONOMY_CASES,
      '/api/directory/taxonomy/mappings': TAXONOMY_MAPPINGS,
      '/api/directory/taxonomy/runs': TAXONOMY_RUNS,
      '/api/directory/reviewed-bindings': BINDINGS,
      '/api/directory/rights-cases': RIGHTS,
      '/api/directory/exports': EXPORTS,
      '/api/directory/operations/controls': CONTROLS,
      '/api/performance/summary': PERFORMANCE_SUMMARY,
      '/api/performance/alerts': PERFORMANCE_ALERTS,
      '/api/performance/runtime': PERFORMANCE_RUNTIME,
      '/api/videos/processing/overview': VIDEO_OVERVIEW,
    },
    patternOverrides: [
      [
        /^\/api\/directory\/taxonomy\/cases\/[^/]+$/,
        { ...TAXONOMY_CASES.cases[0], history: [] },
      ],
      [
        at('boundary-lock'),
        { locked: false, townName: 'Maple Hollow', lock: null },
      ],
      [at('boundary-candidate'), BOUNDARY_CANDIDATE],
      [at('address-review-candidates'), { candidates: ADDRESS_CANDIDATES }],
      [
        at('address-review-candidates/[^/]+'),
        {
          id: ADDRESS_CANDIDATES[0].id,
          status: 'needs_human',
          versionToken: 'v1-token',
          history: [],
        },
      ],
      [at('business-identity-review'), IDENTITY_QUEUE],
      [
        at('business-identity-review/[^/]+'),
        {
          businessId: BUSINESS(1),
          state: 'active',
          successorId: null,
          stateCause: null,
          versionToken: 'b1-token',
          history: [],
        },
      ],
      [at('business-link-requests'), LINK_REQUESTS],
      [
        at('local-evaluation-listings/[^/]+'),
        listing('Hollow Hardware', 'stores'),
      ],
      [at('duplicate-cases'), DUPLICATE_LIST],
      [at('duplicate-cases/samples'), { samples: [] }],
      [at('duplicate-cases/[^/]+'), duplicateDetail],
      [at('listing-reports'), REPORTS],
      [at('listing-suppressions'), SUPPRESSIONS],
      [
        /^\/api\/social\/community\/[^/]+$/,
        { name: 'Hollow Hardware', slug: 'hollow-hardware' },
      ],
    ],
    operations: DAYLIGHT_OPERATIONS,
  };
}

/** The ids the dialog and happy-path specs act on. */
export const DEMO_DIRECTORY_IDS = {
  addressCandidate: ADDRESS_CANDIDATES[0].id,
  duplicateCase: DUPLICATE_LIST.cases[0].caseId,
  performanceAlert: id(0x8001),
};
