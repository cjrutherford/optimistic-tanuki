// The launcher must not expand a reviewed selection into every Compose service.
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { load } = require('js-yaml');

const root = resolve(process.argv[2]);
let config;
try {
  config = load(
    readFileSync(
      resolve(
        root,
        process.env.ADMIN_API_DEPLOYMENT_PATH ||
          'ops/deployments/production.yaml'
      ),
      'utf8'
    )
  );
} catch {
  // Parser diagnostics can contain values from the deployment file.
  throw new Error(
    'Cannot read the configured deployment. Review it with first-install.sh reconfigure.'
  );
}
const { targets, defaultTag } = config.environment || {};
if (
  !Array.isArray(targets) ||
  targets.length !== 1 ||
  targets[0] !== 'compose'
) {
  throw new Error(
    'Only a Docker Compose deployment can be started by this launcher.'
  );
}
const selected = (config.services || [])
  .filter((service) => service.enabled === true)
  .map((service) => service.serviceId);
if (
  !selected.length ||
  selected.some(
    (id) => typeof id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(id)
  )
) {
  throw new Error('Review the enabled service list before starting.');
}
// Older wizard versions recorded Owner Console only as an app route.
// Preserve the handoff unless the operator explicitly disabled its service.
if (
  config.apps?.some((app) => app.appId === 'owner-console') &&
  !config.services.some((service) => service.serviceId === 'owner-console')
) {
  selected.push('owner-console');
}
execFileSync(
  'docker',
  [
    'compose',
    '-f',
    resolve(root, 'docker-compose.yaml'),
    'up',
    '-d',
    '--no-recreate',
    ...selected,
  ],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PRODUCTION_IMAGE_TAG: defaultTag || 'latest' },
  }
);
