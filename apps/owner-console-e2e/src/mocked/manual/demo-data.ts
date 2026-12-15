import { demoDirectoryOptions } from './demo-directory';
import type { ApiMockOptions } from '../fixtures';

/**
 * A fictional demo dataset for the operator-manual screenshots. Every name,
 * town and address here is invented; emails use example.test or example.com.
 * Shapes follow what the console reads from the gateway (see the components
 * and `HEALTHY_GETS` in `../fixtures.ts`).
 */

/** The fixed "now" the screenshots are taken at, so ages and dates repeat. */
export const DEMO_NOW = '2026-11-23T15:00:00.000Z';

/**
 * Town ids are UUIDs, as the gateway issues them: the per-town directory pages
 * refuse any other shape ("This town is unavailable").
 */
export const MAPLE_HOLLOW_ID = '3f2a6c1e-8b4d-4e7a-9c15-2d0b7a6e4f10';
export const BROOK_LANDING_ID = '9a7d3b52-1c6e-4f08-b2a4-5e8d1c7f3a96';

export const DEMO_TOWN = {
  id: MAPLE_HOLLOW_ID,
  name: 'Maple Hollow',
  city: 'Maple Hollow',
  adminArea: 'VT',
  localityType: 'city',
};

const days = (n: number, hour = 15): string => {
  const date = new Date(DEMO_NOW);
  date.setUTCDate(date.getUTCDate() - n);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};

const hoursAgo = (n: number): string =>
  new Date(Date.parse(DEMO_NOW) - n * 3_600_000).toISOString();

/* ------------------------------ Towns ------------------------------ */

const town = (
  id: string,
  name: string,
  adminArea: string,
  population: number,
  lat: number,
  lng: number
) => ({
  id,
  name,
  slug: name.toLowerCase().replace(/\s+/g, '-'),
  description: `Community hub for ${name}, ${adminArea}.`,
  ownerId: 'u1',
  ownerProfileId: 'p1',
  appScope: 'local-hub',
  isPrivate: false,
  joinPolicy: 'public',
  tags: [],
  memberCount: 0,
  createdAt: days(120),
  updatedAt: days(3),
  localityType: 'city',
  countryCode: 'US',
  adminArea,
  city: name,
  lat,
  lng,
  population,
  timezone: 'America/New_York',
});

const community = (
  id: string,
  name: string,
  description: string,
  parentId: string,
  memberCount: number,
  joinPolicy: 'public' | 'approval_required' | 'invite_only' = 'public',
  ownerId = 'u1'
) => ({
  id,
  name,
  slug: id.replace('community-', ''),
  parentId,
  description,
  ownerId,
  ownerProfileId: 'p1',
  appScope: 'local-hub',
  isPrivate: joinPolicy === 'invite_only',
  joinPolicy,
  tags: [],
  memberCount,
  createdAt: days(90),
  updatedAt: days(5),
  localityType: null,
  adminArea: null,
  city: null,
});

export const DEMO_COMMUNITIES = [
  town(MAPLE_HOLLOW_ID, 'Maple Hollow', 'VT', 8420, 44.26, -72.57),
  town(BROOK_LANDING_ID, 'Brook Landing', 'NH', 3150, 43.71, -71.62),
  community(
    'community-hollow-gardeners',
    'Hollow Gardeners',
    'Seed swaps, plot sharing and the spring plant sale.',
    MAPLE_HOLLOW_ID,
    214
  ),
  community(
    'community-hollow-parents',
    'Maple Hollow Parents',
    'School updates, carpools and playground news.',
    MAPLE_HOLLOW_ID,
    388,
    'approval_required'
  ),
  community(
    'community-select-board-watch',
    'Select Board Watch',
    'Agendas and minutes from town meetings, discussed in the open.',
    MAPLE_HOLLOW_ID,
    162,
    'public',
    // Owned by someone else: the signed-in owner can look but not change it.
    'u-select-board-chair'
  ),
  community(
    'community-trail-keepers',
    'Trail Keepers',
    'Volunteers who maintain the Hollow Ridge trails.',
    MAPLE_HOLLOW_ID,
    97,
    'invite_only'
  ),
  community(
    'community-brook-makers',
    'Brook Landing Makers',
    'Workshop nights at the old mill.',
    BROOK_LANDING_ID,
    71
  ),
];

const member = (
  id: string,
  communityId: string,
  profileId: string,
  role: string,
  status: string,
  joinedDays: number
) => ({
  id,
  communityId,
  userId: `u-${profileId}`,
  profileId,
  role,
  status,
  joinedAt: days(joinedDays),
});

const MEMBERS_BY_COMMUNITY: Record<string, unknown[]> = {
  'community-hollow-gardeners': [
    member('m1', 'community-hollow-gardeners', 'p2', 'admin', 'approved', 80),
    member('m2', 'community-hollow-gardeners', 'p3', 'member', 'approved', 40),
    member('m3', 'community-hollow-gardeners', 'p5', 'member', 'pending', 2),
  ],
  'community-hollow-parents': [
    member('m4', 'community-hollow-parents', 'p3', 'admin', 'approved', 70),
    member('m5', 'community-hollow-parents', 'p4', 'moderator', 'approved', 30),
    member('m10', 'community-hollow-parents', 'p6', 'member', 'suspended', 12),
  ],
  'community-select-board-watch': [
    member('m6', 'community-select-board-watch', 'p4', 'admin', 'approved', 60),
    member('m7', 'community-select-board-watch', 'p6', 'member', 'approved', 9),
    member('m11', 'community-select-board-watch', 'p5', 'member', 'pending', 1),
  ],
  'community-trail-keepers': [
    member('m8', 'community-trail-keepers', 'p2', 'admin', 'approved', 50),
  ],
  'community-brook-makers': [
    member('m9', 'community-brook-makers', 'p6', 'admin', 'approved', 33),
  ],
};

const MANAGERS_BY_COMMUNITY: Record<string, unknown> = {
  'community-hollow-gardeners': { userId: 'u-p2', profileId: 'p2' },
  'community-hollow-parents': { userId: 'u-p3', profileId: 'p3' },
  'community-select-board-watch': { userId: 'u-p4', profileId: 'p4' },
};

/* ------------------------------ People ------------------------------ */

