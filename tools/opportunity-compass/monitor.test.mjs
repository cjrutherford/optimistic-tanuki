import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { check, incidents } from './monitor.mjs';
test('delivery survives retries, suppresses duplicates and confirms recovery', async (t) => {
  const dir = await mkdtemp(tmpdir() + '/oc-test-');
  const events = [];
  let online = false,
    reject = true;
  const server = createServer(async (req, res) => {
    if (req.method === 'GET') {
      res.statusCode = online ? 200 : 503;
      return res.end(
        JSON.stringify({ depth: 0, oldestSeconds: 0, recentFailures: 0 })
      );
    }
    let data = '';
    for await (const chunk of req) data += chunk;
    if (reject) {
      reject = false;
      res.statusCode = 503;
    } else events.push(JSON.parse(data));
    res.end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await rm(dir, { recursive: true });
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  const run = () => check({ health: url, webhook: url, file: dir + '/state' });
  await run();
  await assert.rejects(run(), /Delivery failed/);
  await run();
  await run();
  online = true;
  await run();
  await run();
  await run();
  assert.deepEqual(
    events.map((e) => e.status),
    ['alert', 'recovered']
  );
  assert.deepEqual(events[0].incidents, ['worker-unreachable']);
  assert.deepEqual(
    incidents({
      depth: 1,
      oldestSeconds: 61,
      recentFailures: 1,
      mapsPercent: 100,
    }),
    ['queue-backlog', 'discovery-failure', 'maps-exhausted']
  );
});
