// Run only against the dedicated Forge fixture, never an assumed host port.
const { execFileSync, spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const expectedProject = process.env.FORGE_FIXTURE_PROJECT || 'forge95-coverage';
const container = JSON.parse(
  execFileSync('docker', ['inspect', 'e2e_db_fow'], { encoding: 'utf8' })
)[0];
assert.equal(
  container.Config.Labels['com.docker.compose.project'],
  expectedProject,
  'Fixture Compose project mismatch'
);
assert.equal(container.Name, '/e2e_db_fow');
assert.equal(container.State.Running, true, 'Fixture database must be running');
const address =
  container.NetworkSettings.Networks[`${expectedProject}_default`]?.IPAddress;
assert.match(
  address || '',
  /^\d{1,3}(?:\.\d{1,3}){3}$/,
  'Dedicated fixture network address required'
);
const database = execFileSync(
  'docker',
  [
    'exec',
    'e2e_db_fow',
    'psql',
    '-U',
    'postgres',
    '-d',
    'ot_project_planning',
    '-X',
    '-At',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    'BEGIN READ ONLY; SELECT current_database(); COMMIT;',
  ],
  { encoding: 'utf8' }
);
assert.equal(database.trim(), 'BEGIN\not_project_planning\nCOMMIT');
console.log(
  `Verified ${expectedProject}/e2e_db_fow/ot_project_planning at private address ${address}`
);
const result = spawnSync(
  'timeout',
  [
    '120s',
    'pnpm',
    '--config.verify-deps-before-run=false',
    'nx',
    'run',
    'project-planning:typeorm:migration:run',
  ],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      POSTGRES_HOST: address,
      POSTGRES_PORT: '5432',
      POSTGRES_DB: 'ot_project_planning',
      NX_DAEMON: 'false',
      NX_ISOLATE_PLUGINS: 'false',
    },
  }
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