const profile = (
  id: string,
  name: string,
  email: string,
  bio: string,
  appScope: string,
  joinedDays: number
) => ({
  id,
  userId: `u-${id}`,
  profileName: name,
  email,
  bio,
  avatarUrl: '',
  appScope,
  createdAt: days(joinedDays),
  updatedAt: days(1),
});

export const DEMO_PROFILES = [
  profile(
    'p1',
    'Avery Quinn',
    'avery.quinn@example.test',
    'Operator for the Maple Hollow civic hub.',
    'owner-console',
    200
  ),
  profile(
    'p2',
    'Marisol Vega',
    'marisol.vega@example.test',
    'Community gardener and trail volunteer.',
    'local-hub',
    150
  ),
  profile(
    'p3',
    'Jonas Whitfield',
    'jonas.whitfield@example.test',
    'Parent, school board volunteer.',
    'local-hub',
    140
  ),
  profile(
    'p4',
    'Priya Raman',
    'priya.raman@example.test',
    'Reads every select board agenda so you do not have to.',
    'local-hub',
    120
  ),
  profile(
    'p5',
    'Tobias Lindqvist',
    'tobias.lindqvist@example.test',
    'New in town, loves a good seed swap.',
    'local-hub',
    6
  ),
  profile(
    'p6',
    'Hana Okafor',
    'hana.okafor@example.test',
    'Runs workshop nights at the Brook Landing mill.',
    'local-hub',
    90
  ),
];

/* --------------------- Roles, scopes, permissions --------------------- */

const SCOPES = [
  ['scope-owner-console', 'owner-console', 'Owner Console operators'],
  ['scope-global', 'global', 'Platform-wide administration'],
  ['scope-local-hub', 'local-hub', 'Towne Square civic hubs'],
  ['scope-store', 'store', 'Storefront and appointments'],
  ['scope-social', 'social', 'Social network features'],
  ['scope-leads-app', 'leads-app', 'Lead tracking'],
].map(([id, name, description]) => ({
  id,
  name,
  description,
  active: true,
  created_at: days(300),
}));

const scopeNamed = (name: string) => SCOPES.find((s) => s.name === name);

const PERMISSION_ROWS: Array<[string, string, string, string]> = [
  ['owner_console.manage', 'owner-console', 'manage', 'owner-console'],
  ['post.read', 'post', 'read', 'local-hub'],
  ['post.moderate', 'post', 'moderate', 'local-hub'],
  ['forum.moderate', 'forum', 'moderate', 'local-hub'],
  ['community.update', 'community', 'update', 'local-hub'],
  ['community.admin', 'community', 'admin', 'local-hub'],
  ['product.create', 'product', 'create', 'store'],
  ['product.update', 'product', 'update', 'store'],
  ['order.read', 'order', 'read', 'store'],
  ['appointment.update', 'appointment', 'update', 'store'],
  ['lead.read', 'lead', 'read', 'leads-app'],
  ['lead.update', 'lead', 'update', 'leads-app'],
  ['profile.read', 'profile', 'read', 'global'],
  ['role.admin', 'role', 'admin', 'global'],
];

const PERMISSIONS = PERMISSION_ROWS.map(
  ([name, resource, action, scope], index) => ({
    id: `perm-${index + 1}`,
    name,
    description: `Allows ${action} on ${resource}.`,
    resource,
    action,
    appScope: scopeNamed(scope),
    created_at: days(300),
  })
);

const permissionsNamed = (...names: string[]) =>
  PERMISSIONS.filter((p) => names.includes(p.name));

const ROLE_ROWS: Array<[string, string, string, string[]]> = [
  [
    'owner_console_owner',
    'Full access to the Owner Console.',
    'owner-console',
    ['owner_console.manage', 'role.admin', 'profile.read'],
  ],
  [
    'global_admin',
    'Platform administrator across every app.',
    'global',
    ['role.admin', 'profile.read'],
  ],
  [
    'forum_moderator',
    'Hides and restores forum threads and posts.',
    'global',
    ['forum.moderate', 'post.read'],
  ],
  [
    'local_hub_admin',
    'Runs a town hub: communities, members, notices.',
    'local-hub',
    ['community.admin', 'community.update', 'post.moderate'],
  ],
  [
    'local_hub_forum_moderator',
    'Moderates forum content inside a town hub.',
    'local-hub',
    ['forum.moderate', 'post.moderate'],
  ],
  [
    'local_hub_member',
    'Ordinary resident of a town hub.',
    'local-hub',
    ['post.read'],
  ],
  [
    'store_manager',
    'Manages products, orders and appointments.',
    'store',
    ['product.create', 'product.update', 'order.read', 'appointment.update'],
  ],
  [
    'store_customer',
    'Can browse and order from the storefront.',
    'store',
    ['order.read'],
  ],
];

const ROLES = ROLE_ROWS.map(([name, description, scope, perms], index) => ({
  id: `role-${index + 1}`,
  name,
  description,
  appScope: scopeNamed(scope),
  permissions: permissionsNamed(...perms),
  created_at: days(300),
}));

const roleNamed = (name: string) => ROLES.find((r) => r.name === name);

const assignment = (id: string, profileId: string, roleName: string) => {
  const role = roleNamed(roleName);
  return {
    id,
    profileId,
    roleId: role?.id,
    role,
    appScopeId: role?.appScope?.id,
    appScope: role?.appScope,
    created_at: days(60),
  };
};

const ROLES_BY_PROFILE: Record<string, unknown[]> = {
  p2: [
    assignment('ur-1', 'p2', 'local_hub_member'),
    assignment('ur-2', 'p2', 'local_hub_forum_moderator'),
  ],
  p3: [assignment('ur-3', 'p3', 'local_hub_member')],
  p4: [
    assignment('ur-4', 'p4', 'local_hub_member'),
    assignment('ur-5', 'p4', 'local_hub_admin'),
  ],
  p5: [assignment('ur-6', 'p5', 'local_hub_member')],
  p6: [
    assignment('ur-7', 'p6', 'local_hub_member'),
    assignment('ur-8', 'p6', 'store_manager'),
  ],
};

/* ------------------------------ Home ------------------------------ */

const attentionItem = (
  source: string,
  label: string,
  count: number,
  oldest: string,
  link: string,
  townId?: string
) => ({
  source,
  label,
  townId,
  count,
  capped: false,
  oldest,
  link,
  status: 'ok' as const,
});

