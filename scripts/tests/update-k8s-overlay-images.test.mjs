import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const root = fileURLToPath(new URL('../../', import.meta.url));
const updater = path.join(root, 'scripts/update-k8s-overlay-images.mjs');
const template = path.join(root, 'k8s/overlays/staging/kustomization.yaml');

function trial(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-stage-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'kustomization.yaml');
  const inventory = path.join(dir, 'inventory.json');
  fs.copyFileSync(template, file);
  return {
    file,
    update(apps, tag = 'sha-123abcd') {
      fs.writeFileSync(inventory, JSON.stringify({ apps }));
      execFileSync(process.execPath, [updater, file, tag], {
        env: { ...process.env, DEPLOYMENT_INVENTORY_FILE: inventory },
        stdio: 'pipe',
      });
      return yaml.load(fs.readFileSync(file, 'utf8'));
    },
  };
}

test('Go catalog pins each published deployment image and preserves staging isolation on rollback', (t) => {
  const { file, update } = trial(t);
  const input = process.env.DEPLOYMENT_INVENTORY_FILE
    ? fs.readFileSync(process.env.DEPLOYMENT_INVENTORY_FILE, 'utf8')
    : execFileSync('go', ['run', './cmd/deployment-inventory'], {
        cwd: path.join(root, 'tools/admin-env-wizard'),
        encoding: 'utf8',
      });
  const { apps } = JSON.parse(input);
  const names = apps.map((app) => app.imageName).sort();
  assert.ok(
    names.includes('ghcr.io/cjrutherford/optimistic_tanuki_compliance-audit')
  );
  assert.ok(
    names.includes('ghcr.io/cjrutherford/optimistic_tanuki_sanctuary-sync')
  );
  const { images, ...base } = yaml.load(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(images.map((i) => i.name).sort(), names);
  for (const tag of ['sha-123abcd', 'sha-123abcd', 'sha-7654321']) {
    const { images: updated, ...other } = update(apps, tag);
    assert.deepEqual(other, base);
    assert.deepEqual(updated.map((i) => i.name).sort(), names);
    assert.ok(updated.every((i) => i.newTag === tag));
  }
});

test('empty, missing, malformed and duplicate names leave the overlay untouched', (t) => {
  const { file, update } = trial(t);
  const original = fs.readFileSync(file, 'utf8');
  for (const apps of [
    [],
    [{}],
    [{ imageName: ' ' }],
    [{ imageName: 'x' }, { imageName: 'x' }],
  ]) {
    assert.throws(() => update(apps), /deployment inventory|imageName/);
    assert.equal(fs.readFileSync(file, 'utf8'), original);
  }
  assert.deepEqual(update([{ ImageName: 'legacy' }]).images, [
    { name: 'legacy', newTag: 'sha-123abcd' },
  ]);
});
