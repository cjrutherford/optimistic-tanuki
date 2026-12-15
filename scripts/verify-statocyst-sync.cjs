// Disposable loopback PostgreSQL only. See docs/audits/2026-12-14-statocyst.md.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID, generateKeyPairSync } = require('node:crypto');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const ts = require('typescript');
require('reflect-metadata');
const { DataSource } = require('typeorm');
const { from } = require('rxjs');
const express = require('express');
const {
  OAuthServerService,
} = require('../apps/authentication/src/oauth-server/oauth-server.service');
const {
  OAuthAuthorizationCodeEntity,
} = require('../apps/authentication/src/oauth-server/entities/oauth-authorization-code.entity');
const {
  OAuthRefreshTokenEntity,
} = require('../apps/authentication/src/oauth-server/entities/oauth-refresh-token.entity');
const {
  OAuthDeviceCodeEntity,
} = require('../apps/authentication/src/oauth-server/entities/oauth-device-code.entity');
const {
  PlaylistController,
} = require('../apps/gateway/src/controllers/statocyst/playlist.controller');
const {
  AccountService,
} = require('../apps/statocyst/src/app/services/account.service');
const {
  StatocystAccount,
  StatocystLibrary,
  StatocystDevice,
} = require('../apps/statocyst/src/entities');

