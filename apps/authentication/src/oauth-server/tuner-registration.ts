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
  const ips = isIPv4(url.hostname)
    ? [url.hostname]
    : await resolve4(url.hostname);
  if (!ips.length || !ips.every(publicAddress))
    throw Error('Public HTTPS required');
  // Pin a vetted address. TLS SNI and certificate verification still use the original host.
  return new Promise<any>((resolve, reject) => {
    const req = get(
      new URL('/api/ot/registration/' + id, url),
      {
        agent: false,
        family: 4,
        lookup: (_name, _opts, cb) => cb(null, ips[0], 4),
        signal: AbortSignal.timeout(5000),
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          reject(Error('Challenge unavailable'));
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
  if (oldId && (!old || old.ownerId !== account)) throw Error('Origin in use');
  const serverId = oldId || ticket();
  const s: Installation = {
    serverId,
    origin,
    ownerId: account,
    owner,
    name: name.trim(),
    key: p.publicKey.x,
    listed: p.listed,
    moderators: old?.moderators ?? [],
    active: false,
    version: ticket(),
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
