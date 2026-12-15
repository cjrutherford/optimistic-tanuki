// Only sanitized nginx records can enter the fixed public-edge stream.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';

const token = readFileSync('/run/edge-token', 'utf8').trim();
if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid ingestion key');
const credential = Buffer.from('Bearer ' + token);
const hosts = new Set([
  'optimistic-tanuki.com',
  'forgeofwill.com',
  'towne-square.com',
  'oc.christopherrutherford.net',
]);
const paths = new Set([
  '/',
  '/other',
  '/api/authentication/*',
  '/api/security/*',
  '/api/*',
  '/admin-api/*',
  '/daylight/*',
  '/assets/*',
  '/robots.txt',
  '/favicon.ico',
  '/socket.io/*',
  '/static/*',
]);
const classes = new Set([
  'supported',
  'denied',
  'unsupported_url',
  'rate_limited',
  'edge_error',
]);
const methods = new Set([
  'HEAD',
  'GET',
  'PUT',
  'PATCH',
  'POST',
  'DELETE',
  'OPTIONS',
  'OTHER',
]);

function entry(line, index) {
  const { timestamp, host, path, method, status, classification } =
    JSON.parse(line);
  const ms = Date.parse(timestamp);
  if (
    !Number.isFinite(ms) ||
    ms > Date.now() + 60000 ||
    !hosts.has(host) ||
    !paths.has(path) ||
    !methods.has(method) ||
    !classes.has(classification) ||
    !Number.isInteger(status) ||
    status < 100 ||
    status > 599
  )
    throw new Error('Invalid event');
  const safe = {
    timestamp: new Date(ms).toISOString(),
    host,
    path,
    method,
    status,
    classification,
  };
  return [String(BigInt(ms) * 1000000n + BigInt(index)), JSON.stringify(safe)];
}

const server = createServer(async (req, res) => {
  const finish = (code) => {
    res.writeHead(code);
    res.end();
  };
  if (req.url !== '/events' || req.method !== 'POST') return finish(404);
  const value = Buffer.from(req.headers.authorization ?? '');
  if (value.length !== credential.length || !timingSafeEqual(value, credential))
    return finish(401);
  if (
    !(
      Number(req.headers['content-length']) > 0 &&
      Number(req.headers['content-length']) <= 65536
    )
  )
    return finish(413);
  let values;
  try {
    let data = '';
    for await (const chunk of req) data += chunk;
    values = data.trim().split('\n').map(entry);
  } catch {
    return finish(400);
  }
  try {
    const response = await fetch('http://loki:3100/loki/api/v1/push', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        streams: [
          { stream: { service_name: 'public-edge', source: 'swag' }, values },
        ],
      }),
    });
    await response.body?.cancel();
    if (!response.ok) console.error('Loki status', response.status);
    finish(response.ok ? 204 : 503);
  } catch {
    finish(503);
  }
});
server.requestTimeout = 15000;
server.listen(13100, '0.0.0.0');
