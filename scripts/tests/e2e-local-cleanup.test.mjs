import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('a local E2E run removes its own stack without running machine-wide image cleanup', () => {
  const root = mkdtempSync(join(tmpdir(), 'ot-e2e-cleanup-'));
  const bin = join(root, 'bin');
  const scripts = join(root, 'scripts');
  mkdirSync(bin);
  mkdirSync(scripts);
  const log = join(root, 'commands.log');
  const executable = (path, content) =>
    writeFileSync(path, `#!/bin/sh\n${content}\n`, { mode: 0o755 });
  copyFileSync(
    new URL('../run-ci-e2e-locally.sh', import.meta.url),
    join(scripts, 'run.sh')
  );
  executable(
    join(bin, 'docker'),
    `
echo "docker $*" >> "$COMMAND_LOG"
case "$*" in
  *pull*) if [ "$INTERRUPT_PULL" = 1 ]; then exit 130; fi ;;
  *'config --format json'*) echo '{"services":{"authentication":{"image":"cached/authentication:test"}}}' ;;
esac`
  );
  executable(join(bin, 'pnpm'), 'exit 0');
  executable(
    join(bin, 'node'),
    `
case "$*" in
  *--services*) echo '["db","db-setup","authentication"]' ;;
  *--phases*) echo '[]' ;;
  *e2e-environment-manifest*) echo '{"stack":{"profile":"fin-commander"},"baseUrl":"http://127.0.0.1:8089"}' ;;
  *) exit 0 ;;
esac`
  );
  executable(
    join(scripts, 'docker-image-cleanup.sh'),
    'echo machine-wide-cleanup >> "$COMMAND_LOG"'
  );
  try {
    execFileSync('bash', [join(scripts, 'run.sh')], {
      cwd: root,
      timeout: 10_000,
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        COMMAND_LOG: log,
        E2E_TARGETS: 'fin-commander-e2e',
        E2E_IMAGE_SOURCE: 'auto',
        E2E_NX_ARGS: '',
      },
      stdio: 'pipe',
    });
    const commands = readFileSync(log, 'utf8');
    assert.match(
      commands,
      /--project-name ot-e2e-local-fin-commander-e2e--\d+.*down -v/
    );
    assert.doesNotMatch(
      commands,
      /machine-wide-cleanup|image prune|builder prune|image rm/
    );
    writeFileSync(log, '');
    execFileSync('bash', [join(scripts, 'run.sh')], {
      cwd: root,
      timeout: 10_000,
      stdio: 'pipe',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        COMMAND_LOG: log,
        E2E_TARGETS: 'fin-commander-e2e',
        E2E_IMAGE_SOURCE: 'local',
        E2E_NX_ARGS: '',
      },
    });
    const cached = readFileSync(log, 'utf8');
    assert.match(cached, /image inspect cached\/authentication:test/);
    assert.doesNotMatch(
      cached,
      /\bpull\b|machine-wide-cleanup|image prune|builder prune|image rm/
    );
    writeFileSync(log, '');
    assert.throws(
      () =>
        execFileSync('bash', [join(scripts, 'run.sh')], {
          cwd: root,
          timeout: 10_000,
          stdio: 'pipe',
          env: {
            ...process.env,
            PATH: `${bin}:${process.env.PATH}`,
            COMMAND_LOG: log,
            E2E_TARGETS: 'fin-commander-e2e',
            E2E_IMAGE_SOURCE: 'auto',
            E2E_NX_ARGS: '',
            INTERRUPT_PULL: '1',
          },
        }),
      (error) => error.status === 130
    );
    const cancelled = readFileSync(log, 'utf8');
    assert.doesNotMatch(cancelled, /up -d|machine-wide-cleanup/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
