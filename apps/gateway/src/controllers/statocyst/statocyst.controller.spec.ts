import 'reflect-metadata';
import { ExecutionContext, InternalServerErrorException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { RoleCommands, StatocystCommands } from '@optimistic-tanuki/constants';
import { PERMISSIONS_KEY } from '../../decorators/permissions.decorator';
import { UserDetails } from '../../decorators/user.decorator';
import { StatocystController } from './statocyst.controller';
import { StatocystScopeGuard } from './statocyst-scope.guard';

interface SendMock {
  send: jest.Mock;
}

const user: UserDetails = {
  userId: 'user-1',
  email: 'a@example.com',
  name: 'Ann',
  profileId: 'profile-1',
  exp: 0,
  iat: 0,
};

describe('StatocystController', () => {
  let client: SendMock;
  let permissions: SendMock;
  let controller: StatocystController;

  beforeEach(() => {
    client = { send: jest.fn() };
    permissions = { send: jest.fn() };
    controller = new StatocystController(client as never, permissions as never);
  });

  it('builds the actor from the verified token and passes the device header', async () => {
    client.send.mockReturnValue(of({ account: {}, device: null }));
    permissions.send.mockReturnValue(of([{ role: { id: 'r' } }]));
    permissions.send.mockImplementation((p: { cmd: string }) =>
      of(
        p.cmd === RoleCommands.GetByName ? { id: 'r' } : [{ role: { id: 'r' } }]
      )
    );
    await controller.session(user, 'dev-key');
    expect(client.send).toHaveBeenCalledWith(
      { cmd: StatocystCommands.GET_OR_CREATE_ACCOUNT },
      {
        actor: {
          userId: 'user-1',
          email: 'a@example.com',
          name: 'Ann',
          profileId: 'profile-1',
        },
        deviceKey: 'dev-key',
      }
    );
  });

  it('forwards since on library list', async () => {
    client.send.mockReturnValue(of({ items: [], cursor: null }));
    await controller.listLibraries(user, '2026-01-01T00:00:00.000Z', 'phone');
    expect(client.send.mock.calls[0][1]).toMatchObject({
      since: '2026-01-01T00:00:00.000Z',
      deviceKey: 'phone',
    });
  });

  it('returns the current copy with a 409 on a version conflict', async () => {
    const current = { serverId: 's1', version: 3 };
    client.send.mockReturnValue(
      throwError(() => ({ statusCode: 409, message: 'conflict', current }))
    );
    await expect(
      controller.upsertLibrary(user, 's1', {
        kind: 'jellyfin',
        name: 'x',
        urls: [],
        baseVersion: 1,
      } as never)
    ).rejects.toMatchObject({
      status: 409,
      response: { statusCode: 409, current },
    });
  });

  it('maps 404 and 403 and hides unknown failures as 500', async () => {
    client.send.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'nope' }))
    );
    await expect(controller.listDevices(user)).rejects.toMatchObject({
      status: 404,
    });
    client.send.mockReturnValueOnce(
      throwError(() => ({ statusCode: 403, message: 'revoked' }))
    );
    await expect(controller.listDevices(user)).rejects.toMatchObject({
      status: 403,
    });
    client.send.mockReturnValueOnce(throwError(() => new Error('boom')));
    await expect(controller.listDevices(user)).rejects.toMatchObject({
      status: 500,
    });
  });

  it('requires a numeric baseVersion to delete', async () => {
    await expect(
      controller.deleteLibrary(user, 's1', undefined)
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      controller.deleteLibrary(user, 's1', 'abc')
    ).rejects.toMatchObject({ status: 400 });
    expect(client.send).not.toHaveBeenCalled();
    client.send.mockReturnValue(of({}));
    await controller.deleteLibrary(user, 's1', '4', 'dev');
    expect(client.send).toHaveBeenCalledWith(
      { cmd: StatocystCommands.DELETE_LIBRARY },
      expect.objectContaining({
        serverId: 's1',
        baseVersion: 4,
        deviceKey: 'dev',
      })
    );
  });

  describe('session role grant', () => {
    const role = { id: 'role-1', appScope: { id: 'scope-1' } };
    const wire = (existing: unknown[]) =>
      permissions.send.mockImplementation((p: { cmd: string }) =>
        of(
          p.cmd === RoleCommands.GetByName
            ? role
            : p.cmd === RoleCommands.GetUserRoles
            ? existing
            : {}
        )
      );
    const assigns = () =>
      permissions.send.mock.calls.filter(
        ([p]) => p.cmd === RoleCommands.Assign
      );

    beforeEach(() =>
      client.send.mockReturnValue(of({ account: {}, device: null }))
    );

    it('assigns statocyst_user once when the profile lacks it', async () => {
      wire([]);
      await controller.session(user);
      expect(assigns()).toHaveLength(1);
      expect(assigns()[0][1]).toEqual({
        roleId: 'role-1',
        profileId: 'profile-1',
        appScopeId: 'scope-1',
      });
    });

    it('does not assign again when already held', async () => {
      wire([{ role: { id: 'role-1' } }]);
      await controller.session(user);
      expect(assigns()).toHaveLength(0);
    });

    it('fails with 500 and logs when the assignment fails', async () => {
      const log = jest
        .spyOn(
          (controller as unknown as { logger: { error: () => void } }).logger,
          'error'
        )
        .mockImplementation();
      permissions.send.mockReturnValue(throwError(() => new Error('down')));
      await expect(controller.session(user)).rejects.toBeInstanceOf(
        InternalServerErrorException
      );
      expect(log).toHaveBeenCalled();
    });

    it('is reachable without a statocyst permission', () => {
      const proto = StatocystController.prototype as unknown as Record<
        string,
        object
      >;
      expect(
        Reflect.getMetadata(PERMISSIONS_KEY, proto['session'])
      ).toBeUndefined();
    });
  });

  it('declares a permission on every route', () => {
    const proto = StatocystController.prototype as unknown as Record<
      string,
      object
    >;
    for (const name of [
      'registerDevice',
      'listDevices',
      'revokeDevice',
      'listLibraries',
      'upsertLibrary',
      'deleteLibrary',
    ]) {
      const meta = Reflect.getMetadata(PERMISSIONS_KEY, proto[name]) as {
        permissions: string[];
      };
      expect(meta.permissions[0]).toMatch(/^statocyst\./);
    }
  });
});

describe('StatocystScopeGuard', () => {
  const ctx = (scope?: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'x-ot-appscope': scope } }),
      }),
    } as unknown as ExecutionContext);

  it('accepts only the statocyst scope', () => {
    const guard = new StatocystScopeGuard();
    expect(guard.canActivate(ctx('statocyst'))).toBe(true);
    expect(() => guard.canActivate(ctx('finance'))).toThrow();
    expect(() => guard.canActivate(ctx(undefined))).toThrow();
  });
});
