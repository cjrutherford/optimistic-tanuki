import { ConfigService } from '@nestjs/config';
import { of } from 'rxjs';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BootstrapService } from './bootstrap.service';

describe('first operator readiness', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'owner-readiness-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const build = (root: string) => {
    const auth = {
      send: jest
        .fn()
        .mockReturnValue(of({ created: true, user: { id: 'user-1' } })),
    };
    const profile = { send: jest.fn().mockReturnValue(of([])) };
    const permissions = { send: jest.fn().mockReturnValue(of(null)) };
    const roleInit = { processNow: jest.fn().mockResolvedValue(undefined) };
    const config = {
      get: (key: string) =>
        key === 'admin-api.workspaceRoot' ? root : undefined,
    } as ConfigService;
    const service = new (BootstrapService as any)(
      config,
      auth,
      profile,
      roleInit,
      permissions
    ) as BootstrapService;
    return { service, auth, profile, permissions, roleInit };
  };
  it('rejects activation without an operator and leaves no completion marker', async () => {
    const { service } = build(root);
    await expect(service.completeSetup()).rejects.toThrow(
      'authorized operator'
    );
    expect(existsSync(join(root, '.setup-complete'))).toBe(false);
  });
  it('checks seeded role definitions before creating an account', async () => {
    const { service, auth } = build(root);
    await expect(
      service.createOwner(
        'Fixture Operator',
        'fixture@example.invalid',
        'fixture-only'
      )
    ).rejects.toThrow('permissions');
    expect(auth.send).not.toHaveBeenCalled();
  });
  it('does not accept an operator whose role assignment silently failed', async () => {
    const { service, profile, permissions } = build(root);
    profile.send.mockReturnValue(
      of([{ id: 'profile-1', userId: 'user-1', appScope: 'global' }])
    );
    permissions.send.mockImplementation((pattern: { cmd: string }) =>
      of(pattern.cmd === 'GetByName:Role' ? { id: 'role-1' } : [])
    );
    await expect(
      service.createOwner(
        'Fixture Operator',
        'fixture@example.invalid',
        'fixture-only'
      )
    ).rejects.toThrow('permissions');
    expect(existsSync(join(root, '.setup-complete'))).toBe(false);
  });
});
