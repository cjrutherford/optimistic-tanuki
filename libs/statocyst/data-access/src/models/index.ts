/**
 * Wire shapes of the /api/statocyst responses. The generated client types
 * request bodies only (the gateway documents no response schemas), so the
 * response models are declared here. Dates are ISO-8601 strings.
 */
export type StatocystPlatform = 'android' | 'ios' | 'desktop' | 'web';
export type StatocystUrlType = 'lan' | 'public' | 'relay';

export interface StatocystAccount {
  id: string;
  userId: string;
  profileId: string | null;
  email: string;
  displayName: string | null;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface StatocystDevice {
  id: string;
  accountId: string;
  deviceKey: string;
  name: string;
  platform: StatocystPlatform;
  appVersion: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface StatocystLibraryUrl {
  url: string;
  type: StatocystUrlType;
}

export interface StatocystLibrary {
  id: string;
  accountId: string;
  kind: 'jellyfin';
  serverId: string;
  name: string;
  urls: StatocystLibraryUrl[];
  relayHost: string | null;
  userName: string | null;
  settings: Record<string, unknown>;
  version: number;
  updatedByDeviceId: string | null;
  createdAt: string;
  updatedAt: string;
  /** Set on tombstones; the row stays so other devices learn of the delete. */
  deletedAt: string | null;
}

export interface StatocystSession {
  account: StatocystAccount;
  device: StatocystDevice | null;
}

export interface StatocystLibraryList {
  items: StatocystLibrary[];
  /** Pass back as `since` for the next delta. */
  cursor: string | null;
}

export interface RegisterStatocystDevice {
  deviceKey: string;
  name: string;
  platform: StatocystPlatform;
  appVersion: string;
}

export interface UpsertStatocystLibrary {
  kind: 'jellyfin';
  name: string;
  urls: StatocystLibraryUrl[];
  relayHost?: string;
  userName?: string;
  settings?: Record<string, unknown>;
  /** 0 (or omitted) to create; otherwise the version last seen. */
  baseVersion?: number;
}

/** Body of a 409: the server's current copy so the client can merge. */
export interface StatocystConflict {
  statusCode: 409;
  message: string;
  current: StatocystLibrary | null;
}

export interface StatocystAdminAccountList {
  items: StatocystAccount[];
  page: number;
  pageSize: number;
  total: number;
}

export interface StatocystAdminLibrarySummary {
  serverId: string;
  name: string;
  urls: StatocystLibraryUrl[];
  version: number;
  deletedAt: string | null;
}

export interface StatocystAdminAccountDetail {
  account: StatocystAccount;
  devices: StatocystDevice[];
  libraries: StatocystAdminLibrarySummary[];
}
