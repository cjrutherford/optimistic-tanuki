import { mock } from 'node:test';
import { Readable } from 'node:stream';
import { OAuthServerService } from '../../apps/authentication/src/oauth-server/oauth-server.service';
import { loadOAuthSigningKey } from '../../apps/authentication/src/oauth-server/oauth-server.keys';
import { register } from '../../apps/authentication/src/oauth-server/tuner-registration';
// Run only against an empty disposable Redis database. No production account or installation is used.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { of, from } from 'rxjs';
import {
  currentSession,
  digest,
  proof,
  server,
  store,
} from '@optimistic-tanuki/tuner-server';
import {
  activate,
  manage,
  pendingConsent,
} from '../../apps/authentication/src/oauth-server/tuner-registration';
import { TunerSyncController } from '../../apps/profile/src/app/tuner-sync.controller';
import { TunerRoomController } from '../../apps/chat-collector/src/app/tuner-room.controller';
import { TunerSocialController } from '../../apps/social/src/app/tuner-social.controller';
import { TunerSocket } from '../../apps/gateway/src/app/chat-gateway/tuner-socket';
import { TunerController } from '../../apps/gateway/src/controllers/tuner/tuner.controller';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';

const issuer = 'https://ot.example.test';
const alice = randomUUID(),
  bob = randomUUID();
const members = [alice, bob].map((userId, i) => ({
  id: randomUUID(),
  userId,
  profileName: i ? 'Bob' : 'Alice',
  appScope: 'client-interface',
}));
const [a, b] = members;
let blocked = false,
  mutual = true;
const follows = {
  getFollowing: async (id: string) =>
    id === a.id && !mutual ? [] : [{ followeeId: id === a.id ? b.id : a.id }],
  getFollowers: async (id: string) =>
    id === b.id && !mutual ? [] : [{ followerId: id === a.id ? b.id : a.id }],
};
const privacy = {
  getBlockersOf: async () => [],
  getBlockedUsers: async () => (blocked ? [{ blockedId: a.id }] : []),
  getActiveMutedUsers: async () => [],
};
const profiles = {
  send: (_: any, { where }: any) =>
    of(
      members.filter((p) =>
        where.some((w: any) => Object.keys(w).every((k) => p[k] === w[k]))
      )
    ),
};
const social = new TunerSocialController(
  follows as any,
  privacy as any,
  profiles as any
);
const sync = new TunerSyncController(),
  rooms = new TunerRoomController();
const proxy = (fn: (data: any) => Promise<unknown>) =>
  ({ send: (_: any, data: any) => from(fn(data)) } as any);
