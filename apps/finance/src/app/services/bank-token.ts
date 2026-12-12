import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import type { FinanceScope } from './finance-scope';

type Owner = FinanceScope & { itemId: string };
function key(id: string) {
  if (!/^[A-Z0-9_]{1,32}$/.test(id)) return null;
  const value = process.env['FINANCE_BANK_KEY_' + id] ?? '';
  return /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null;
}
export function bankEnabled() {
  return (
    process.env.FINANCE_BANKING_MODE === 'sandbox' &&
    (process.env.PLAID_ENV ?? 'sandbox') === 'sandbox' &&
    !!process.env.PLAID_CLIENT_ID &&
    !!process.env.PLAID_SECRET &&
    !!key(process.env.FINANCE_BANK_ACTIVE_KEY ?? '')
  );
}
export function requireBank() {
  if (!bankEnabled())
    throw new ServiceUnavailableException('Bank connections are disabled.');
}
function context(owner: Owner) {
  const fields = [
    owner.itemId,
    owner.userId,
    owner.profileId,
    owner.tenantId,
    owner.appScope ?? 'finance',
  ];
  if (!fields.every(Boolean))
    throw new Error('Incomplete bank connection scope.');
  return Buffer.from(JSON.stringify(['sandbox', ...fields]));
}
export function sealToken(token: string, owner: Owner) {
  requireBank();
  if (!token) throw new Error('Empty provider token.');
  const id = process.env.FINANCE_BANK_ACTIVE_KEY!;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(id)!, iv);
  cipher.setAAD(context(owner));
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [
    'v1',
    id,
    iv.toString('base64url'),
    data.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
  ].join('.');
}
export function openToken(envelope: string, owner: Owner) {
  requireBank();
  try {
    const [version, id, nonce, data, tag, ...rest] = envelope.split('.');
    const secret = key(id);
    if (
      version !== 'v1' ||
      !secret ||
      !data ||
      rest.length ||
      nonce.length !== 16 ||
      tag.length !== 22
    )
      throw new Error();
    const decipher = createDecipheriv(
      'aes-256-gcm',
      secret,
      Buffer.from(nonce, 'base64url'),
      { authTagLength: 16 }
    );
    decipher.setAAD(context(owner));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new ServiceUnavailableException(
      'Bank connection requires credential recovery.'
    );
  }
}
