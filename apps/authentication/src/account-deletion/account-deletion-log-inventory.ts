import { createHash } from 'node:crypto';
import type { DeletionNonOrmSubject } from './account-deletion-non-orm.service';

const sources = ['containers', 'loki', 'proxy', 'legacy'] as const;
const maxAge = 30 * 60 * 1000;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** The deployment operator supplies the protected inventory. Central receipts
 * are scoped to one frozen identity set and require a separate second scan. */
export function verifiedLogInventory(
  facts: unknown,
  subject: DeletionNonOrmSubject,
  now = Date.now()
): boolean {
  if (!record(facts)) return false;
  if (facts.scope === 'local-ot-ts')
    return (
      facts.noForwardedCollectors === true &&
      facts.noRetainedLegacyLogs === true &&
      typeof facts.confirmedAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(facts.confirmedAt)
    );
  if (
    facts.scope !== 'central-v1' ||
    !record(facts.sources) ||
    Object.keys(facts.sources).length !== sources.length ||
    facts.inventoryComplete !== true
  )
    return false;
  const binding = createHash('sha256')
    .update(
      JSON.stringify([
        subject.operationId,
        subject.accountId,
        [...subject.profileIds].sort(),
      ])
    )
    .digest('hex');
  if (facts.binding !== binding) return false;
  for (const source of sources) {
    const proof = facts.sources[source];
    if (
      !record(proof) ||
      proof.complete !== true ||
      proof.remaining !== 0 ||
      proof.readbackRemaining !== 0 ||
      typeof proof.checkedAt !== 'number' ||
      !Number.isSafeInteger(proof.checkedAt) ||
      typeof proof.readBackAt !== 'number' ||
      !Number.isSafeInteger(proof.readBackAt) ||
      proof.checkedAt < now - maxAge ||
      proof.readBackAt <= proof.checkedAt ||
      proof.readBackAt > now
    )
      return false;
  }
  return true;
}
