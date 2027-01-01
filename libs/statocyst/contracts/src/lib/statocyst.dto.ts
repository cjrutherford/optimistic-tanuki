import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  IsLibraryUrl,
  MaxJsonBytes,
  NoSecretKeys,
} from './statocyst-validators';

export const STATOCYST_PLATFORMS = [
  'android',
  'ios',
  'desktop',
  'web',
] as const;
export type StatocystPlatform = (typeof STATOCYST_PLATFORMS)[number];

export const STATOCYST_URL_TYPES = ['lan', 'public', 'relay'] as const;
export type StatocystUrlType = (typeof STATOCYST_URL_TYPES)[number];

/** The authenticated Open Tanuki user a command acts for. Set by the gateway. */
export interface StatocystActor {
  userId: string;
  email: string;
  name?: string | null;
  profileId?: string | null;
}

export class RegisterDeviceDto {
  @ApiProperty({ description: 'Stable client-generated device id' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  deviceKey: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: STATOCYST_PLATFORMS })
  @IsIn(STATOCYST_PLATFORMS)
  platform: StatocystPlatform;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  appVersion: string;
}

export class LibraryUrlDto {
  @ApiProperty()
  @IsLibraryUrl()
  url: string;

  @ApiProperty({ enum: STATOCYST_URL_TYPES })
  @IsIn(STATOCYST_URL_TYPES)
  type: StatocystUrlType;
}

export class UpsertLibraryDto {
  @ApiPropertyOptional({
    description:
      'Version the client last saw. Omit or 0 to create; otherwise it must equal the stored version.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  baseVersion?: number;

  @ApiProperty({ enum: ['jellyfin'] })
  @IsIn(['jellyfin'])
  kind: 'jellyfin';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiProperty({ type: [LibraryUrlDto], description: 'Ordered by preference' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(16)
  @ValidateNested({ each: true })
  @Type(() => LibraryUrlDto)
  urls: LibraryUrlDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(253)
  @Matches(/^[A-Za-z0-9.\-:[\]]+$/, {
    message: 'relayHost must be a bare host name, optionally with a port',
  })
  relayHost?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  userName?: string | null;

  @ApiPropertyOptional({
    description: 'Free-form client settings, at most 16 KB',
  })
  @IsOptional()
  @IsObject()
  @MaxJsonBytes()
  @NoSecretKeys()
  settings?: Record<string, unknown>;
}

export interface StatocystAccountDto {
  id: string;
  userId: string;
  profileId: string | null;
  email: string;
  displayName: string | null;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface StatocystDeviceDto {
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

export interface StatocystLibraryDto {
  id: string;
  accountId: string;
  kind: 'jellyfin';
  serverId: string;
  name: string;
  urls: LibraryUrlDto[];
  relayHost: string | null;
  userName: string | null;
  settings: Record<string, unknown>;
  version: number;
  updatedByDeviceId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StatocystSessionDto {
  account: StatocystAccountDto;
  device: StatocystDeviceDto | null;
}

export interface StatocystLibraryListDto {
  items: StatocystLibraryDto[];
  cursor: string | null;
}

export interface StatocystConflictBody {
  statusCode: 409;
  message: string;
  current: StatocystLibraryDto | null;
}

export interface StatocystSessionPayload {
  actor: StatocystActor;
  deviceKey?: string;
}
export interface StatocystRegisterDevicePayload {
  actor: StatocystActor;
  device: RegisterDeviceDto;
}
export interface StatocystListDevicesPayload {
  actor: StatocystActor;
}
export interface StatocystRevokeDevicePayload {
  actor: StatocystActor;
  deviceId: string;
}
export interface StatocystListLibrariesPayload {
  deviceKey?: string;
  actor: StatocystActor;
  since?: string;
}
export interface StatocystUpsertLibraryPayload {
  actor: StatocystActor;
  serverId: string;
  library: UpsertLibraryDto;
  deviceKey?: string;
}
export interface StatocystDeleteLibraryPayload {
  actor: StatocystActor;
  serverId: string;
  baseVersion: number;
  deviceKey?: string;
}

/** Owner-console views. Library summaries never carry the settings blob. */
export interface StatocystAdminAccountListDto {
  items: StatocystAccountDto[];
  page: number;
  pageSize: number;
  total: number;
}

export interface StatocystAdminLibrarySummaryDto {
  serverId: string;
  name: string;
  urls: LibraryUrlDto[];
  version: number;
  deletedAt: string | null;
}

export interface StatocystAdminAccountDetailDto {
  account: StatocystAccountDto;
  devices: StatocystDeviceDto[];
  libraries: StatocystAdminLibrarySummaryDto[];
}

export interface StatocystAdminListAccountsPayload {
  search?: string;
  page?: number;
}
export interface StatocystAdminAccountPayload {
  accountId: string;
}
export interface StatocystAdminRevokeDevicePayload {
  deviceId: string;
}

export interface StatocystPlaylist {
  id: string;
  name: string;
  createdAt: number;
  trackIds: string[];
}

export interface PlaylistSnapshot {
  revision: number;
  playlists: StatocystPlaylist[];
}

export type MusicChannel =
  | 'favorites'
  | 'stations'
  | 'history'
  | 'resume'
  | 'recommendations'
  | 'radio';
export interface MusicChange {
  ref: string;
  at: number;
  value: number;
}
export type MusicState = Partial<Record<MusicChannel, MusicChange[]>>;