const T = DEMO_TOWN.id;
export const DEMO_ATTENTION = [
  attentionItem(
    'moderation.social',
    'Social reports',
    3,
    days(2),
    '/dashboard/social-governance'
  ),
  attentionItem(
    'moderation.forum',
    'Forum reports',
    2,
    days(1),
    '/dashboard/forum-governance'
  ),
  attentionItem(
    'directory.address',
    'Directory address review (Maple Hollow)',
    14,
    days(6),
    `/dashboard/towns/${T}/directory-address-review`,
    T
  ),
  attentionItem(
    'directory.duplicates',
    'Directory duplicate review (Maple Hollow)',
    5,
    days(4),
    `/dashboard/towns/${T}/directory-duplicates`,
    T
  ),
  attentionItem(
    'directory.reports',
    'Directory listing reports (Maple Hollow)',
    2,
    days(3),
    `/dashboard/towns/${T}/directory-listing-reports`,
    T
  ),
  attentionItem(
    'commerce.orders',
    'Orders waiting',
    4,
    days(1),
    '/dashboard/store/orders'
  ),
  attentionItem(
    'commerce.appointments',
    'Appointments to approve',
    2,
    hoursAgo(20),
    '/dashboard/store/appointments'
  ),
  attentionItem('leads.new', 'New leads', 6, days(2), '/dashboard/contacts'),
  attentionItem(
    'experience.configs',
    'Draft app configurations',
    2,
    days(7),
    '/dashboard/app-config'
  ),
];

const service = (
  name: string,
  status: 'up' | 'down' | 'degraded',
  latencyMs: number | null,
  detail?: string
) => ({ name, status, latencyMs, checkedAt: hoursAgo(0), detail });

export const DEMO_HEALTH = [
  service('gateway', 'up', 12),
  service('authentication', 'up', 18),
  service('profile', 'up', 22),
  service('permissions', 'up', 15),
  service('social', 'up', 31),
  service('forum', 'up', 27),
  service('store', 'up', 34),
  service('contact', 'up', 29),
  service('app-configurator', 'degraded', 410, 'Responding slowly'),
  service('video-processing', 'down', null, 'No response in 5 s'),
  service('local-hub', 'up', 40),
  service('directory', 'up', 38),
];

/* ------------------------------ Commerce ------------------------------ */

const product = (
  id: string,
  name: string,
  priceCents: number,
  type: string,
  stock: number,
  description: string,
  active = true
) => ({
  id,
  name,
  description,
  priceCents,
  type,
  stock,
  active,
  catalogId: null,
  createdAt: days(100),
  updatedAt: days(10),
});

export const DEMO_PRODUCTS = [
  product(
    'prod-1',
    'Maple Hollow tote bag',
    1800,
    'physical',
    42,
    'Canvas tote printed with the Hollow Ridge skyline.'
  ),
  product(
    'prod-2',
    'Trail map (laminated)',
    900,
    'physical',
    120,
    'Waterproof map of the Hollow Ridge trail network.'
  ),
  product(
    'prod-3',
    'Seed swap membership',
    2500,
    'subscription',
    999,
    'Annual membership with first pick at the spring swap.'
  ),
  product(
    'prod-4',
    'One-hour garden consult',
    6000,
    'service',
    999,
    'Plot planning with a volunteer master gardener.'
  ),
  product(
    'prod-5',
    'Mill workshop day pass',
    1500,
    'service',
    30,
    'Access to the Brook Landing makerspace for a day.'
  ),
  product(
    'prod-6',
    'Winter market stall (retired)',
    4000,
    'service',
    0,
    'Stall booking for the 2025 winter market.',
    false
  ),
];

const orderItem = (
  id: string,
  orderId: string,
  productId: string,
  quantity: number,
  unitPriceCents: number
) => ({ id, orderId, productId, quantity, unitPriceCents });

const order = (
  id: string,
  userId: string,
  status: string,
  ageDays: number,
  items: ReturnType<typeof orderItem>[]
) => ({
  id,
  userId,
  status,
  currency: 'USD',
  totalCents: items.reduce((s, i) => s + i.quantity * i.unitPriceCents, 0),
  items,
  createdAt: days(ageDays),
  updatedAt: days(ageDays),
});

export const DEMO_ORDERS = [
  order('ord-7f3a91c2', 'u-p2', 'pending', 1, [
    orderItem('oi-1', 'ord-7f3a91c2', 'prod-1', 2, 1800),
    orderItem('oi-2', 'ord-7f3a91c2', 'prod-2', 1, 900),
  ]),
  order('ord-5b21e0d4', 'u-p3', 'processing', 2, [
    orderItem('oi-3', 'ord-5b21e0d4', 'prod-3', 1, 2500),
  ]),
  order('ord-c88d1a77', 'u-p4', 'pending', 3, [
    orderItem('oi-4', 'ord-c88d1a77', 'prod-2', 3, 900),
  ]),
  order('ord-19ae4f03', 'u-p6', 'completed', 8, [
    orderItem('oi-5', 'ord-19ae4f03', 'prod-5', 2, 1500),
  ]),
  order('ord-ab34c5e9', 'u-p5', 'completed', 12, [
    orderItem('oi-6', 'ord-ab34c5e9', 'prod-1', 1, 1800),
    orderItem('oi-7', 'ord-ab34c5e9', 'prod-3', 1, 2500),
  ]),
  order('ord-0d6e7b12', 'u-p2', 'cancelled', 15, [
    orderItem('oi-8', 'ord-0d6e7b12', 'prod-4', 1, 6000),
  ]),
  order('ord-e4f90a56', 'u-p3', 'pending', 0, [
    orderItem('oi-9', 'ord-e4f90a56', 'prod-1', 1, 1800),
  ]),
];

const appointment = (
  id: string,
  userId: string,
  title: string,
  status: string,
  startDaysFromNow: number,
  hour: number,
  minutes: number,
  free = false
) => {
  const start = new Date(DEMO_NOW);
  start.setUTCDate(start.getUTCDate() + startDaysFromNow);
  start.setUTCHours(hour, 0, 0, 0);
  const end = new Date(start.getTime() + minutes * 60_000);
  return {
    id,
    userId,
    ownerId: 'u1',
    title,
    description: '',
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    status,
    isFreeConsultation: free,
    hourlyRate: free ? 0 : 60,
    totalCost: free ? 0 : (60 * minutes) / 60,
    createdAt: days(3),
    updatedAt: days(1),
  };
};

