#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import yaml from 'js-yaml';
import { normalizeDeploymentInventory } from './lib/deployment-inventory-normalization.mjs';

const [, , overlayPathArg, imageTag] = process.argv;

if (!overlayPathArg || !imageTag) {
  console.error(
    'Usage: node scripts/update-k8s-overlay-images.mjs <overlay-kustomization-path> <image-tag>'
  );
  process.exit(1);
}

const repoRoot = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  '..'
);
const overlayPath = path.resolve(repoRoot, overlayPathArg);

const inventoryJson = process.env.DEPLOYMENT_INVENTORY_FILE
  ? fs.readFileSync(process.env.DEPLOYMENT_INVENTORY_FILE, 'utf8')
  : execFileSync('go', ['run', './cmd/deployment-inventory'], {
      cwd: path.join(repoRoot, 'tools/admin-env-wizard'),
      env: { ...process.env, GOCACHE: process.env.GOCACHE || '/tmp/go-build' },
      encoding: 'utf8',
    });

const inventory = normalizeDeploymentInventory(JSON.parse(inventoryJson));
if (!inventory.apps.length) throw new Error('Empty deployment inventory');
const names = new Set();
for (const { id, imageName } of inventory.apps) {
  if (typeof imageName !== 'string' || !imageName || /\s/.test(imageName)) {
    throw new Error('Invalid imageName for ' + (id || 'unnamed app'));
  }
  if (names.has(imageName))
    throw new Error('Duplicate imageName: ' + imageName);
  names.add(imageName);
}
const overlay = yaml.load(fs.readFileSync(overlayPath, 'utf8'));

overlay.images = inventory.apps
  .map((app) => ({
    name: app.imageName,
    newTag: imageTag,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

fs.writeFileSync(
  overlayPath,
  yaml.dump(overlay, { lineWidth: 120, noRefs: true })
);
console.log(
  `Updated ${path.relative(repoRoot, overlayPath)} with ${
    overlay.images.length
  } image overrides.`
);
