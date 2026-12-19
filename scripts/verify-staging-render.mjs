// Verify the rendered resources before committing a new staging tag.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import yaml from 'js-yaml';
import { normalizeDeploymentInventory } from './lib/deployment-inventory-normalization.mjs';

const tag = process.argv[2];
assert.match(tag, /^sha-[0-9a-f]{7,40}$/);
const { apps } = normalizeDeploymentInventory(
  JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_INVENTORY_FILE, 'utf8'))
);
const expected = new Set(apps.map((app) => app.imageName));
assert.ok(expected.size > 0 && expected.size === apps.length);
const seen = new Set();
const docs = yaml.loadAll(fs.readFileSync(0, 'utf8')).filter(Boolean);
for (const resource of docs) {
  const id = resource.kind + '/' + resource.metadata.name;
  assert.equal(resource.metadata.namespace, 'optimistic-tanuki-staging', id);
  assert.notEqual(resource.kind, 'Ingress', id);
  if (resource.kind === 'Service') {
    assert.equal(resource.spec.type ?? 'ClusterIP', 'ClusterIP', id);
    assert.ok(!resource.spec.externalIPs?.length, id);
  }
  const spec = resource.spec?.template?.spec;
  for (const { image } of [
    ...(spec?.containers ?? []),
    ...(spec?.initContainers ?? []),
  ]) {
    const name = image.split(':')[0];
    if (
      !expected.has(name) &&
      !name.startsWith('ghcr.io/cjrutherford/optimistic_tanuki_')
    )
      continue;
    assert.ok(expected.has(name), 'Unknown application image in ' + id);
    assert.equal(image, name + ':' + tag, id);
    seen.add(name);
  }
}
assert.deepEqual(seen, expected);
console.log(
  'Verified ' +
    seen.size +
    ' staging images on ' +
    tag +
    ' with internal services only.'
);
