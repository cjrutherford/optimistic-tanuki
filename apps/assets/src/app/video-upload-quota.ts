import { RpcException } from '@nestjs/microservices';
import type { EntityManager } from 'typeorm';

// Decimal GB, measured before encryption. Worker-generated media is not an upload.
export const VIDEO_UPLOAD_LIMIT = 2_000_000_000;
const LEGACY_UPLOAD_BYTES = 25 * 1024 * 1024;

// Call inside the same READ COMMITTED transaction that inserts the reservation.
// Take the lock in a separate statement so the sum sees the previous commit.
export async function checkVideoUploadQuota(
  manager: EntityManager,
  profileId: string,
  bytes: number
) {
  await manager.query(
    "SELECT pg_advisory_xact_lock(hashtextextended('signal-house-upload:' || $1, 0))",
    [profileId]
  );
  // Count pending uploads and deletions until the cleanup worker removes the row.
  const [row] = await manager.query(
    `SELECT COALESCE(sum(usage.bytes),0) AS used
       FROM asset_entity a
       CROSS JOIN LATERAL (
         SELECT max(COALESCE((binding->>'uploadBytes')::bigint, $2::bigint)) AS bytes
           FROM jsonb_array_elements(a."audienceRestrictions") binding
          WHERE binding->>'type'='video' AND binding->>'videoId' IS NULL
       ) usage
      WHERE a."profileId"=$1`,
    [profileId, LEGACY_UPLOAD_BYTES]
  );
  if (BigInt(row.used) + BigInt(bytes) > BigInt(VIDEO_UPLOAD_LIMIT)) {
    throw new RpcException({
      statusCode: 413,
      message: 'Signal House upload storage limit reached',
    });
  }
}