export const DEMO_APPOINTMENTS = [
  appointment('apt-1', 'u-p2', 'Garden plot consult', 'pending', 2, 14, 60),
  appointment(
    'apt-2',
    'u-p5',
    'Seed swap intro call',
    'pending',
    3,
    16,
    30,
    true
  ),
  appointment('apt-3', 'u-p3', 'Garden plot consult', 'approved', 1, 13, 60),
  appointment(
    'apt-4',
    'u-p6',
    'Mill workshop tour',
    'completed',
    -5,
    15,
    45,
    true
  ),
  appointment('apt-5', 'u-p4', 'Garden plot consult', 'cancelled', -2, 14, 60),
];

const availability = (
  id: string,
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  serviceType: string
) => ({
  id,
  ownerId: 'u1',
  dayOfWeek,
  startTime,
  endTime,
  hourlyRate: 60,
  isActive: true,
  serviceType,
  createdAt: days(100),
  updatedAt: days(20),
});

export const DEMO_AVAILABILITIES = [
  availability('av-1', 2, '13:00:00', '17:00:00', 'Garden consult'),
  availability('av-2', 4, '13:00:00', '17:00:00', 'Garden consult'),
  availability('av-3', 6, '09:00:00', '12:00:00', 'Workshop tour'),
];

export const DEMO_RESOURCES = [
  {
    id: 'res-1',
    name: 'Mill workshop',
    type: 'room',
    description: 'Main floor workshop with benches and hand tools.',
    location: '14 Mill Street, Brook Landing',
    capacity: 12,
    amenities: ['Workbenches', 'Hand tools', 'Wi-Fi'],
    hourlyRate: 20,
    isActive: true,
    createdAt: days(100),
    updatedAt: days(20),
  },
  {
    id: 'res-2',
    name: 'Seed library cart',
    type: 'equipment',
    description: 'Mobile seed library for markets and school visits.',
    location: 'Maple Hollow Library',
    capacity: 1,
    amenities: [],
    hourlyRate: 0,
    isActive: true,
    createdAt: days(100),
    updatedAt: days(40),
  },
];

export const DEMO_DONATIONS = [
  {
    id: 'don-1',
    userId: 'u-p4',
    amountCents: 5000,
    currency: 'USD',
    message: 'For the trail bridge fund.',
    anonymous: false,
    status: 'completed',
    createdAt: days(4),
  },
  {
    id: 'don-2',
    amountCents: 2000,
    currency: 'USD',
    anonymous: true,
    status: 'completed',
    createdAt: days(9),
  },
];

export const DEMO_SUBSCRIPTIONS = [
  {
    id: 'sub-1',
    userId: 'u-p3',
    productId: 'prod-3',
    status: 'active',
    interval: 'year',
    startDate: days(40),
    nextBillingDate: days(-325),
    createdAt: days(40),
    updatedAt: days(40),
  },
];

const lead = (
  id: string,
  name: string,
  company: string,
  email: string,
  status: string,
  source: string,
  value: number,
  subject: string,
  message: string,
  ageDays: number
) => ({
  id,
  name,
  company,
  email,
  status,
  source,
  value,
  notes: '',
  isAutoDiscovered: false,
  contactSubject: subject,
  contactMessage: message,
  contactSourceLabel: 'Contact form',
  appScope: 'leads-app',
  isFlagged: false,
  createdAt: days(ageDays),
  updatedAt: days(ageDays),
});

export const DEMO_LEADS = [
  lead(
    'lead-1',
    'Rosalind Pike',
    'Pike & Daughters Hardware',
    'rosalind@example.com',
    'new',
    'referral',
    1200,
    'Listing our shop',
    'We would like to be listed in the Maple Hollow business directory.',
    1
  ),
  lead(
    'lead-2',
    'Declan Reyes',
    'Reyes Orchard',
    'declan@example.com',
    'new',
    'local',
    800,
    'Farm stand on the market page',
    'Can we sell cider through the storefront?',
    2
  ),
  lead(
    'lead-3',
    'Wen Zhao',
    'Hollow Ridge Bakery',
    'wen@example.com',
    'contacted',
    'cold',
    2400,
    'Catering for town meeting',
    'Interested in a catering slot at the annual meeting.',
    5
  ),
  lead(
    'lead-4',
    'Imani Brooks',
    'Brooks Physical Therapy',
    'imani@example.com',
    'qualified',
    'referral',
    3600,
    'Appointment booking',
    'We want online booking for our clinic.',
    9
  ),
  lead(
    'lead-5',
    'Felix Marchetti',
    'Marchetti Cycles',
    'felix@example.com',
    'won',
    'local',
    1800,
    'Sponsor the trail map',
    'Happy to sponsor the next print run.',
    20
  ),
];

/* ------------------------------ Moderation ------------------------------ */

const report = (
  id: string,
  reporterId: string,
  contentType: string,
  contentId: string,
  reason: string,
  description: string,
  status: string,
  ageDays: number,
  adminNotes?: string
) => ({
  id,
  reporterId,
  contentType,
  contentId,
  reason,
  description,
  status,
  adminNotes,
  createdAt: days(ageDays),
});

export const DEMO_SOCIAL_REPORTS = [
  report(
    'sr-1',
    'p3',
    'post',
    'post-8841',
    'spam',
    'Repeated link to an out-of-town ticket reseller.',
    'pending',
    2
  ),
  report(
    'sr-2',
    'p6',
    'comment',
    'comment-3302',
    'harassment',
    'Comment targets a volunteer by name.',
    'pending',
    2
  ),
  report(
    'sr-3',
    'p2',
    'post',
    'post-8790',
    'misinformation',
    'Wrong date for the select board meeting.',
    'pending',
    4
  ),
  report(
    'sr-4',
    'p4',
    'post',
    'post-8602',
    'off-topic',
    'Selling a used snowblower in the parents group.',
    'actioned',
    10,
    'Post hidden; author told where to list it.'
  ),
  report(
    'sr-5',
    'p5',
    'comment',
    'comment-3110',
    'spam',
    'Looked like spam but was a genuine seed offer.',
    'dismissed',
    14,
    'Reviewed; no action needed.'
  ),
];

