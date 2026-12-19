import {
  digest,
  fingerprint,
  signature,
  store,
} from '@optimistic-tanuki/tuner-server';

/** Proof of possession of an installation key (compact EdDSA JWS, aud tuner-pair). */
export const PAIR_AUDIENCE = 'tuner-pair';
export const CONNECT_CALLBACK_PATH = '/api/ot/connect/callback';
export const PAIRING_TTL_S = 900;
const NONCE = /^[-\w]{22,128}$/;
const KEY = /^[-\w]{43}$/;
const SKEW_S = 5;

export interface PairingRequest {
  name: string;
  /** '' for a LAN-only server. */
  origin: string;
  key: string;
  /** What the admin asked for; the approver can change it. */
  listed: boolean;
  fingerprint: string;
  /** Redirect flow only. */
  redirectUri?: string;
  state?: string;
  codeChallenge?: string;
}

export type ProofCheck = {
  issuer: string;
  origin: string;
  key: string;
  /** Required on token requests, forbidden on start requests. */
  codeHash?: string;
  /** Accept an expired proof (a start proof whose nonce is already recorded). */
  ignoreExpiry?: boolean;
};

/** Verifies everything except nonce use. Returns the nonce, or null. */
export function checkProof(jwt: unknown, c: ProofCheck): string | null {
  if (typeof jwt !== 'string' || jwt.length > 4096) return null;
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  let h: any, p: any;
  try {
    [h, p] = parts
      .slice(0, 2)
      .map((v) => JSON.parse(Buffer.from(v, 'base64url').toString()));
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (
    !h ||
    !p ||
    typeof h !== 'object' ||
    typeof p !== 'object' ||
    h.alg !== 'EdDSA' ||
    p.aud !== PAIR_AUDIENCE ||
    p.iss !== c.issuer ||
    p.origin !== c.origin ||
    p.public_key !== c.key ||
    !KEY.test(c.key) ||
    typeof p.nonce !== 'string' ||
    !NONCE.test(p.nonce) ||
    !Number.isSafeInteger(p.iat) ||
    !Number.isSafeInteger(p.exp) ||
    p.exp <= p.iat ||
    p.exp - p.iat > 60 ||
    p.iat > now + SKEW_S ||
    (!c.ignoreExpiry && p.exp <= now - SKEW_S) ||
    (c.codeHash === undefined
      ? p.code_hash !== undefined
      : p.code_hash !== c.codeHash) ||
    !signature(c.key, parts[0] + '.' + parts[1], parts[2])
  )
    return null;
  return p.nonce;
}

/** Spends the nonce. A replay returns false. */
export async function spendNonce(nonce: string) {
  return !!(await (
    await store()
  ).set('pairnonce:' + digest(nonce), '1', { NX: true, EX: 180 }));
}

/** Reads the untrusted `public_key` out of a form field. */
export function cleanKey(value: unknown) {
  return typeof value === 'string' && KEY.test(value) ? value : null;
}

export function cleanName(value: unknown) {
  const name =
    typeof value === 'string'
      ? [...value]
          .map((c) =>
            c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c
          )
          .join('')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  return name.slice(0, 64);
}

/** A LAN-only server has no origin; otherwise a bare https origin. */
export function cleanOrigin(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.length > 256) return null;
  try {
    const url = new URL(value);
    return url.origin === value && url.protocol === 'https:' && !url.port
      ? value
      : null;
  } catch {
    return null;
  }
}

export const flag = (value: unknown) =>
  value === true || value === 'true' || value === '1';

export const newRequest = (fields: {
  name: unknown;
  origin: string;
  key: string;
  listed: unknown;
}): PairingRequest => ({
  name: cleanName(fields.name) || 'Tuner Daemon',
  origin: fields.origin,
  key: fields.key,
  // A LAN-only server is never listed.
  listed: !!fields.origin && flag(fields.listed),
  fingerprint: fingerprint(fields.key),
});

/** `device` requests are keyed by the stored device-code hash; others hash the id here. */
export const pairingKey = (kind: 'device' | 'req' | 'code', id: string) =>
  kind === 'device' ? `pairing:device:${id}` : `pairing:${kind}:${digest(id)}`;

export async function saveRequest(
  kind: 'device' | 'req' | 'code',
  id: string,
  value: unknown,
  nx = false,
  ttl = PAIRING_TTL_S
) {
  return !!(await (
    await store()
  ).set(pairingKey(kind, id), JSON.stringify(value), {
    EX: ttl,
    ...(nx ? { NX: true as const } : {}),
  }));
}

export async function loadRequest<T = PairingRequest>(
  kind: 'device' | 'req' | 'code',
  id: string
): Promise<T | null> {
  const raw = await (await store()).get(pairingKey(kind, id));
  return raw ? JSON.parse(String(raw)) : null;
}
