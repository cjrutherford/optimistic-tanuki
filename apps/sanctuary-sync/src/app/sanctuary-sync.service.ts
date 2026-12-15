import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type {
  SanctuarySnapshot,
  SanctuarySyncActor,
  SanctuarySyncResult,
  SanctuarySyncWrite,
} from '@optimistic-tanuki/constants';
import { Repository } from 'typeorm';
import { SanctuarySyncAccount } from '../entities';

const MAX_SNAPSHOT_BYTES = 256 * 1024;
type StoredRow = {
  accountId: string;
  revision: number;
  snapshot: SanctuarySnapshot | string | null;
  recovery: SanctuarySnapshot | string | null;
  updatedAt: Date | string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function validateSanctuarySnapshot(value: unknown): SanctuarySnapshot {
  const fail = (): never => {
    throw new BadRequestException('Invalid sanctuary snapshot');
  };
  if (
    !isRecord(value) ||
    value.schema !== 1 ||
    !Number.isSafeInteger(value.savedAt) ||
    (value.savedAt as number) <= 0 ||
    !Number.isInteger(value.activeSlot) ||
    !Array.isArray(value.sanctuary) ||
    value.sanctuary.length < 1 ||
    value.sanctuary.length > 4 ||
    (value.activeSlot as number) < 0 ||
    (value.activeSlot as number) >= value.sanctuary.length ||
    !isRecord(value.codex) ||
    !isRecord(value.settings) ||
    !isRecord(value.driftfall) ||
    !Array.isArray(value.sitterVisits) ||
    !(value.boutique === null || isRecord(value.boutique))
  )
    fail();
  const snapshot = value as Record<string, unknown>;
  const allowedSnapshotKeys = [
    'schema',
    'savedAt',
    'activeSlot',
    'sanctuary',
    'codex',
    'settings',
    'driftfall',
    'sitterVisits',
    'boutique',
  ];
  if (Object.keys(snapshot).some((key) => !allowedSnapshotKeys.includes(key)))
    fail();
  for (const pet of snapshot['sanctuary'] as unknown[]) {
    if (
      !isRecord(pet) ||
      typeof pet.speciesId !== 'string' ||
      !pet.speciesId.trim() ||
      !Number.isSafeInteger(pet.birthTimestamp) ||
      !isRecord(pet.inventory) ||
      typeof pet.name !== 'string' ||
      !pet.name.trim() ||
      pet.name.length > 80
    )
      fail();
  }
  let encoded: string;
  try {
    encoded = JSON.stringify(snapshot);
  } catch {
    return fail();
  }
  if (Buffer.byteLength(encoded, 'utf8') > MAX_SNAPSHOT_BYTES) fail();
  return snapshot as unknown as SanctuarySnapshot;
}

function decodeSnapshot(
  value: StoredRow['snapshot']
): SanctuarySnapshot | null {
  return typeof value === 'string'
    ? (JSON.parse(value) as SanctuarySnapshot)
    : value;
}

@Injectable()
export class SanctuarySyncService {
  constructor(
    @InjectRepository(SanctuarySyncAccount)
    private readonly accounts: Repository<SanctuarySyncAccount>
  ) {}

  async snapshot(
    actor: SanctuarySyncActor,
    write?: SanctuarySyncWrite
  ): Promise<SanctuarySyncResult | { conflict: true }> {
    if (!actor?.userId)
      throw new BadRequestException('Sanctuary actor is required');
    if (write === undefined) return this.read(actor.userId);
    if (
      !isRecord(write) ||
      Object.keys(write).some(
        (k) =>
          !['baseRevision', 'snapshot', 'preserveCurrent', 'recovery'].includes(
            k
          )
      )
    ) {
      throw new BadRequestException('Invalid sanctuary write');
    }
    if (!Number.isSafeInteger(write.baseRevision) || write.baseRevision < 0) {
      throw new BadRequestException('Invalid base revision');
    }
    const hasRecovery = Object.prototype.hasOwnProperty.call(write, 'recovery');
    if (write.preserveCurrent !== undefined && write.preserveCurrent !== true) {
      throw new BadRequestException(
        'preserveCurrent must be true when provided'
      );
    }
    if (write.preserveCurrent && hasRecovery) {
      throw new BadRequestException(
        'preserveCurrent and recovery are mutually exclusive'
      );
    }
    const snapshot = validateSanctuarySnapshot(write.snapshot);
    const recovery = hasRecovery
      ? validateSanctuarySnapshot(write.recovery)
      : null;
    const rows = await this.accounts.query<StoredRow[]>(
      `INSERT INTO "sanctuary_sync_account" ("accountId", "revision", "snapshot", "recovery", "updatedAt")
       SELECT $1::uuid, 1, $3::jsonb, $6::jsonb, CURRENT_TIMESTAMP
       WHERE $2 = 0 OR EXISTS (SELECT 1 FROM "sanctuary_sync_account" WHERE "accountId" = $1::uuid)
       ON CONFLICT ("accountId") DO UPDATE SET
         "revision" = sanctuary_sync_account."revision" + 1,
         "snapshot" = EXCLUDED."snapshot",
         "recovery" = CASE WHEN $4::boolean THEN sanctuary_sync_account."snapshot"
                           WHEN $5::boolean THEN $6::jsonb
                           ELSE sanctuary_sync_account."recovery" END,
         "updatedAt" = CURRENT_TIMESTAMP
       WHERE sanctuary_sync_account."revision" = $2
       RETURNING "accountId", "revision", "snapshot", "recovery", "updatedAt"`,
      [
        actor.userId,
        write.baseRevision,
        JSON.stringify(snapshot),
        !!write.preserveCurrent,
        hasRecovery,
        recovery ? JSON.stringify(recovery) : null,
      ]
    );
    if (!rows.length) return { conflict: true };
    return this.toResult(rows[0]);
  }

  private async read(accountId: string): Promise<SanctuarySyncResult> {
    const rows = await this.accounts.query<StoredRow[]>(
      `SELECT "accountId", "revision", "snapshot", "recovery", "updatedAt"
       FROM "sanctuary_sync_account" WHERE "accountId" = $1::uuid`,
      [accountId]
    );
    if (!rows.length)
      return {
        accountId,
        revision: 0,
        updatedAt: null,
        snapshot: null,
        recovery: null,
      };
    return this.toResult(rows[0]);
  }

  private toResult(row: StoredRow): SanctuarySyncResult {
    const updatedAt = row.updatedAt
      ? new Date(row.updatedAt).toISOString()
      : null;
    return {
      accountId: row.accountId,
      revision: Number(row.revision),
      updatedAt,
      snapshot: decodeSnapshot(row.snapshot),
      recovery: decodeSnapshot(row.recovery),
    };
  }
}
