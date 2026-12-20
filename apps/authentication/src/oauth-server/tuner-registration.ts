import { resolve4 } from 'node:dns/promises';
import { get } from 'node:https';
import { isIPv4 } from 'node:net';
import {
  enabled,
  change,
  server,
  serverKey,
  signature,
  store,
  ticket,
  Installation,
  grantKey,
  read,
  Grant,
  digest,
  sessionKey,
} from '@optimistic-tanuki/tuner-server';

export function publicAddress(ip: string) {
  if (!isIPv4(ip)) return false;
  const [a, b, c] = ip.split('.').map(Number);
  return !(
    [0, 10, 127].includes(a) ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}
async function pinnedGet(url: URL, path: string, unavailable: string) {
  const ips = isIPv4(url.hostname)
    ? [url.hostname]
    : await resolve4(url.hostname);
  if (!ips.length || !ips.every(publicAddress))
    throw Error('Public HTTPS required');
  // Pin a vetted address. TLS SNI and certificate verification still use the original host.
  return new Promise<any>((resolve, reject) => {
    const req = get(
      new URL(path, url),
      {
        agent: false,
        family: 4,
        lookup: (_name, _opts, cb) => cb(null, ips[0], 4),
        signal: AbortSignal.timeout(5000),
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          reject(Error(unavailable));
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
          if (data.length > 8192) res.destroy(Error('Oversize challenge'));
        });
        res.on('error', reject);
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
  });
}
export function publicOrigin(origin: string) {
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.protocol !== 'https:' ||
    url.port ||
    !/^[-a-z0-9.]+$/.test(url.hostname)
  )
    throw Error('Invalid origin');
  return url;
}
export async function fetchProof(origin: string, id: string) {
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.protocol !== 'https:' ||
    url.port ||
    !/^[-a-z0-9.]+$/.test(url.hostname) ||
    !/^[-\w]{43}$/.test(id)
  )
    throw Error('Invalid origin or challenge');
  return pinnedGet(url, '/api/ot/registration/' + id, 'Challenge unavailable');
}
/** Same safety rules as fetchProof: public IP, port 443, no redirects, short timeout. */
export async function fetchServerKey(origin: string) {
  return pinnedGet(publicOrigin(origin), '/api/ot/key', 'Key unavailable');
}
export function verifyRegistration(
  issuer: string,
  origin: string,
  id: string,
  p: any
) {
  const now = Date.now();
  if (
    !p ||
    (p.version !== undefined && p.version !== 1) ||
    p.origin !== origin ||
    p.id !== id ||
    typeof p.listed !== 'boolean' ||
    !Number.isSafeInteger(p.expires) ||
    p.expires <= now ||
    p.expires > now + 610000 ||
    p.publicKey?.kty !== 'OKP' ||
    p.publicKey.crv !== 'Ed25519' ||
    typeof p.publicKey.x !== 'string' ||
    typeof p.signature !== 'string' ||
    !signature(
      p.publicKey.x,
      JSON.stringify([issuer, origin, id, p.listed, p.expires]),
      p.signature
    )
  )
    throw Error('Invalid registration proof');
}
/** A never-activated record must be this old before another account may replace it. */
export const TAKEOVER_AGE_MS = 24 * 3600 * 1000;
/**
 * A record another account may replace: inactive, never activated (no grant
 * keys) and older than 24 hours. Legacy records without createdAt count as old.
 */
