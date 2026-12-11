const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const repo = process.cwd();
const compiler = path.join(repo, '.runtime-artifacts/installer-gaps/admin-env');
fs.mkdirSync(path.dirname(compiler), { recursive: true });
execFileSync('go', ['build', '-o', compiler, './cmd/admin-env'], {
  cwd: path.join(repo, 'tools/admin-env-wizard'),
  stdio: 'inherit',
  timeout: 120000,
});
execFileSync(process.execPath, [path.join(__dirname, 'fresh-platform.cjs')], {
  cwd: repo,
  stdio: 'inherit',
  timeout: 600000,
  env: { ...process.env, SETUP_CONSOLE_COMPILER_PATH: compiler },
});