export const DEMO_FORUM_REPORTS = [
  report(
    'fr-1',
    'p2',
    'thread',
    'thread-204',
    'off-topic',
    'Thread about a national election in the trail forum.',
    'pending',
    1
  ),
  report(
    'fr-2',
    'p4',
    'post',
    'post-1190',
    'abuse',
    'Personal attack on a board member.',
    'pending',
    1
  ),
  report(
    'fr-3',
    'p3',
    'post',
    'post-1102',
    'spam',
    'Duplicate promotional post.',
    'actioned',
    8,
    'Hidden and author warned.'
  ),
];

export const DEMO_TOPICS = [
  {
    id: 'topic-1',
    title: 'Town meeting',
    description: 'Warrant articles, budgets and minutes.',
    userId: 'u-p4',
    profileId: 'p4',
    createdAt: days(100),
    updatedAt: days(2),
    visibility: 'public',
    isPinned: true,
    isLocked: false,
  },
  {
    id: 'topic-2',
    title: 'Trails and outdoors',
    description: 'Conditions, work days and gear.',
    userId: 'u-p2',
    profileId: 'p2',
    createdAt: days(95),
    updatedAt: days(1),
    visibility: 'public',
    isPinned: false,
    isLocked: false,
  },
  {
    id: 'topic-3',
    title: 'Moderator room',
    description: 'Private coordination for volunteers.',
    userId: 'u1',
    profileId: 'p1',
    createdAt: days(95),
    updatedAt: days(12),
    visibility: 'private',
    isPinned: false,
    isLocked: true,
  },
];

export const DEMO_THREADS = [
  {
    id: 'thread-201',
    title: 'Budget warrant: road repair',
    description: 'Discussion of article 6.',
    content: 'Does anyone have the engineer report for the Ridge Road work?',
    userId: 'u-p4',
    profileId: 'p4',
    topicId: 'topic-1',
    createdAt: days(6),
    updatedAt: days(1),
    visibility: 'public',
    isPinned: false,
    isLocked: false,
    viewCount: 312,
    moderationStatus: 'visible',
  },
  {
    id: 'thread-204',
    title: 'National election thoughts',
    description: 'Off-topic for the trail forum.',
    content: 'Anyone else following the national races?',
    userId: 'u-p5',
    profileId: 'p5',
    topicId: 'topic-2',
    createdAt: days(2),
    updatedAt: days(1),
    visibility: 'public',
    isPinned: false,
    isLocked: false,
    viewCount: 48,
    moderationStatus: 'visible',
  },
  {
    id: 'thread-190',
    title: 'Ridge trail washout',
    description: 'Report conditions after the storm.',
    content: 'The lower bridge is out; use the east loop.',
    userId: 'u-p2',
    profileId: 'p2',
    topicId: 'topic-2',
    createdAt: days(9),
    updatedAt: days(3),
    visibility: 'public',
    isPinned: true,
    isLocked: false,
    viewCount: 640,
    moderationStatus: 'visible',
  },
];

export const DEMO_POSTS = [
  {
    id: 'post-1190',
    content: 'Reply with a personal remark about a board member.',
    userId: 'u-p5',
    profileId: 'p5',
    threadId: 'thread-201',
    createdAt: days(1),
    updatedAt: days(1),
    isEdited: false,
    moderationStatus: 'visible',
  },
  {
    id: 'post-1102',
    content: 'Promotional copy repeated from an earlier post.',
    userId: 'u-p6',
    profileId: 'p6',
    threadId: 'thread-190',
    createdAt: days(8),
    updatedAt: days(8),
    isEdited: false,
    moderationStatus: 'hidden',
    moderationNotes: 'Duplicate promotion.',
    moderatedBy: 'p1',
    moderatedAt: days(7),
  },
];

/* ------------------------------ Apps & sites ------------------------------ */

const app = (
  appId: string,
  name: string,
  subdomain: string,
  appType: 'client' | 'admin' | 'user',
  visibility: 'public' | 'internal',
  description: string,
  sortOrder: number
) => ({
  appId,
  name,
  domain: 'example.com',
  subdomain,
  uiBaseUrl: `https://${subdomain}.example.com`,
  apiBaseUrl: `https://${subdomain}.example.com/api`,
  appType,
  visibility,
  description,
  features: { auth: true },
  sortOrder,
  updatedAt: days(14),
});

export const DEMO_REGISTRY_APPS = {
  success: true,
  data: {
    version: '3',
    generatedAt: days(1),
    apps: [
      app(
        'towne-square',
        'Towne Square',
        'towne',
        'client',
        'public',
        'The civic hub residents use every day.',
        1
      ),
      app(
        'store-client',
        'Storefront',
        'store',
        'client',
        'public',
        'Products, subscriptions and appointment booking.',
        2
      ),
      app(
        'owner-console',
        'Owner Console',
        'owner',
        'admin',
        'internal',
        'This console.',
        3
      ),
      app(
        'leads-app',
        'Lead Tracker',
        'leads',
        'admin',
        'internal',
        'Track business inquiries.',
        4
      ),
      app(
        'forge-of-will',
        'Forge of Will',
        'forge',
        'user',
        'public',
        'Personal planning workspace.',
        5
      ),
    ],
  },
  release: {
    status: 'published',
    publishedVersion: 3,
    publishedAt: days(1),
    releaseNotes: 'Added the Lead Tracker app.',
    history: [],
  },
  origin: 'database',
};

const link = (
  linkId: string,
  sourceAppId: string,
  targetAppId: string,
  label: string,
  position: 'primary' | 'secondary' | 'footer',
  sortOrder: number
) => ({
  linkId,
  sourceAppId,
  targetAppId,
  type: 'nav',
  label,
  path: '/',
  position,
  sortOrder,
});

export const DEMO_REGISTRY_LINKS = {
  success: true,
  data: [
    link('l1', 'towne-square', 'store-client', 'Shop', 'primary', 1),
    link('l2', 'store-client', 'towne-square', 'Back to town', 'primary', 1),
    link('l3', 'towne-square', 'forge-of-will', 'Planner', 'secondary', 2),
  ],
};

