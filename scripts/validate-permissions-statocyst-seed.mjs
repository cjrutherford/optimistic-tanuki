#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const seed = readFileSync('scripts/seed-permissions-statocyst.sh', 'utf8');
const controller = readFileSync(
  'apps/gateway/src/controllers/statocyst/statocyst.controller.ts',
  'utf8'
);
const mainSeed = readFileSync('scripts/seed-permissions.sh', 'utf8');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

const expectedPermissions = [
  'statocyst.device.read',
  'statocyst.device.register',
  'statocyst.device.revoke',
  'statocyst.library.read',
  'statocyst.library.write',
  'statocyst.session.read',
];
const role = 'statocyst_user';

const guarded = [
  ...new Set(
    [...controller.matchAll(/RequirePermissions\('([^']+)'\)/g)].map(
      ([, permission]) => permission
    )
  ),
].sort();

assert.deepEqual(
  expectedPermissions,
  guarded,
  'seed permission catalog must match the permissions required by the statocyst gateway controller'
);

assert.ok(
  seed.includes(`('statocyst', 'Statocyst identity and library sync', true)`),
  'seed must create the statocyst app scope'
);
assert.ok(seed.includes(`'${role}'`), `seed must create ${role}`);

const rolePermissionBlock = seed.slice(
  seed.indexOf('INSERT INTO "role_permissions"')
);
for (const permission of expectedPermissions) {
  assert.equal(
    seed.split(`'${permission}'`).length - 1,
    2,
    `seed must declare ${permission} once and grant it to ${role} once`
  );
  assert.ok(
    rolePermissionBlock.includes(`'${permission}'`),
    `${role} must be granted ${permission}`
  );
}

// Idempotency: every INSERT must tolerate a re-run.
const inserts = seed.match(/INSERT INTO/g)?.length ?? 0;
const conflicts = seed.match(/ON CONFLICT/g)?.length ?? 0;
assert.equal(inserts, conflicts, 'every seed INSERT must carry ON CONFLICT');
assert.ok(seed.includes('set -euo pipefail'), 'seed must fail fast');

// The statocyst seed is deliberately separate from the shared seed.
assert.equal(
  /statocyst/i.test(mainSeed),
  false,
  'statocyst must not be seeded from scripts/seed-permissions.sh'
);

assert.equal(
  pkg.scripts['permissions:statocyst:seed'],
  'bash scripts/seed-permissions-statocyst.sh'
);
assert.equal(
  pkg.scripts['permissions:statocyst:validate'],
  'node scripts/validate-permissions-statocyst-seed.mjs'
);

console.log('Statocyst permission seed validation passed.');
