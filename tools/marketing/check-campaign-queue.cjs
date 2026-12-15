// Exercise two independent server instances with a temporary spool and fake renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const express = require('express');
const { once } = require('node:events');
require('ts-node').register({
  transpileOnly: true,
  skipProject: true,
  compilerOptions: {
    module: 'CommonJS',
    moduleResolution: 'node',
    esModuleInterop: true,
    target: 'es2022',
  },
});
const {
  installQueue,
} = require('../../apps/marketing-generator/src/app/services/campaign-queue.server');
const {
  jobsEndpoint,
} = require('../../apps/marketing-generator/src/app/services/campaign-job');
const {
  ModelLimit,
} = require('../../apps/marketing-generator/src/app/services/model-limit');
const dir = fs.mkdtempSync(path.join(tmpdir(), 'campaign-queue-test-'));
const key = 'a'.repeat(64);
const calls = [];
async function start(stopAfterOne) {
  const app = express();
  app.use(express.json());
  let stop;
  stop = installQueue(
    app,
    dir,
    {
      provider: 'Fooocus',
      render: async (prompt) => {
        calls.push(prompt);
        if (stopAfterOne) stop();
        return Buffer.from(prompt);
      },
    },
    new ModelLimit()
  );
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    close: async () => {
      stop();
      server.close();
      await once(server, 'close');
    },
    request: (method, body, token = key, query = '') =>
      fetch(
        'http://127.0.0.1:' + server.address().port + jobsEndpoint + query,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            'X-Campaign-Key': token,
          },
          body: JSON.stringify(body),
        }
      ),
  };
}
(async () => {
  const input = {
    consent: true,
    reviewImages: false,
    pieces: [
      {
        format: 'brochure',
        images: [
          'picture',
          'body',
          'insideLeft',
          'insideCenter',
          'insideRight',
        ].map((slot) => ({ slot, prompt: slot, literal: false })),
      },
    ],
  };
  let instance = await start(true);
  try {
    assert.equal(
      (await instance.request('POST', { ...input, consent: false })).status,
      400
    );
    assert.equal((await instance.request('POST', input)).status, 202);
    assert.deepEqual(calls, ['picture']);
    await instance.close();
    instance = await start(false);
    assert.equal(
      (await instance.request('GET', undefined, 'b'.repeat(64))).status,
      404
    );
    assert.equal((await instance.request('POST', input)).status, 202);
    const data = await (await instance.request('GET')).json();
    assert.equal(data.finished, true);
    assert.deepEqual(
      calls,
      input.pieces[0].images.map((i) => i.slot)
    );
    assert.equal(
      await (await instance.request('GET', undefined, key, '?image=3')).text(),
      'insideCenter'
    );
    await instance.request('DELETE');
    assert.equal((await instance.request('GET')).status, 404);
    assert.deepEqual(fs.readdirSync(dir), []);
    console.log(
      'Consent, checkpoint restart, idempotent submit, isolation, image retrieval and removal passed.'
    );
  } finally {
    await instance.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