const gateway = new TunerController(
  null as any,
  proxy((x) => sync.sync(x)),
  proxy((x) => social.execute(x))
);
async function installation(name: string, listed: boolean) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const origin = 'https://' + name + '.example.test',
    challenge = digest(randomUUID()),
    expires = Date.now() + 60000;
  const attestation = {
    id: challenge,
    origin,
    listed,
    expires,
    publicKey: publicKey.export({ format: 'jwk' }),
    signature: sign(
      null,
      Buffer.from(JSON.stringify([issuer, origin, challenge, listed, expires])),
      privateKey
    ).toString('base64url'),
  };
  mock.method(require('node:dns/promises'), 'resolve4', async () => [
    '93.184.216.34',
  ]);
  mock.method(
    require('node:https'),
    'get',
    (url: URL, _opts: any, callback: any) => {
      assert.equal(url.href, origin + '/api/ot/registration/' + challenge);
      callback(
        Object.assign(Readable.from([JSON.stringify(attestation)]), {
          statusCode: 200,
        })
      );
      return { on: () => {} };
    }
  );
  const requestRegistration = () =>
    register(issuer, alice, 'Alice', { origin, challenge, name });
  const { serverId } = await requestRegistration();
  await assert.rejects(requestRegistration);
  mock.restoreAll();
  const s = (await server(serverId))!;
  let row: any;
  const codes = {
    create: (data: any) => data,
    save: (v: any) => {
      row = v;
    },
    delete: () => {},
    findOne: ({ where }: any) => (row.codeHash === where.codeHash ? row : null),
    createQueryBuilder() {
      return {
        update() {
          return this;
        },
        set() {
          return this;
        },
        where() {
          return this;
        },
        execute() {
          return { affected: 1 };
        },
      };
    },
  };
  const auth = new OAuthServerService(
    {
      get: (k: string) => (k === 'OT_OAUTH_ISSUER' ? issuer : undefined),
    } as any,
    codes as any,
    null as any,
    null as any,
    { findOne: () => ({ id: alice }) } as any,
    { assertActiveAccount: async () => {} } as any,
    loadOAuthSigningKey({ NODE_ENV: 'test' } as any, () => undefined)
  );
  const verifier = digest(randomUUID()),
    state = digest(randomUUID()),
    codeChallenge = digest(verifier);
  const clientId = 'tuner-daemon',
    redirectUri = origin + '/api/auth/ot/callback';
  const check = await auth.validateRegistered({
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
    server_id: serverId,
    response_type: 'code',
  });
  assert.equal(check.valid, true);
  const { code, interactive: token } = await auth.issueAuthorizationCode({
    clientId,
    redirectUri,
    codeChallenge,
    state,
    serverId,
    userId: alice,
    approvedInstallation: check.installation,
  });
  assert.ok(token);
  assert.equal(await currentSession(token, s.origin), null);
  const response = await auth.token({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });
  assert.ok(response.ok && 'access_token' in response.body);
  const jwtPayload = JSON.parse(
    Buffer.from(
      response.body.access_token.split('.')[1],
      'base64url'
    ).toString()
  );
  const generation = jwtPayload.sync_generation;
  assert.ok(generation);
  assert.equal(jwtPayload.server_id, serverId);
  if (process.env.TUNER_CONSUMER_MODULE) {
    const consumer = require(process.env.TUNER_CONSUMER_MODULE);
    const result = consumer.verifyIdentity(
      { origin, issuer, serverId },
      response.body.access_token,
      auth.jwks().keys
    );
    assert.equal(result.generation, generation);
    assert.equal(
      result.viewer,
      digest(JSON.stringify([issuer, serverId, alice]))
    );
  }
  const identity = await currentSession(token, s.origin);
  assert.equal(identity?.grant.account, alice);
  const viewer = identity!.grant.viewer;
  const jwt = (aud: string, data: any) => {
    const iat = Math.floor(Date.now() / 1000);
    const input = [
      { alg: 'EdDSA', typ: 'JWT', kid: serverId },
      { ...data, iat, exp: iat + 30, iss: serverId, aud, jti: randomUUID() },
    ]
      .map((v) => Buffer.from(JSON.stringify(v)).toString('base64url'))
      .join('.');
    return (
      input +
      '.' +
      sign(null, Buffer.from(input), privateKey).toString('base64url')
    );
  };
  const request = (operations: any[] = []) => {
    const body = JSON.stringify({ viewer, generation, operations, cursor: '' });
    const auth = 'Bearer ' + jwt('tuner-sync', { bodyHash: digest(body) });
    return {
      get: () => auth,
      is: () => true,
      rawBody: Buffer.from(body),
    } as any;
  };
  return { s, token, viewer, generation, jwt, request };
}
async function verify() {
  assert.match(
    process.env.TUNER_TEST_REDIS ?? '',
    /^redis:\/\/127\.0\.0\.1:\d+$/
  );
  process.env.TUNER_ENABLED = 'true';
  process.env.TUNER_REDIS_URL = process.env.TUNER_TEST_REDIS;
  const db = await store();
  assert.equal(await db.dbSize(), 0, 'Use a fresh empty test database');
  const one = await installation('first', false),
    two = await installation('second', true);
  assert.notEqual(one.viewer, two.viewer);
  assert.equal(await currentSession(one.token, two.s.origin), null);
  assert.deepEqual(
    ((await manage(bob, { action: 'list' })) as any).servers.map(
      (s) => s.serverId
    ),
    [two.s.serverId]
  );
  await assert.rejects(() =>
    manage(bob, { action: 'listing', serverId: one.s.serverId, listed: true })
  );
  const op = {
    opId: randomUUID(),
    kind: 'favorite',
    itemKey: 'station',
    value: { active: true },
    editedAt: Date.now(),
  };
  const req = one.request([op]);
  await assert.rejects(() =>
    gateway.sync({ ...req, rawBody: Buffer.from('{}') })
  );
  assert.deepEqual((await gateway.sync(req)).acknowledged, [op.opId]);
  await assert.rejects(() => gateway.sync(req));
  assert.equal(
    (await gateway.sync(two.request())).changes[0].value.active,
    true
  );
  const send = (account: string, action: string, body: any = {}) =>
    social.execute({
      account,
      action,
      serverId: one.s.serverId,
      body,
    }) as Promise<any>;
  const program = {
    title: 'Evening',
    channel: 'tv',
    recipient: 'Bob',
    audience: 'private',
  };
  assert.equal((await send(alice, 'recommendations', program)).status, 409);
  assert.ok(
    (
      await send(alice, 'recommendations', {
        ...program,
        confirmedUnlisted: true,
      })
    ).ok
  );
  assert.equal(
    (await send(bob, 'inbox')).items[0].url,
    'https://first.example.test/watch?channel=tv'
  );
  assert.equal((await send(bob, 'feed')).items.length, 0);
  await send(alice, 'recommendations', {
    ...program,
    audience: 'followers',
    confirmedUnlisted: true,
  });
  assert.equal((await send(bob, 'feed')).items.length, 1);
  await send(alice, 'publish', { ...program, audience: 'mutual' });
  assert.equal((await send(bob, 'watching')).items[0].url, undefined);
  mutual = false;
  assert.equal((await send(bob, 'watching')).items.length, 0);
  blocked = true;
  assert.equal((await send(bob, 'feed')).items.length, 0);
  blocked = false;
  await send(bob, 'privacy', { policy: 'nobody' });
  assert.equal(
    (
      await send(alice, 'recommendations', {
        ...program,
        confirmedUnlisted: true,
      })
    ).status,
    403
  );
  const roomProof = one.jwt('tuner-room', {
    viewer: one.viewer,
    channel: 'tv',
    session: digest('session'),
  });
  assert.equal(await proof(roomProof, 'tuner-sync', Buffer.from('')), null);
  const bridge = new TunerSocket(
    proxy((x) => rooms.run(x)),
    proxy((x) => social.execute(x))
  );
  const http = createServer(),
    ioServer = new Server(http);
  const namespace = ioServer.of('/chat');
  namespace.on('connection', (socket) => {
    const accept = bridge.accept(socket);
    socket.on('tuner:join', async (body, ack) => {
      assert.ok(await accept);
      ack(await bridge.admit(socket, body.proof));
    });
    socket.on('tuner:send', async (body, ack) =>
      ack(await bridge.event(socket, 'send', body))
    );
    socket.on('disconnect', () => bridge.leave(socket));
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const client = io(
    'http://127.0.0.1:' + (http.address() as any).port + '/chat',
    {
      extraHeaders: {
        Origin: one.s.origin,
        Cookie: '__Host-ot_tuner_' + one.s.serverId + '=' + one.token,
      },
      reconnection: false,
    }
  );
  try {
    const room = await client
      .timeout(4000)
      .emitWithAck('tuner:join', { proof: roomProof });
    assert.equal(room.moderator, true);
    assert.deepEqual(room.members, [{ name: 'Alice', id: a.id }]);
    assert.equal(await proof(roomProof, 'tuner-room'), null);
    const delivered = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Missed fan-out')), 5000);
      client.once('tuner:message', (m) => {
        clearTimeout(timeout);
        assert.equal(m.text, 'Hello');
        resolve();
      });
    });
    assert.equal(
      (await client.timeout(4000).emitWithAck('tuner:send', { text: 'Hello' }))
        .ok,
      true
    );
    await delivered;
  } finally {
    client.disconnect();
    await ioServer.close();
  }
  const logout = (viewer: string) =>
    gateway.write({
      method: 'POST',
      path: '/api/tuner/v1/logout',
      is: () => true,
      cookies: { ['__Host-ot_tuner_' + two.s.serverId]: two.token },
      get: (name: string) =>
        ({
          'X-Tuner-Server': two.s.serverId,
          'X-Tuner-Viewer': viewer,
          origin: two.s.origin,
        }[name]),
    } as any);
  await assert.rejects(
    () => logout(one.viewer),
    (e) => (e as any).status === 403
  );
  assert.ok(await currentSession(two.token, two.s.origin));
  assert.ok((await logout(two.viewer)).ok);
  assert.equal(await currentSession(two.token, two.s.origin), null);
  assert.equal((await gateway.sync(two.request())).changes.length, 1);
  const stale = randomUUID();
  await pendingConsent(stale, one.s, alice, issuer);
  await manage(alice, { action: 'disconnect', serverId: one.s.serverId });
  assert.equal(await activate(stale, one.s, alice), undefined);
  assert.equal(await currentSession(one.token, one.s.origin), null);
  await assert.rejects(
    () => gateway.sync(one.request()),
    (e) => (e as any).status === 410
  );
  assert.equal((await gateway.sync(two.request())).changes.length, 1);
  console.log(
    'PASS: private sync across two installations, replay, directory, social visibility, chat socket and disconnect'
  );
}
verify()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (
      process.env.TUNER_REDIS_URL === process.env.TUNER_TEST_REDIS &&
      process.env.TUNER_TEST_REDIS
    )
      (await store()).destroy();
  });
