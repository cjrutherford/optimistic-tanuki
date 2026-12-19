#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import yaml from 'js-yaml';
import { validateGeneratedWorkspace } from './lib/deployment-workspace-validation.mjs';
import {
  normalizeDeploymentInventory,
  validateComposeImageNames,
  validateDockerWorkflowMatrix,
} from './lib/deployment-inventory-validation.mjs';

const repoRoot = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  '..'
);
const inventoryJson = process.env.DEPLOYMENT_INVENTORY_FILE
  ? fs.readFileSync(process.env.DEPLOYMENT_INVENTORY_FILE, 'utf8')
  : execFileSync('go', ['run', './cmd/deployment-inventory'], {
      cwd: path.join(repoRoot, 'tools/admin-env-wizard'),
      env: { ...process.env, GOCACHE: process.env.GOCACHE || '/tmp/go-build' },
      encoding: 'utf8',
    });

const inventory = normalizeDeploymentInventory(JSON.parse(inventoryJson));
const workspaceDir = process.env.DEPLOYMENT_WORKSPACE_DIR;
const expectedApps = inventory.apps
  .map((app) => app.buildAppId || app.id)
  .sort();

function readYaml(filePath) {
  return yaml.load(fs.readFileSync(filePath, 'utf8'));
}

function compareList(label, expected, actual) {
  const missing = expected.filter((item) => !actual.includes(item));
  const extra = actual.filter((item) => !expected.includes(item));

  if (missing.length === 0 && extra.length === 0) {
    return [];
  }

  const errors = [];
  if (missing.length > 0) {
    errors.push(`${label} missing: ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    errors.push(`${label} unexpected: ${extra.join(', ')}`);
  }
  return errors;
}

function compareRequiredList(label, expected, actual) {
  const missing = expected.filter((item) => !actual.includes(item));
  if (missing.length === 0) {
    return [];
  }
  return [`${label} missing: ${missing.join(', ')}`];
}

function parseSpaceLoopScript(script) {
  const match = script.match(/for service in\s+(.+?)\s*;\s*do\b/);
  if (!match) {
    throw new Error(`Unable to parse service loop from script: ${script}`);
  }
  return match[1].trim().split(/\s+/);
}

function parseNxProjectsScript(script) {
  const match = script.match(/--projects=([^\s]+)/);
  if (!match) {
    throw new Error(`Unable to parse --projects list from script: ${script}`);
  }
  return match[1].split(',');
}

const ciCd = readYaml(path.join(repoRoot, '.github/workflows/ci-cd.yml'));

const baseKustomization = readYaml(
  path.join(repoRoot, 'k8s/base/kustomization.yaml')
);
const expectedResources = inventory.apps
  .map((app) => app.k8sManifestPath.replace(/^k8s\/base\//, ''))
  .sort();
const actualResources = (baseKustomization.resources || [])
  .filter(
    (resource) =>
      resource !== 'ingress.yaml' &&
      resource !== 'tailscale-ingress.yaml' &&
      resource !== 'services/video-processing-data-pvc.yaml' &&
      // Infrastructure, not an app image the inventory deploys.
      resource !== 'clamav.yaml' &&
      resource !== 'observability'
  )
  .sort();

const overlayFiles = [
  path.join(repoRoot, 'k8s/overlays/staging/kustomization.yaml'),
  path.join(repoRoot, 'k8s/overlays/production/kustomization.yaml'),
];
const expectedImageNames = inventory.apps.map((app) => app.imageName).sort();

const errors = [
  ...validateDockerWorkflowMatrix(
    'ci-cd image check',
    ciCd,
    'plan',
    'image_check',
    expectedApps
  ),
  ...validateDockerWorkflowMatrix(
    'ci-cd image publish',
    ciCd,
    'plan',
    'publish_images',
    expectedApps
  ),
  ...compareList(
    'base kustomization resources',
    expectedResources,
    actualResources
  ),
];

const packageJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')
);
const composeContent = fs.readFileSync(
  path.join(repoRoot, 'docker-compose.yaml'),
  'utf8'
);
// Compose images take their registry from IMAGE_REGISTRY so a rollback to a
// tag that only exists on Docker Hub works; the default must be GHCR.
const composeImageMatches = [
  ...composeContent.matchAll(
    /image:\s*\$\{IMAGE_REGISTRY:-(ghcr\.io\/cjrutherford)\}\/(optimistic_tanuki_[^:\s]+)(?::([^\s]+))?/g
  ),
].map(([raw, registry, name, tag]) => [raw, registry + '/' + name, tag]);
const composeImageNames = composeImageMatches.map((match) => match[1]);
const invalidComposeImageTags = composeImageMatches
  .filter(([_, image, tag]) => {
    const expected =
      image === 'ghcr.io/cjrutherford/optimistic_tanuki_gateway'
        ? '${GATEWAY_IMAGE_TAG:-${PRODUCTION_IMAGE_TAG:-latest}}'
        : '${PRODUCTION_IMAGE_TAG:-latest}';
    return tag !== expected;
  })
  .map((match) =>
    match[2]
      ? `${match[1]} uses unexpected tag "${match[2]}"`
      : `${match[1]} is missing a tag`
  );
const uniqueComposeImageNames = [...new Set(composeImageNames)].sort();
const expectedComposeImageNames = [...expectedImageNames];
const expectedComposeServices = inventory.apps
  .map((app) => app.composeServiceName || app.id)
  .sort();

errors.push(
  ...validateComposeImageNames(
    expectedComposeImageNames,
    uniqueComposeImageNames
  )
);
errors.push(...invalidComposeImageTags);

errors.push(
  ...compareRequiredList(
    'package.json docker:build:slow services',
    expectedComposeServices,
    parseSpaceLoopScript(packageJson.scripts['docker:build:slow']).sort()
  )
);

for (const scriptName of [
  'build:dev',
  'build:docker:dev',
  'build',
  'watch:build',
  'watch:docker:dev',
]) {
  errors.push(
    ...compareRequiredList(
      `package.json ${scriptName} projects`,
      expectedApps,
      parseNxProjectsScript(packageJson.scripts[scriptName]).sort()
    )
  );
}

for (const overlayFile of overlayFiles) {
  const overlay = readYaml(overlayFile);
  const actualImageNames = (overlay.images || [])
    .map((image) => image.name)
    .sort();
  errors.push(
    ...compareList(
      `${path.relative(repoRoot, overlayFile)} image overrides`,
      expectedImageNames,
      actualImageNames
    )
  );
}

if (workspaceDir) {
  errors.push(
    ...validateGeneratedWorkspace({
      workspaceDir: path.resolve(workspaceDir),
      inventory,
    })
  );
}

if (errors.length > 0) {
  console.error('Deployment inventory validation failed:');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log(
  `Deployment inventory validation passed for ${expectedApps.length} apps.`
);