export const DEMO_REGISTRY_DRIFT = {
  success: true,
  data: {
    state: 'in-sync',
    sourceHash: '9c1f2ab7',
    publishedHash: '9c1f2ab7',
    publishedVersion: 3,
    changedApps: [],
    addedInDatabase: [],
    missingFromDatabase: [],
    hasUnpublishedChanges: false,
  },
};

export const DEMO_REGISTRY_AUDIT = {
  success: true,
  data: [
    {
      id: 3,
      occurredAt: days(1),
      action: 'apps.updated',
      event: 'publish',
      summary: 'Published registry version 3',
      actor: 'avery.quinn@example.test',
      reason: 'Added the Lead Tracker app',
      releaseVersion: 3,
      metadata: {},
    },
    {
      id: 2,
      occurredAt: days(14),
      action: 'apps.updated',
      event: 'update',
      summary: 'Edited Storefront description',
      actor: 'avery.quinn@example.test',
      reason: 'Copy fix',
      metadata: {},
    },
  ],
};

const appConfig = (
  id: string,
  name: string,
  description: string,
  domain: string,
  status: 'published' | 'draft' | 'changes-pending',
  version: number | null,
  sections: number,
  routes: number,
  personalityId: string,
  primaryColor: string
) => ({
  id,
  name,
  description,
  domain,
  appScope: 'local-hub',
  landingPage: {
    layout: 'single-column',
    sections: Array.from({ length: sections }, (_, i) => ({
      id: `${id}-s${i}`,
      type: 'hero',
      order: i,
      enabled: true,
      content: {},
    })),
  },
  routes: Array.from({ length: routes }, (_, i) => ({
    path: `/page-${i + 1}`,
    title: `Page ${i + 1}`,
    sections: [],
  })),
  features: {
    social: { enabled: true },
    tasks: { enabled: false },
    blogging: {
      enabled: true,
      allowComments: true,
      moderateComments: true,
    },
    projectPlanning: {
      enabled: false,
      showGantt: false,
      showKanban: false,
      allowRisks: false,
    },
  },
  theme: {
    mode: 'light',
    personalityId,
    primaryColor,
    secondaryColor: '#455a64',
    backgroundColor: '#ffffff',
    textColor: '#1b1b1b',
    fontFamily: 'Inter, sans-serif',
    customCss: '',
  },
  active: status !== 'draft',
  revision: version ?? 1,
  release: {
    status,
    publishedVersion: version,
    previewUrl: `https://${domain}`,
    publishedSnapshot: null,
    history: [],
  },
  createdAt: days(80),
  updatedAt: days(5),
});

export const DEMO_APP_CONFIGS = [
  appConfig(
    'cfg-1',
    'Maple Hollow Town Site',
    'Public landing site for the Maple Hollow hub.',
    'maplehollow.example.com',
    'published',
    4,
    5,
    6,
    'foundation',
    '#2e7d32'
  ),
  appConfig(
    'cfg-2',
    'Brook Landing Makers',
    'Workshop schedule and member sign-up.',
    'makers.example.com',
    'changes-pending',
    2,
    4,
    3,
    'foundation',
    '#6a1b9a'
  ),
  appConfig(
    'cfg-3',
    'Seed Swap Landing',
    'Spring seed swap announcement page.',
    'seedswap.example.com',
    'draft',
    null,
    3,
    1,
    'foundation',
    '#ef6c00'
  ),
];

/* ------------------------------ System ------------------------------ */

export const DEMO_STATUS = {
  deploymentName: 'towne-square-prod',
  namespace: 'production',
  provider: 'compose',
  defaultTag: '2026.11.2',
  serviceCount: 24,
  appCount: 9,
  publicHosts: ['towne.example.com', 'store.example.com', 'owner.example.com'],
  oauthEnabled: true,
  oauthProviders: 2,
};

export const DEMO_ROLLOUT_PREVIEW = {
  deploymentName: 'towne-square-prod',
  currentTag: '2026.11.2',
  targetTag: '2026.11.3',
  strategy: 'rolling',
  batchSize: 4,
  services: ['gateway', 'social', 'forum', 'store', 'directory', 'local-hub'],
  waves: [
    ['gateway', 'social', 'forum', 'store'],
    ['directory', 'local-hub'],
  ],
};

export const DEMO_ROLLOUT_HISTORY = [
  {
    deploymentName: 'towne-square-prod',
    targetTag: '2026.11.2',
    status: 'succeeded',
    startedAt: days(9),
    completedAt: days(9, 16),
    services: ['gateway', 'social', 'forum', 'store'],
  },
  {
    deploymentName: 'towne-square-prod',
    targetTag: '2026.11.1',
    status: 'succeeded',
    startedAt: days(21),
    completedAt: days(21, 16),
    services: ['gateway', 'social'],
  },
];

export const DEMO_ROLLOUT_LATEST = {
  deploymentName: 'towne-square-prod',
  targetTag: '2026.11.2',
  rollbackTag: '2026.11.1',
  status: 'succeeded',
  batchSize: 4,
  services: ['gateway', 'social', 'forum', 'store'],
  waves: [['gateway', 'social', 'forum', 'store']],
  startedAt: days(9),
  completedAt: days(9, 16),
};

export const DEMO_DEPLOYMENT_HEALTH = {
  configStatus: 'current',
  infrastructure: 'compose-up',
  databaseReadiness: 'all-slots-ready',
  secretsHealth: 'all-keys-present',
  lastDeployed: {
    timestamp: days(9),
    tag: '2026.11.2',
    result: 'succeeded',
  },
};

const image = (serviceId: string, currentTag: string, latestTag: string) => ({
  serviceId,
  currentTag,
  latestTag,
  updateAvailable: currentTag !== latestTag,
  registry: 'registry.example.com',
  image: `towne/${serviceId}`,
  pattern: '^\\d{4}\\.\\d{2}\\.\\d+$',
});

export const DEMO_IMAGES = [
  image('gateway', '2026.11.2', '2026.11.3'),
  image('social', '2026.11.2', '2026.11.3'),
  image('forum', '2026.11.2', '2026.11.2'),
  image('store', '2026.11.2', '2026.11.2'),
  image('directory', '2026.11.1', '2026.11.3'),
];

