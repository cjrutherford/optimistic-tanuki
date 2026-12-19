import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

for (const [label, failures, expected, attempts] of [
  ['retries transient failures and resends password through stdin', 2, 0, 3],
  ['fails after four attempts', 9, 1, 4],
  ['does not retry successful login', 0, 0, 1],
]) {
  test(label, () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-login-'));
    try {
      const mock = (name, body) =>
        writeFileSync(join(dir, name), '#!/bin/bash\n' + body, { mode: 0o755 });
      mock('timeout', 'shift\nexec "$@"\n');
      mock('sleep', 'exit 0\n');
      mock(
        'docker',
        `printf '%s\\n' "$*" >> "$ARGV_LOG"\nread -r token\n[ "$token" = "fixture-token" ] || exit 20\nn=$(cat "$STATE" 2>/dev/null || echo 0)\nn=$((n+1))\necho "$n" > "$STATE"\n[ "$n" -gt "$FAILURES" ]\n`
      );
      const result = spawnSync(
        'bash',
        [resolve('scripts/ci-docker-login.sh')],
        {
          env: {
            ...process.env,
            PATH: dir + ':' + process.env.PATH,
            STATE: join(dir, 'state'),
            ARGV_LOG: join(dir, 'argv'),
            FAILURES: String(failures),
            REGISTRY_USERNAME: 'fixture-user',
            REGISTRY_TOKEN: 'fixture-token',
          },
          encoding: 'utf8',
          timeout: 5000,
        }
      );
      assert.equal(result.status, expected, result.stderr);
      assert.equal(Number(readFileSync(join(dir, 'state'), 'utf8')), attempts);
      assert.ok(!(result.stdout + result.stderr).includes('fixture-token'));
      const argv = readFileSync(join(dir, 'argv'), 'utf8');
      assert.ok(!argv.includes('fixture-token'));
      for (const line of argv.trim().split('\n')) {
        assert.equal(
          line,
          'login ghcr.io --username fixture-user --password-stdin'
        );
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('logs in to the registry named by REGISTRY_HOST', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-login-'));
  try {
    writeFileSync(
      join(dir, 'docker'),
      '#!/bin/bash\necho "$*" > "$ARGV_LOG"\ncat >/dev/null\n',
      { mode: 0o755 }
    );
    writeFileSync(join(dir, 'timeout'), '#!/bin/bash\nshift\nexec "$@"\n', {
      mode: 0o755,
    });
    const run = (extra) =>
      spawnSync('bash', [resolve('scripts/ci-docker-login.sh')], {
        env: {
          ...process.env,
          PATH: dir + ':' + process.env.PATH,
          ARGV_LOG: join(dir, 'argv'),
          REGISTRY_USERNAME: 'fixture-user',
          REGISTRY_TOKEN: 'fixture-token',
          ...extra,
        },
        encoding: 'utf8',
        timeout: 5000,
      });
    assert.equal(run({ REGISTRY_HOST: 'docker.io' }).status, 0);
    assert.equal(
      readFileSync(join(dir, 'argv'), 'utf8').trim(),
      'login docker.io --username fixture-user --password-stdin'
    );
    const missing = run({ REGISTRY_TOKEN: '' });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /token is required/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
