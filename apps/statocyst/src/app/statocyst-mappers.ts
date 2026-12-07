import {
  StatocystAccountDto,
  StatocystDeviceDto,
  StatocystLibraryDto,
} from '@optimistic-tanuki/statocyst-contracts';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';

const iso = (value: Date): string => value.toISOString();
const isoOrNull = (value: Date | null): string | null =>
  value ? value.toISOString() : null;

export const toAccountDto = (a: StatocystAccount): StatocystAccountDto => ({
  id: a.id,
  userId: a.userId,
  profileId: a.profileId ?? null,
  email: a.email,
  displayName: a.displayName ?? null,
  createdAt: iso(a.createdAt),
  updatedAt: iso(a.updatedAt),
  lastSeenAt: iso(a.lastSeenAt),
});

export const toDeviceDto = (d: StatocystDevice): StatocystDeviceDto => ({
  id: d.id,
  accountId: d.accountId,
  deviceKey: d.deviceKey,
  name: d.name,
  platform: d.platform,
  appVersion: d.appVersion,
  createdAt: iso(d.createdAt),
  lastSeenAt: iso(d.lastSeenAt),
  revokedAt: isoOrNull(d.revokedAt),
});

export const toLibraryDto = (l: StatocystLibrary): StatocystLibraryDto => ({
  id: l.id,
  accountId: l.accountId,
  kind: l.kind,
  serverId: l.serverId,
  name: l.name,
  urls: l.urls,
  relayHost: l.relayHost ?? null,
  userName: l.userName ?? null,
  settings: l.settings,
  version: l.version,
  updatedByDeviceId: l.updatedByDeviceId ?? null,
  createdAt: iso(l.createdAt),
  updatedAt: iso(l.updatedAt),
  deletedAt: isoOrNull(l.deletedAt),
});