function releaseClient() {
  const dir = mkdtempSync(join(tmpdir(), 's04-'));
  try {
    for (const name of ['auth', 'ot-auth', 'playlist-sync']) {
      const folder =
        name === 'auth'
          ? 'libs/contracts/src/lib'
          : 'apps/desktop/src/app/core';
      const source = execFileSync(
        'git',
        [
          '-C',
          join(__dirname, '../../statocyst'),
          'show',
          '7c4c4af909bf73a5bc7b08960906935fbc864dfb:' +
            folder +
            '/' +
            name +
            '.ts',
        ],
        { encoding: 'utf8' }
      );
      const out = ts.transpileModule(source, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
        },
      }).outputText;
      writeFileSync(
        join(dir, name + '.cjs'),
        out.replace('require("@statocyst/contracts")', 'require("./auth.cjs")')
      );
    }
    return {
      ...require(join(dir, 'ot-auth.cjs')),
      ...require(join(dir, 'playlist-sync.cjs')),
    };
  } finally {
    rmSync(dir, { recursive: true });
  }
}
async function run() {
  const { OtAuthClient, otConfig, PlaylistSync } = releaseClient();
  const port = Number(process.env.S04_TRIAL_PORT);
  assert(Number.isInteger(port) && port > 1024 && port < 65536);
  const options = {
    type: 'postgres',
    host: '127.0.0.1',
    username: 'postgres',
    port,
  };
  const db = await new DataSource({
    ...options,
    database: 'ot_statocyst',
    entities: [StatocystAccount, StatocystLibrary, StatocystDevice],
  }).initialize();
  const entities = [
    OAuthAuthorizationCodeEntity,
    OAuthRefreshTokenEntity,
    OAuthDeviceCodeEntity,
  ];
  const user = {
    id: randomUUID(),
    email: 'sync@example.test',
    emailVerifiedAt: new Date(),
  };
  const schema = 'trial_' + user.id.replaceAll('-', '');
  const authDb = new DataSource({
    ...options,
    database: 's04_auth',
    schema,
    entities,
  });
  let server;
  try {
    await authDb.initialize();
    await authDb.query('CREATE SCHEMA "' + schema + '"');
    await authDb.synchronize();
    let fenced = false;
    const oauth = new OAuthServerService(
      { get: () => undefined },
      ...entities.map((e) => authDb.getRepository(e)),
      { findOne: async ({ where }) => (where.id === user.id ? user : null) },
      { assertActiveAccount: async () => assert(!fenced) },
      { ...generateKeyPairSync('ed25519'), kid: 'trial' }
    );
    const accounts = new AccountService(db.getRepository(StatocystAccount));
    const controller = new PlaylistController(
      { send: (_, p) => from(oauth.statocystActor(p.token)) },
      { send: (_, p) => from(accounts.playlists(p.actor, p.snapshot)) }
    );
    const app = express();
    app.use(express.json(), express.urlencoded({ extended: false }));
    app.post('/api/oauth/token', async (req, res) => {
      const result = await oauth.token(req.body);
      res
        .status(result.ok ? 200 : 400)
        .json(result.ok ? result.body : { error: result.error });
    });
    app.post('/api/oauth/revoke', async (req, res) => {
      await oauth.revoke(req.body);
      res.sendStatus(200);
    });
    app.all('/api/oauth/playlists', async (req, res) => {
      try {
        res.json(
          await (req.method === 'GET'
            ? controller.read(req.headers.authorization)
            : controller.write(req.headers.authorization, req.body))
        );
      } catch (e) {
        res.sendStatus(e.getStatus?.() ?? 500);
      }
    });
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const oauthBase =
      'http://127.0.0.1:' + server.address().port + '/api/oauth';
    async function device(web) {
      let pending, url, refresh;
      const state = { online: true };
      const config = { ...otConfig(web), oauthBase };
      const client = new OtAuthClient({
        config,
        fetch: async (...args) => {
          if (!state.online) throw new Error('offline');
          return fetch(...args);
        },
        vault: {
          secure: false,
          get: async () => refresh,
          set: async (v) => {
            refresh = v;
          },
        },
        pending: {
          save: (v) => {
            pending = v;
          },
          load: () => pending,
          clear: () => {
            pending = null;
          },
        },
        openAuthorize: async (v) => {
          url = new URL(v);
        },
      });
      await client.beginSignIn();
      const params = url.searchParams;
      const { code } = await oauth.issueAuthorizationCode({
        userId: user.id,
        clientId: params.get('client_id'),
        redirectUri: params.get('redirect_uri'),
        codeChallenge: params.get('code_challenge'),
      });
      await assert.rejects(
        client.completeSignIn({ kind: 'auth-callback', state: 'wrong', code })
      );
      await client.completeSignIn({
        kind: 'auth-callback',
        state: params.get('state'),
        code,
      });
      await client.refresh();
      const data = new Map();
      const sync = new PlaylistSync(
        {
          getItem: (k) => data.get(k) ?? null,
          setItem: (k, v) => data.set(k, v),
          removeItem: (k) => data.delete(k),
        },
        (list) => {
          state.list = list;
        },
        () => '.i0000000000000001.',
        (flag) => {
          state.failed = flag;
        }
      );
      sync.session(client, true);
      await sync.sync();
      return Object.assign(state, { client, sync });
    }
    const a = await device(true),
      b = await device(false);
    async function edit(d, change) {
      d.sync.edit(change);
      await d.sync.sync();
    }
    const create = (id) => ({
      kind: 'create',
      playlist: { id, name: id, createdAt: 123, trackIds: ['synthetic'] },
    });
    await edit(a, create('pl_a'));
    await b.sync.sync();
    assert.equal(b.list[0]?.id, 'pl_a');
    b.online = false;
    await edit(b, { kind: 'rename', id: 'pl_a', name: 'offline rename' });
    assert.equal(b.failed, true);
    await edit(a, create('pl_b'));
    b.online = true;
    await b.sync.sync();
    await a.sync.sync();
    assert.deepEqual(a.list, b.list);
    assert.deepEqual(
      a.list.map((p) => p.name),
      ['pl_b', 'offline rename']
    );
    await edit(a, { kind: 'remove', id: 'pl_a' });
    await b.sync.sync();
    assert.deepEqual(
      b.list.map((p) => p.id),
      ['pl_b']
    );
    const token = await a.client.getAccessToken();
    await a.client.signOut();
    await assert.rejects(
      controller.read('Bearer ' + token),
      (e) => e.getStatus() === 401
    );
    const other = 'Bearer ' + (await b.client.getAccessToken());
    assert.equal((await controller.read(other)).playlists.length, 1);
    fenced = true;
    await assert.rejects(controller.read(other), (e) => e.getStatus() === 401);
    console.log(
      'PASS web/native PKCE, refresh, sync, offline merge, delete, isolated sign-out and simulated deletion fence'
    );
  } finally {
    server?.close();
    if (authDb.isInitialized) {
      await authDb.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
      await authDb.destroy();
    }
    await db.getRepository(StatocystAccount).delete({ userId: user.id });
    await db.destroy();
  }
}
run().catch((e) => {
  console.error(e.name, e.stack.split('\n').slice(1, 4).join('\n'));
  process.exitCode = 1;
});
