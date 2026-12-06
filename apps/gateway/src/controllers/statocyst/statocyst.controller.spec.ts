import 'reflect-metadata';
import { ExecutionContext } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { StatocystCommands } from '@optimistic-tanuki/constants';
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
  let controller: StatocystController;

  beforeEach(() => {
    client = { send: jest.fn() };
    controller = new StatocystController(client as never);
  });

  it('builds the actor from the verified token and passes the device header', async () => {
    client.send.mockReturnValue(of({ account: {}, device: null }));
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
    await controller.listLibraries(user, '2026-01-01T00:00:00.000Z');
    expect(client.send.mock.calls[0][1]).toMatchObject({
      since: '2026-01-01T00:00:00.000Z',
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

  it('declares a permission on every route', () => {
    const proto = StatocystController.prototype as unknown as Record<
      string,
      object
    >;
    for (const name of [
      'session',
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