const workspace = (
  slug: string,
  displayName: string,
  kind: 'business-site' | 'community',
  status: 'draft' | 'active'
) => ({
  workspaceId: `00000000-0000-4000-8000-${slug.length
    .toString()
    .padStart(12, '0')}`,
  kind,
  slug,
  displayName,
  appScope: kind,
  status,
  membershipRole: 'owner',
  membershipStatus: 'active',
});

export const DEMO_WORKSPACES = [
  workspace('hearth-bakery', 'Hearth Bakery', 'business-site', 'active'),
  workspace(
    'main-street-books',
    'Main Street Books',
    'business-site',
    'active'
  ),
  workspace('porch-light-cafe', 'Porch Light Cafe', 'business-site', 'draft'),
  workspace('maple-neighbors', 'Maple Street Neighbors', 'community', 'active'),
];

const oauthProvider = (
  name: string,
  status: 'configured' | 'pending' | 'error'
) => ({
  name,
  enabled: status !== 'error',
  status,
  clientIdPresent: status !== 'error',
  clientSecretPresent: status === 'configured',
  redirectUri: `https://owner.example.com/api/oauth/${name}/callback`,
  authorizationEndpoint: `https://auth.${name}.example.com/authorize`,
  tokenEndpoint: `https://auth.${name}.example.com/token`,
  userInfoEndpoint: `https://auth.${name}.example.com/userinfo`,
  scopes: ['openid', 'email', 'profile'],
  validationErrors:
    status === 'pending' ? ['Client secret is not set for this provider.'] : [],
  lastTested: status === 'configured' ? days(2) : null,
});

export const DEMO_OAUTH_PROVIDERS = {
  providers: [
    oauthProvider('google', 'configured'),
    oauthProvider('github', 'pending'),
  ],
};

export const DEMO_OAUTH_INSPECT = {
  enabled: true,
  bridgeApp: 'owner-console',
  providers: [
    {
      name: 'google',
      enabled: true,
      clientIdKey: 'GOOGLE_CLIENT_ID',
      clientIdPresent: true,
      clientSecretKey: 'GOOGLE_CLIENT_SECRET',
      clientSecretPresent: true,
      clientSecretPreview: 'sk-****a41f',
      redirectUri: 'https://owner.example.com/api/oauth/google/callback',
    },
  ],
};

export const DEMO_OAUTH_APPS = {
  apps: [
    {
      appId: 'towne-square',
      domain: 'towne.example.com',
      oauthEligible: true,
      allowedProviders: ['google', 'github'],
      returnToOrigin: 'https://towne.example.com',
    },
    {
      appId: 'store-client',
      domain: 'store.example.com',
      oauthEligible: true,
      allowedProviders: ['google'],
      returnToOrigin: 'https://store.example.com',
    },
  ],
};

const bucket = (
  minutesAgo: number,
  requests: number,
  denied: number,
  rateLimited: number,
  blocked: number,
  errors: number,
  serverErrors: number
) => ({
  start: new Date(Date.parse(DEMO_NOW) - minutesAgo * 60_000).toISOString(),
  requests,
  denied,
  rateLimited,
  blocked,
  errors,
  serverErrors,
});

export const DEMO_SECURITY_METRICS = {
  totals: {
    requests: 18420,
    denied: 212,
    rateLimited: 64,
    blocked: 31,
    errors: 118,
    serverErrors: 9,
  },
  series: [
    bucket(60, 2100, 22, 5, 3, 12, 1),
    bucket(45, 2600, 31, 9, 4, 14, 1),
    bucket(30, 3400, 40, 14, 8, 22, 2),
    bucket(15, 5200, 78, 30, 12, 40, 4),
    bucket(0, 5120, 41, 6, 4, 30, 1),
  ],
  topPaths: [
    { path: '/api/social/post', count: 4120, serverErrors: 2 },
    { path: '/api/authentication/login', count: 2310, serverErrors: 0 },
    { path: '/api/store/products', count: 1980, serverErrors: 1 },
    { path: '/wp-login.php', count: 840, serverErrors: 0 },
  ],
  topHosts: [
    { host: 'towne.example.com', count: 11200 },
    { host: 'store.example.com', count: 5100 },
    { host: 'owner.example.com', count: 2120 },
  ],
};

const secEvent = (
  minutesAgo: number,
  host: string,
  path: string,
  method: string,
  status: number,
  classification: string,
  clientAddress: string
) => ({
  timestamp: new Date(Date.parse(DEMO_NOW) - minutesAgo * 60_000).toISOString(),
  host,
  path,
  method,
  status,
  classification,
  clientAddress,
});

export const DEMO_SECURITY_EVENTS = {
  events: [
    secEvent(
      2,
      'towne.example.com',
      '/wp-login.php',
      'POST',
      403,
      'blocked',
      '203.0.113.7'
    ),
    secEvent(
      5,
      'owner.example.com',
      '/api/owner/attention',
      'GET',
      401,
      'denied',
      '203.0.113.45'
    ),
    secEvent(
      9,
      'towne.example.com',
      '/api/authentication/login',
      'POST',
      429,
      'rate_limited',
      '198.51.100.23'
    ),
    secEvent(
      14,
      'store.example.com',
      '/api/store/orders',
      'GET',
      502,
      'edge_error',
      '198.51.100.88'
    ),
    secEvent(
      21,
      'towne.example.com',
      '/.env',
      'GET',
      404,
      'unsupported_url',
      '203.0.113.99'
    ),
  ],
};

/* ------------------------------ Directory ------------------------------ */

const run = (
  id: string,
  provider: string,
  release: string | null,
  kind: string,
  status: string,
  observed: number,
  accepted: number,
  rejected: number,
  ageDays: number,
  extra: Record<string, unknown> = {}
) => ({
  id,
  provider,
  release,
  kind,
  townIds: [T],
  status,
  blockedReason: null,
  startedBy: 'operator',
  startedById: 'p1',
  reason: 'Quarterly refresh for Maple Hollow',
  createdAt: days(ageDays),
  startedAt: days(ageDays),
  heartbeatAt: days(ageDays),
  finishedAt: status === 'running' ? null : days(ageDays, 17),
  stale: false,
  observed,
  accepted,
  rejected,
  budgetReservedCents: 400,
  budgetUsedCents: 260,
  lastError: null,
  failureReason: null,
  quality: null,
  ...extra,
});

