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
        `read -r token\n[ "$token" = "fixture-token" ] || exit 20\nn=$(cat "$STATE" 2>/dev/null || echo 0)\nn=$((n+1))\necho "$n" > "$STATE"\n[ "$n" -gt "$FAILURES" ]\n`
      );
      const result = spawnSync(
        'bash',
        [resolve('scripts/ci-docker-login.sh')],
        {
          env: {
            ...process.env,
            PATH: dir + ':' + process.env.PATH,
            STATE: join(dir, 'state'),
            FAILURES: String(failures),
            DOCKERHUB_USERNAME: 'fixture-user',
            DOCKERHUB_TOKEN: 'fixture-token',
          },
          encoding: 'utf8',
          timeout: 5000,
        }
      );
      assert.equal(result.status, expected, result.stderr);
      assert.equal(Number(readFileSync(join(dir, 'state'), 'utf8')), attempts);
      assert.ok(!(result.stdout + result.stderr).includes('fixture-token'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