export async function takeoverable(
  db: Awaited<ReturnType<typeof store>>,
  s: Installation,
  now = Date.now()
) {
  if (s.revoked || s.active) return false;
  if (typeof s.createdAt === 'number' && now - s.createdAt <= TAKEOVER_AGE_MS)
    return false;
  // node-redis 5 yields batches (arrays, often empty) of keys per SCAN page.
  for await (const batch of db.scanIterator({
    MATCH: grantKey(s.serverId, '*'),
    COUNT: 100,
  })) {
    if (Array.isArray(batch) ? batch.length : batch) return false;
  }
  return true;
}
export async function register(
  issuer: string,
  account: string,
  owner: string,
  body: any
) {
  const { origin, challenge, name } = body;
  if (
    typeof origin !== 'string' ||
    origin.length > 256 ||
    typeof challenge !== 'string' ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 80 ||
    /[\p{C}]/u.test(name) ||
    !owner ||
    !account
  )
    throw Error('Invalid server');
  if (!enabled()) throw Error('Disabled');
  const p = await fetchProof(origin, challenge);
  verifyRegistration(issuer, origin, challenge, p);
  const db = await store(),
    oldId = String((await db.get('origin:' + origin)) ?? ''),
    old = oldId ? await server(oldId) : null;
  // A revoked or missing record no longer owns its pointer (same rule as pairing).
  // Takeover of stale records is pairing-only.
  if (old && old.ownerId !== account) throw Error('Origin in use');
  const serverId = old?.ownerId === account ? oldId : ticket();
  const s: Installation = {
    serverId,
    origin,
    ownerId: account,
    owner,
    name: name.trim(),
    key: p.publicKey.x,
    listed: p.listed,
    moderators: old?.ownerId === account ? old.moderators : [],
    active: false,
    version: ticket(),
    createdAt: Date.now(),
  };
  const result = await db.eval(
    `
 if (redis.call('get',KEYS[1]) or '')~=ARGV[1] or (redis.call('get',KEYS[2]) or '')~=ARGV[2] then return 0 end
 if not redis.call('set',KEYS[3],'1','NX','PXAT',ARGV[3]) then return 0 end
 redis.call('set',KEYS[1],ARGV[4]); redis.call('set',KEYS[2],ARGV[5]); redis.call('sadd','servers',ARGV[4]); return 1`,
    {
      keys: [
        'origin:' + origin,
        serverKey(serverId),
        'registration:' + challenge,
      ],
      arguments: [
        oldId ?? '',
        old ? JSON.stringify(old) : '',
        String(p.expires),
        serverId,
        JSON.stringify(s),
      ],
    }
  );
  if (!result) throw Error('Challenge already spent');
  return { serverId, origin, issuer, listed: s.listed };
}
export async function pendingConsent(
  code: string,
  s: Installation,
  account: string,
  issuer: string
) {
  const viewer = digest(JSON.stringify([issuer, s.serverId, account])),
    db = await store();
  const token = ticket() + ticket(),
    epoch = await db.get('epoch:' + viewer);
  await db.set(
    'pending:' + digest(code),
    JSON.stringify({ viewer, account, epoch, version: s.version, token }),
    { EX: 60 }
  );
  return token;
}
export async function activate(code: string, s: Installation, account: string) {
  const db = await store(),
    pending = await db.getDel('pending:' + digest(code));
  if (!pending) return;
  const p = JSON.parse(String(pending));
  if (p.account !== account || p.version !== s.version) return;
  const grant: Grant = {
    viewer: p.viewer,
    account,
    serverId: s.serverId,
    version: s.version,
    generation: ticket(),
  };
  const result = await db.eval(
    `
 local raw=redis.call('get',KEYS[1]);if not raw or (redis.call('get',KEYS[2]) or '')~=ARGV[1] then return 0 end
 local s=cjson.decode(raw);if s.revoked or s.version~=ARGV[2] then return 0 end
 if not s.active then if raw~=ARGV[5] then return 0 end redis.call('set',KEYS[1],ARGV[3]) end
 local old=redis.call('get',KEYS[3]);local g=ARGV[4]
 if old and cjson.decode(old).version==s.version then g=old end
 redis.call('set',KEYS[3],g);redis.call('set',KEYS[4],g,'EX',43200);redis.call('sadd',KEYS[5],KEYS[3]);return g`,
    {
      keys: [
        serverKey(s.serverId),
        'epoch:' + p.viewer,
        grantKey(s.serverId, p.viewer),
        sessionKey(p.token),
        'connections:' + account,
      ],
      arguments: [
        p.epoch ?? '',
        s.version,
        JSON.stringify({ ...s, active: true }),
        JSON.stringify(grant),
        JSON.stringify(s),
      ],
    }
  );
  return result ? JSON.parse(String(result)).generation : undefined;
}
export async function manage(account: string, body: any) {
  const db = await store();
  if (body.action === 'list') {
    const installed = await Promise.all(
      [...(await db.sMembers('servers'))].map((id) => server(String(id)))
    );
    const connections = await Promise.all(
      [...(await db.sMembers('connections:' + account))].map((k) =>
        read<Grant>(String(k))
      )
    );
    return {
      servers: installed.flatMap((s) => {
        if (!s) return [];
        const owned = s.ownerId === account,
          connected = connections.some(
            (g) =>
              g?.account === account &&
              g.serverId === s.serverId &&
              g.version === s.version
          );
        if (!owned && !connected && !(s.active && s.listed)) return [];
        return [
          {
            name: s.name,
            owner: s.owner,
            origin: s.origin,
            serverId: s.serverId,
            listed: s.listed,
            access: s.access ?? 'members',
            active: s.active,
            owned,
            connected,
            moderators: owned ? s.moderators : undefined,
          },
        ];
      }),
    };
  }
  const id = body.serverId;
  if (typeof id !== 'string' || !/^[-\w]{1,128}$/.test(id))
    throw Error('Invalid server');
  if (body.action === 'disconnect') {
    for (const key of await db.sMembers('connections:' + account)) {
      const g = await read<Grant>(String(key));
      if (g?.account === account && g.serverId === id)
        await db
          .multi()
          .set('epoch:' + g.viewer, ticket())
          .del(key)
          .sRem('connections:' + account, key)
          .exec();
    }
    return { ok: true };
  }
  return change<Installation, { ok: boolean }>(
    serverKey(id),
    () => {
      throw Error('Unknown server');
    },
    (s) => {
      if (s.ownerId !== account || s.revoked) throw Error('Not owner');
      if (body.action === 'listing' && typeof body.listed === 'boolean')
        s.listed = body.listed;
      else if (body.action === 'revoke') s.revoked = true;
      else if (
        body.action === 'moderator' &&
        typeof body.profileId === 'string' &&
        /^[a-f0-9-]{36}$/i.test(body.profileId) &&
        typeof body.enabled === 'boolean'
      ) {
        s.moderators = s.moderators.filter((v) => v !== body.profileId);
        if (body.enabled) s.moderators.push(body.profileId);
      } else throw Error('Unknown action');
      return { ok: true };
    }
  );
}