export const DEMO_DIRECTORY_RUNS = {
  runs: [
    run(
      'run-2026-1121-a',
      'overture',
      '2026-10-22.0',
      'overture-stage',
      'succeeded',
      1840,
      1702,
      138,
      2
    ),
    run(
      'run-2026-1115-b',
      'census',
      null,
      'census-stage',
      'succeeded_empty',
      0,
      0,
      0,
      8
    ),
    run(
      'run-2026-1108-c',
      'overture',
      '2026-10-22.0',
      'overture-stage',
      'partial',
      960,
      880,
      80,
      15,
      {
        lastError: 'Provider timed out on 2 units.',
      }
    ),
    run(
      'run-2026-1030-d',
      'geoapify',
      null,
      'historical',
      'blocked',
      0,
      0,
      0,
      24,
      {
        blockedReason: 'budget_exhausted',
      }
    ),
  ],
  total: 4,
};

export const DEMO_DIRECTORY_BUDGET = {
  period: '2026-11',
  ceilingCents: 5000,
  reservedCents: 1200,
  usedCents: 2340,
  remainingCents: 1460,
  anonymousAttempts: 3,
  hardStop: false,
  acquisitionAuthorized: true,
  geoapifyCreditsToday: 120,
  geoapifyDailyCreditLimit: 3000,
};

export const DEMO_DIRECTORY_RELEASES = {
  active: { release: '2026-10-22.0', source: 'pinned' },
  candidates: [],
};

/* ------------------------------ Assembly ------------------------------ */

const json = <T>(value: T): T => value;

/**
 * Everything the manual's screenshots need, in the shape `installApiMocks`
 * takes. `roles` is left to the fixture default (the owner).
 */
export function demoMockOptions(): ApiMockOptions {
  const memberPaths: Array<[RegExp, unknown]> = Object.entries(
    MEMBERS_BY_COMMUNITY
  ).map(([id, list]) => [
    new RegExp(`^/api/social/community/${id}/members$`),
    list,
  ]);
  // Each community answers its own detail GET with its real owner, ahead of
  // the directory's catch-all, so the members page and editor see who owns it.
  const communityPaths: Array<[RegExp, unknown]> = DEMO_COMMUNITIES.map(
    (community) => [
      new RegExp(`^/api/social/community/${community.id}$`),
      community,
    ]
  );
  const managerPaths: Array<[RegExp, unknown]> = Object.entries(
    MANAGERS_BY_COMMUNITY
  ).map(([id, manager]) => [
    new RegExp(`^/api/communities/${id}/manager$`),
    manager,
  ]);
  const userRolePaths: Array<[RegExp, unknown]> = Object.entries(
    ROLES_BY_PROFILE
  ).map(([profileId, list]) => [
    new RegExp(`^/api/permissions/user-roles/${profileId}$`),
    list,
  ]);

  const directory = demoDirectoryOptions();
  return {
    operations: directory.operations,
    communities: DEMO_COMMUNITIES,
    attention: DEMO_ATTENTION,
    overrides: {
      '/api/owner/health': DEMO_HEALTH,
      '/api/profile': DEMO_PROFILES,
      '/api/permissions/role': ROLES,
      '/api/permissions/app-scope': SCOPES,
      '/api/permissions/permission': PERMISSIONS,
      '/api/store/products': DEMO_PRODUCTS,
      '/api/store/products/owner/me': DEMO_PRODUCTS,
      '/api/store/catalogs/mine': [],
      '/api/store/orders': DEMO_ORDERS,
      '/api/store/subscriptions': DEMO_SUBSCRIPTIONS,
      '/api/donations': DEMO_DONATIONS,
      '/api/store/appointments': DEMO_APPOINTMENTS,
      '/api/store/availabilities': DEMO_AVAILABILITIES,
      '/api/store/resources': DEMO_RESOURCES,
      '/api/contact/leads': DEMO_LEADS,
      '/api/privacy/admin/reports': DEMO_SOCIAL_REPORTS,
      '/api/forum/admin/reports': DEMO_FORUM_REPORTS,
      '/api/forum/topics': DEMO_TOPICS,
      '/api/forum/threads': DEMO_THREADS,
      '/api/forum/posts': DEMO_POSTS,
      '/api/registry/working': {
        success: true,
        data: {
          registry: DEMO_REGISTRY_APPS.data,
          links: DEMO_REGISTRY_LINKS.data,
          release: DEMO_REGISTRY_APPS.release,
        },
      },
      '/api/registry/apps': DEMO_REGISTRY_APPS,
      '/api/registry/links': DEMO_REGISTRY_LINKS,
      '/api/registry/drift': DEMO_REGISTRY_DRIFT,
      '/api/registry/audit-log': DEMO_REGISTRY_AUDIT,
      '/api/app-config': DEMO_APP_CONFIGS,
      '/admin-api/api/status/public': DEMO_STATUS,
      '/admin-api/api/rollouts/preview': DEMO_ROLLOUT_PREVIEW,
      '/admin-api/api/rollouts/history': DEMO_ROLLOUT_HISTORY,
      '/admin-api/api/rollouts/latest': DEMO_ROLLOUT_LATEST,
      '/admin-api/api/oauth/providers': DEMO_OAUTH_PROVIDERS,
      '/admin-api/api/oauth/inspect': DEMO_OAUTH_INSPECT,
      '/admin-api/api/oauth/apps': DEMO_OAUTH_APPS,
      '/admin-api/api/deployment/health': DEMO_DEPLOYMENT_HEALTH,
      '/admin-api/api/deployment/images': DEMO_IMAGES,
      '/admin-api/api/deployment/images/refresh': DEMO_IMAGES,
      '/api/workspaces': DEMO_WORKSPACES,
      '/api/security/metrics': DEMO_SECURITY_METRICS,
      '/api/security/events': DEMO_SECURITY_EVENTS,
      '/api/directory/runs': DEMO_DIRECTORY_RUNS,
      '/api/directory/runs/budget': DEMO_DIRECTORY_BUDGET,
      '/api/directory/runs/releases': DEMO_DIRECTORY_RELEASES,
      ...directory.overrides,
    },
    patternOverrides: json([
      ...communityPaths,
      ...memberPaths,
      ...managerPaths,
      ...userRolePaths,
      ...(directory.patternOverrides ?? []),
    ]),
  };
}
