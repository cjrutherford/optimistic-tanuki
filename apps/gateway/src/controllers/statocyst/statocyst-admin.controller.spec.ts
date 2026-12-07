import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { of, throwError } from 'rxjs';
import { ForbiddenException } from '@nestjs/common';
import { StatocystCommands } from '@optimistic-tanuki/constants';
import { AuthGuard } from '../../auth/auth.guard';
import { PERMISSIONS_KEY } from '../../decorators/permissions.decorator';
import { DirectoryOwnerScopeGuard } from '../directory/directory.controller';
import { StatocystAdminController } from './statocyst-admin.controller';

describe('StatocystAdminController', () => {
  const send = jest.fn();
  const controller = new StatocystAdminController({ send } as never);
  beforeEach(() => send.mockReset());

  it('is gated by AuthGuard and the owner-console scope, with no statocyst permission', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, StatocystAdminController)
    ).toEqual([AuthGuard, DirectoryOwnerScopeGuard]);
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, StatocystAdminController)
    ).toBeUndefined();
  });

  it('refuses a non owner-console scope', () => {
    const ctx = (scope?: string) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ headers: { 'x-ot-appscope': scope } }),
        }),
      } as never);
    const guard = new DirectoryOwnerScopeGuard();
    expect(() => guard.canActivate(ctx('statocyst'))).toThrow(
      ForbiddenException
    );
    expect(guard.canActivate(ctx('owner-console'))).toBe(true);
  });

  it('passes search and a sanitized page to the service', async () => {
    send.mockReturnValue(of({ items: [] }));
    await controller.listAccounts('ann', '3');
    expect(send).toHaveBeenCalledWith(
      { cmd: StatocystCommands.ADMIN_LIST_ACCOUNTS },
      { search: 'ann', page: 3 }
    );
    await controller.listAccounts(undefined, '-4');
    expect(send).toHaveBeenLastCalledWith(
      { cmd: StatocystCommands.ADMIN_LIST_ACCOUNTS },
      { search: undefined, page: 1 }
    );
  });

  it('fetches an account by id', async () => {
    send.mockReturnValue(of({}));
    await controller.getAccount('11111111-1111-4111-8111-111111111111');
    expect(send).toHaveBeenCalledWith(
      { cmd: StatocystCommands.ADMIN_GET_ACCOUNT },
      { accountId: '11111111-1111-4111-8111-111111111111' }
    );
  });

  it('revokes a device and maps a 404', async () => {
    send.mockReturnValue(of({ revokedAt: 'x' }));
    await controller.revokeDevice('22222222-2222-4222-8222-222222222222');
    expect(send).toHaveBeenCalledWith(
      { cmd: StatocystCommands.ADMIN_REVOKE_DEVICE },
      { deviceId: '22222222-2222-4222-8222-222222222222' }
    );
    send.mockReturnValue(
      throwError(() => ({ statusCode: 404, message: 'Device not found' }))
    );
    await expect(
      controller.revokeDevice('22222222-2222-4222-8222-222222222222')
    ).rejects.toMatchObject({ status: 404 });
  });
});
