import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export function incidents(snapshot) {
  if (
    !snapshot ||
    !Number.isFinite(snapshot.depth) ||
    !Number.isFinite(snapshot.oldestSeconds) ||
    !Number.isFinite(snapshot.recentFailures)
  )
    return ['worker-unreachable'];
  const problems = [];
  if (snapshot.oldestSeconds >= 60 || snapshot.depth >= 50)
    problems.push('queue-backlog');
  if (snapshot.recentFailures > 0) problems.push('discovery-failure');
  if (snapshot.mapsPercent >= 100) problems.push('maps-exhausted');
  else if (snapshot.mapsPercent >= 80) problems.push('maps-warning');
  return problems;
}

// Persist only incident names, never the endpoint, response or delivery credentials.
export async function check({ health, webhook, file }) {
  let previous = { active: [], candidate: [], count: 0 };
  try {
    previous = JSON.parse(await readFile(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  let snapshot;
  try {
    const r = await fetch(health, {
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (r.ok) snapshot = await r.json();
  } catch {
    /* A transport failure is an outage sample. */
  }
  const candidate = incidents(snapshot);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const count = same(candidate, previous.candidate)
    ? Math.min(previous.count + 1, 2)
    : 1;
  let active = previous.active;
  if (count >= 2 && !same(active, candidate)) {
    const event = {
      service: 'opportunity-compass',
      status: candidate.length ? 'alert' : 'recovered',
      incidents: candidate,
      previous: active,
    };
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Delivery failed');
    active = candidate;
    console.log(JSON.stringify(event));
  }
  await writeFile(file + '.tmp', JSON.stringify({ candidate, count, active }), {
    mode: 0o600,
  });
  await rename(file + '.tmp', file);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!URL.canParse(process.env.OC_ALERT_WEBHOOK))
    throw new Error('Set OC_ALERT_WEBHOOK to a valid URL');
  const webhook = new URL(process.env.OC_ALERT_WEBHOOK);
  if (
    webhook.protocol !== 'https:' &&
    !(
      webhook.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(webhook.hostname)
    )
  )
    throw new Error('HTTPS required');
  const config = {
    health: process.env.OC_HEALTH_URL || 'http://127.0.0.1:19126/health',
    webhook,
    file: process.env.OC_ALERT_STATE || 'oc-monitor-state.json',
  };
  for (;;) {
    try {
      await check(config);
    } catch {
      console.error('oc_monitor_check_failed');
    }
    await delay(30000);
  }
}
