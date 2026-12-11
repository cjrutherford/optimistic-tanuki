import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  statSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SetupService } from './setup.service';

describe('isolated first-install lifecycle', () => {
  const env = { ...process.env };
  const fetch = global.fetch;
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ot-first-install-'));
    process.env['SETUP_WORKSPACE_ROOT'] = root;
    process.env['ADMIN_API_DEPLOYMENT_PATH'] = join(
      root,
      'ops/deployments/production.yaml'
    );
    process.env['ADMIN_API_SECRETS_PATH'] = join(root, '.secrets');
    delete process.env['SETUP_CONSOLE_MODE'];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ id: 'unrelated-owner' }],
    });
  });
  afterEach(() => {
    process.env = { ...env };
    global.fetch = fetch;
    rmSync(root, { recursive: true, force: true });
  });
  it('makes saved secret files owner-only, including existing permissive files', async () => {
    writeFileSync(join(root, '.secrets'), 'FIXTURE=old\n', { mode: 0o664 });
    await new SetupService().saveSecrets({ FIXTURE: 'replacement' });
    expect(statSync(join(root, '.secrets')).mode & 0o777).toBe(0o600);
    await new SetupService().saveOperator(
      'Fixture',
      'fixture@example.invalid',
      'fixture-only'
    );
    expect(statSync(join(root, '.setup-operator.json')).mode & 0o777).toBe(
      0o600
    );
  });
  it('starts a fresh installation at step zero', async () => {
    expect(await new SetupService().getStatus()).toEqual(
      expect.objectContaining({ configured: false, wizardStep: 0 })
    );
  });
  it('does not activate this installation because an unrelated gateway is running', async () => {
    mkdirSync(join(root, 'ops/deployments'), { recursive: true });
    writeFileSync(
      join(root, 'ops/deployments/production.yaml'),
      'version: v1alpha1\nenvironment:\n  name: production\nwizard:\n  currentStep: 2\n'
    );
    writeFileSync(join(root, '.secrets'), 'FIXTURE=yes\n');
    expect(await new SetupService().getStatus()).toEqual(
      expect.objectContaining({ configured: false, wizardStep: 2 })
    );
    expect(existsSync(join(root, '.setup-complete'))).toBe(false);
  });
  it('keeps launcher PID and mode state out of shared global paths', () => {
    const source = readFileSync(
      join(__dirname, '../../../../scripts/first-install.sh'),
      'utf8'
    );
    expect(source).not.toContain('/tmp/setup-console.');
  });
});
