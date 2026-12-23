import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

const inventory = {
  ACCOUNT_DELETION_BROWSER_ORIGINS: JSON.stringify({
    'client-interface': ['https://client.example.org'],
    'local-hub': ['https://town.example.org'],
    forgeofwill: ['https://forge.example.org'],
  }),
  ACCOUNT_DELETION_GATEWAY_ORIGINS: '["http://gateway:3000"]',
  ACCOUNT_DELETION_OWNER_REPLICAS:
    '{"profile":[{"host":"profile","port":3002}]}',
  ACCOUNT_DELETION_LOG_INVENTORY: '{"scope":"test-only"}',
};

function config(values) {
  const { services } = JSON.parse(
    execFileSync(
      'docker',
      [
        'compose',
        '--env-file',
        '/dev/null',
        '-f',
        'docker-compose.yaml',
        'config',
        '--format',
        'json',
      ],
      {
        cwd: new URL('../../', import.meta.url),
        env: { PATH: process.env.PATH, HOME: process.env.HOME, ...values },
        stdio: ['ignore', 'pipe', 'ignore'],
      }
    )
  );
  return services;
}

test('unset lifecycle inventories remain absent instead of invalid empty JSON', () => {
  const { authentication } = config({});
  for (const key of Object.keys(inventory)) {
    assert.equal(authentication.environment[key] ?? null, null);
  }
});

test('only Authentication receives the operator inventories verbatim', () => {
  for (const [name, service] of Object.entries(config(inventory))) {
    for (const [key, value] of Object.entries(inventory)) {
      assert.equal(
        service.environment?.[key],
        name === 'authentication' ? value : undefined
      );
    }
  }
});
