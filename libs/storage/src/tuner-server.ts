// Server-only entry point. Never export the Redis client from a browser barrel.
import { createClient } from 'redis';
import { createHash, createPublicKey, verify, randomUUID } from 'node:crypto';
import type { TunerInstallation } from '@optimistic-tanuki/constants';

export interface Installation extends TunerInstallation {
  ownerId: string;
  key: string;
  listed: boolean;
  active: boolean;
  moderators: string[];
  version: string;
  revoked?: boolean;
  /** Absent means 'members'. Display and Tuner-side enforcement only; grants ignore it. */
  access?: TunerAccess;
  /** Milliseconds since epoch. Absent on legacy records, which count as old. */
  createdAt?: number;
}
export type TunerAccess = 'private' | 'members' | 'public';
export const TUNER_ACCESS: readonly TunerAccess[] = [
  'private',
  'members',
  'public',
];
export interface Grant {
  account: string;
  generation: string;
  version: string;
  serverId: string;
  viewer: string;
}
export const digest = (value: string) =>
  createHash('sha256').update(value).digest('base64url');
export const grantKey = (id: string, viewer: string) =>
  'grant:' + id + ':' + viewer;
export const sessionKey = (token: string) => 'session:' + digest(token);
export const serverKey = (id: string) => 'server:' + id;
export const enabled = () =>
  process.env.TUNER_ENABLED === 'true' && !!process.env.TUNER_REDIS_URL;
function createStore() {
  return createClient({
    url: process.env.TUNER_REDIS_URL,
    disableOfflineQueue: true,
    socket: { connectTimeout: 2000, reconnectStrategy: false },
  });
}
let connecting: Promise<ReturnType<typeof createStore>> | undefined;
export async function store() {
  if (!enabled()) throw new Error('Tuner service disabled');
  if (!connecting) {
    const client = createStore();
    client.on('error', () => {
      if (!client.isOpen) connecting = undefined;
    });
    connecting = client
      .connect()
      .then(() => client)
      .catch((error) => {
        connecting = undefined;
        throw error;
      });
  }
  const client = await connecting;
  if (!client.isReady) {
    connecting = undefined;
    throw new Error('Tuner storage unavailable');
  }
  return client;
}
export async function read<T>(key: string): Promise<T | null> {
  const raw = await (await store()).get(key);
  return raw ? JSON.parse(String(raw)) : null;
}
export async function server(id: string) {
  const entry = await read<Installation>(serverKey(id));
  return entry && !entry.revoked ? entry : null;
}
export async function byOrigin(origin: string) {
  const id = await (await store()).get('origin:' + origin);
  return id ? server(String(id)) : null;
}
// Compare all authorization dependencies in the same operation as the write.
// Re-evaluate a pure mutation on contention, including disconnect and key rotation.
export async function change<T, R>(
  key: string,
  initial: () => T,
  mutate: (value: T, guards: any[]) => R,
  guards: string[] = [],
  expiresAt = 0
): Promise<R> {
  const db = await store(),
    keys = [key, ...guards];
  for (let attempt = 0; attempt < 10; attempt++) {
    const raw = (await db.mGet(keys)).map((v) =>
      v === null ? null : String(v)
    );
    const value: T = raw[0] ? JSON.parse(raw[0]) : initial();
    const result = mutate(
      value,
      raw.slice(1).map((v) => (v ? JSON.parse(v) : null))
    );
    // A snapshot that prunes nothing should not churn the append-only file.
    if (raw[0] === JSON.stringify(value)) return result;
    const saved = await db.eval(
      `for i,k in ipairs(KEYS) do if (redis.call('get',k) or '') ~= ARGV[i] then return 0 end end
 redis.call('set',KEYS[1],ARGV[#KEYS+1])
 if tonumber(ARGV[#KEYS+2])>0 then redis.call('pexpireat',KEYS[1],ARGV[#KEYS+2]) end
 return 1`,
      {
        keys,
        arguments: [
          ...raw.map((v) => v ?? ''),
          JSON.stringify(value),
          String(expiresAt),
        ],
      }
    );
    if (saved) return result;
  }
  throw new Error('Concurrent edits, retry');
}
export async function currentSession(
  token: string,
  origin: string,
  id?: string
) {
  if (!token || !origin) return null;
  const session = await read<Grant>(sessionKey(token));
  if (!session || (id && session.serverId !== id)) return null;
  const s = await server(session.serverId);
  if (!s || s.origin !== origin || s.version !== session.version || !s.active)
    return null;
  const grant = await read<Grant>(grantKey(s.serverId, session.viewer));
  return grant &&
    grant.generation === session.generation &&
    grant.account === session.account
    ? { grant, installation: s }
    : null;
}
export function signature(key: string, value: string, sig: string) {
  if (!/^[\w-]{43}$/.test(key) || !/^[-\w]{86}$/.test(sig)) return false;
  return verify(
    null,
    Buffer.from(value),
    createPublicKey({
      format: 'jwk',
      key: { kty: 'OKP', crv: 'Ed25519', x: key },
    }),
    Buffer.from(sig, 'base64url')
  );
}
export async function proof(
  jwt: string,
  aud: 'tuner-sync' | 'tuner-room' | 'tuner-admin',
  raw?: Buffer
) {
  if (typeof jwt !== 'string' || jwt.length > 4096) return null;
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  let h, p;
  try {
    [h, p] = parts
      .slice(0, 2)
      .map((v) => JSON.parse(Buffer.from(v, 'base64url').toString()));
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (
    !p ||
    typeof p !== 'object' ||
    (p.version !== undefined && p.version !== 1) ||
    h?.alg !== 'EdDSA' ||
    h.typ !== 'JWT' ||
    typeof h.kid !== 'string' ||
    !/^[-\w]{1,128}$/.test(h.kid) ||
    p?.iss !== h.kid ||
    p.aud !== aud ||
    !Number.isSafeInteger(p.iat) ||
    p.iat > now + 2 ||
    p.exp !== p.iat + 30 ||
    p.exp <= now ||
    typeof p.jti !== 'string' ||
    !/^[-\w]{16,128}$/.test(p.jti) ||
    (aud === 'tuner-sync' &&
      (!raw ||
        p.bodyHash !== createHash('sha256').update(raw).digest('base64url')))
  )
    return null;
  const s = await server(h.kid);
  if (!s?.active || !signature(s.key, parts[0] + '.' + parts[1], parts[2]))
    return null;
  const ok = await (
    await store()
  ).set('nonce:' + s.serverId + ':' + p.jti, '1', { NX: true, EX: 65 });
  return ok ? { installation: s, claims: p } : null;
}
export const ticket = () => randomUUID();
/** First 16 hex characters of SHA-256 of the raw key, grouped 4-4-4-4. */
export function fingerprint(key: string) {
  const hex = createHash('sha256')
    .update(Buffer.from(key, 'base64url'))
    .digest('hex')
    .slice(0, 16);
  return hex.match(/.{4}/g)!.join('-');
}
/** Marks an installation revoked and frees its origin and key pointers. */
export async function revokeInstallation(id: string) {
  const s = await server(id);
  if (!s) return false;
  await change<Installation, void>(
    serverKey(id),
    () => {
      throw new Error('Unknown server');
    },
    (v) => {
      v.revoked = true;
    }
  );
  const db = await store();
  for (const k of [s.origin ? 'origin:' + s.origin : '', 'pubkey:' + s.key])
    if (k && String(await db.get(k)) === id) await db.del(k);
  return true;
}