export interface PairedRequest {
  name: string;
  origin: string;
  key: string;
}
/**
 * Creates an active installation from an approved pairing request. One
 * installation per public key and per origin. The same owner replaces (and
 * revokes) the old record. A different owner is refused unless the old record
 * is takeoverable (inactive, never activated, older than 24h); the old record is
 * then revoked in the same eval that moves the origin and key pointers.
 */
export async function registerPaired(
  issuer: string,
  account: string,
  owner: string,
  request: PairedRequest,
  listed: boolean,
  keyFetcher: (origin: string) => Promise<any> = fetchServerKey
) {
  const { origin, key } = request;
  const name = typeof request.name === 'string' ? request.name.trim() : '';
  if (
    !enabled() ||
    !owner ||
    !account ||
    !name ||
    name.length > 80 ||
    /[\p{C}]/u.test(name) ||
    !/^[-\w]{43}$/.test(key) ||
    typeof origin !== 'string' ||
    (origin && origin.length > 256)
  )
    throw Error('Invalid server');
  if (origin) publicOrigin(origin);
  if (listed) {
    if (!origin) throw Error('Listing needs a public HTTPS address');
    let found: any;
    try {
      found = await keyFetcher(origin);
    } catch {
      throw Error('LISTED_UNREACHABLE');
    }
    if (found?.public_key !== key) throw Error('LISTED_UNREACHABLE');
  }
  const db = await store();
  const originId = origin
      ? String((await db.get('origin:' + origin)) ?? '')
      : '',
    keyId = String((await db.get('pubkey:' + key)) ?? '');
  const olds: { id: string; raw: string; value: Installation }[] = [];
  for (const id of new Set([originId, keyId].filter(Boolean))) {
    const raw = await db.get(serverKey(id));
    if (!raw) continue;
    const value: Installation = JSON.parse(String(raw));
    // A revoked record no longer owns its pointers.
    if (value.revoked) continue;
    if (value.ownerId !== account && !(await takeoverable(db, value)))
      throw Error(id === originId ? 'Origin in use' : 'Key in use');
    olds.push({ id, raw: String(raw), value });
  }
  const serverId = ticket();
  const s: Installation = {
    serverId,
    origin,
    ownerId: account,
    owner,
    name,
    key,
    listed: !!origin && listed,
    moderators: [...new Set(olds.flatMap((o) => o.value.moderators))],
    active: true,
    version: ticket(),
    createdAt: Date.now(),
  };
  const result = await db.eval(
    `
 if (redis.call('get',KEYS[1]) or '')~=ARGV[1] or (redis.call('get',KEYS[2]) or '')~=ARGV[2] then return 0 end
 local n=#KEYS-3
 for i=1,n do if (redis.call('get',KEYS[3+i]) or '')~=ARGV[4+2*i] then return 0 end end
 for i=1,n do redis.call('set',KEYS[3+i],ARGV[5+2*i]) end
 redis.call('set',KEYS[3],ARGV[4]); redis.call('set',KEYS[2],ARGV[3]); redis.call('sadd','servers',ARGV[3])
 if ARGV[5]=='1' then redis.call('set',KEYS[1],ARGV[3]) end
 return 1`,
    {
      keys: [
        origin ? 'origin:' + origin : 'origin-none:' + serverId,
        'pubkey:' + key,
        serverKey(serverId),
        ...olds.map((o) => serverKey(o.id)),
      ],
      arguments: [
        origin ? originId : '',
        keyId,
        serverId,
        JSON.stringify(s),
        origin ? '1' : '0',
        ...olds.flatMap((o) => [
          o.raw,
          JSON.stringify({ ...o.value, revoked: true }),
        ]),
      ],
    }
  );
  if (!result) throw Error('Concurrent edits, retry');
  return { serverId, origin, issuer, listed: s.listed, owner };
}
