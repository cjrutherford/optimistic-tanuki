import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadAuthConfig } from '../lib/pull-images.mjs';

function withDockerConfig(auths, run) {
  const dir = mkdtempSync(join(tmpdir(), 'pull-auth-'));
  const previous = process.env.DOCKER_CONFIG;
  try {
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ auths }));
    process.env.DOCKER_CONFIG = dir;
    run();
  } finally {
    if (previous === undefined) delete process.env.DOCKER_CONFIG;
    else process.env.DOCKER_CONFIG = previous;
    rmSync(dir, { recursive: true, force: true });
  }
}

const credential = (user) => ({
  auth: Buffer.from(user + ':secret').toString('base64'),
});

test('GHCR images use the ghcr.io credential', () => {
  withDockerConfig(
    {
      'ghcr.io': credential('ghcr-user'),
      'https://index.docker.io/v1/': credential('hub-user'),
    },
    () => {
      const auth = loadAuthConfig('ghcr.io/cjrutherford/optimistic_tanuki_app');
      assert.equal(auth.username, 'ghcr-user');
      assert.equal(auth.serveraddress, 'ghcr.io');
    }
  );
});

test('a docker.io rollback reference still finds the Docker Hub credential', () => {
  withDockerConfig(
    { 'https://index.docker.io/v1/': credential('hub-user') },
    () => {
      for (const repo of [
        'docker.io/cjrutherford/optimistic_tanuki_app',
        'cjrutherford/optimistic_tanuki_app',
      ]) {
        assert.equal(loadAuthConfig(repo).username, 'hub-user');
      }
    }
  );
});

test('a registry without a stored credential pulls anonymously', () => {
  withDockerConfig(
    { 'https://index.docker.io/v1/': credential('hub-user') },
    () => {
      assert.equal(
        loadAuthConfig('ghcr.io/cjrutherford/optimistic_tanuki_app'),
        null
      );
    }
  );
});
