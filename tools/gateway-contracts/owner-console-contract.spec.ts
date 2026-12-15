import { Reflector } from '@nestjs/core';
import { of, from } from 'rxjs';
import { AppScopeCommands, RoleCommands } from '@optimistic-tanuki/constants';
import { RolesService } from '../../apps/permissions/src/app/roles.service';
import {
  ExecutionContext,
  ForbiddenException,
  Logger,
  RequestMethod,
} from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { OWNER_CONSOLE_MUTATION_MATRIX } from '../../apps/owner-console/src/app/owner-console-mutation-matrix.fixture';
import { AuthGuard } from '../../apps/gateway/src/auth/auth.guard';
import { WORKSPACE_CONTEXT_KEY } from '../../apps/gateway/src/decorators/workspace-context.decorator';
import { WorkspaceContextGuard } from '../../apps/gateway/src/guards/workspace-context.guard';
import { PermissionsGuard } from '../../apps/gateway/src/guards/permissions.guard';
import { PERMISSIONS_KEY } from '../../apps/gateway/src/decorators/permissions.decorator';
import { AppConfigController } from '../../apps/gateway/src/controllers/app-config/app-config.controller';
import { TrainerController } from '../../apps/gateway/src/controllers/trainer/trainer.controller';
import { CommunitiesController } from '../../apps/gateway/src/controllers/communities/communities.controller';
import { CommunityController } from '../../apps/gateway/src/controllers/social/community/community.controller';
import { StoreController } from '../../apps/gateway/src/controllers/store/store.controller';
import { ContactController } from '../../apps/gateway/src/controllers/blogging/contact.controller';
import { VideosController } from '../../apps/gateway/src/controllers/videos/videos.controller';
import { PrivacyController } from '../../apps/gateway/src/controllers/social/privacy/privacy.controller';
import { ForumController } from '../../apps/gateway/src/controllers/forum/forum.controller';
import { PermissionsController } from '../../apps/gateway/src/controllers/permissions/permissions.controller';

// Exercise the real guard and permission evaluator with an isolated role
// assignment. Transport, cache and repository are replaced for this contract.
async function check(
  handler: object,
  grant: string,
  reviewScope = 'local-hub'
) {
  const review =
    handler === PrivacyController.prototype.getOperatorReports ||
    handler === PrivacyController.prototype.updateOperatorReportStatus;
  const logger = {
    log: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  } as unknown as Logger;
  const roles = new RolesService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    logger
  );
  jest.spyOn(roles, 'getUserRoles').mockResolvedValue([
    {
      role: { name: 'owner_console_owner', permissions: [{ name: grant }] },
    } as never,
  ]);
  const permissions = {
    send: ({ cmd }: { cmd: string }, data: Record<string, string>) => {
      if (cmd === AppScopeCommands.GetByName)
        return of({ id: data.name, name: data.name });
      expect(cmd).toBe(RoleCommands.CheckPermission);
      expect(data.appScopeId).toBe(
        scoped ? 'workspace:trial' : review ? reviewScope : 'owner-console'
      );
      return from(
        roles.checkPermission(data.profileId, data.permission, data.appScopeId)
      );
    },
  };
  const guard = new PermissionsGuard(
    new Reflector(),
    permissions as never,
    logger,
    {
      getOrLoad: (...args: unknown[]) =>
        (args.at(-1) as () => Promise<boolean>)(),
    } as never,
    {
      send: () =>
        of([
          { id: 'operator', appScope: 'owner-console' },
          { id: 'reviewer', appScope: 'local-hub' },
        ]),
    } as never
  );
  const scoped = Reflect.getMetadata(WORKSPACE_CONTEXT_KEY, handler);
  if (scoped) {
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
    expect(guards).toContain(WorkspaceContextGuard);
    expect(guards.indexOf(WorkspaceContextGuard)).toBeLessThan(
      guards.indexOf(PermissionsGuard)
    );
  }
  const request = {
    workspaceContext:
      scoped && !scoped.ownerConsoleScope && !scoped.ownerConsoleOwned
        ? {
            workspace: {
              appScope: scoped.ownerConsoleScope ?? 'owner-console',
            },
            workspaceScope: 'workspace:trial',
            strict: true,
          }
        : undefined,
    headers: { 'x-ot-appscope': 'owner-console' },
    user: { userId: 'user', profileId: 'operator' },
    params: {},
    body: {},
    query: {
      reviewScope,
      workspaceSlug: 'north',
      slug: 'north',
      communityId: 'north',
    },
  };
  const context = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  if (scoped?.ownerConsoleOwned) {
    const resolveOwnedContext = jest.fn().mockResolvedValue({
      workspace: {
        appScope: scoped.sourceService ? 'local-hub' : 'business-site',
      },
      workspaceScope: 'workspace:trial',
    });
    await new WorkspaceContextGuard(
      new Reflector(),
      { resolveOwnedContext } as never,
      {} as never
    ).canActivate(context);
    expect(resolveOwnedContext).toHaveBeenCalledWith(
      request.user,
      scoped.supportedKinds ?? [scoped.kind],
      'north',
      scoped.sourceService
    );
  }
  if (scoped?.ownerConsoleScope) {
    const resolveContext = jest.fn().mockResolvedValue({
      workspace: { appScope: 'business-site' },
      workspaceScope: 'workspace:trial',
    });
    const resolver = new WorkspaceContextGuard(
      new Reflector(),
      { resolveContext } as never,
      {} as never
    );
    await resolver.canActivate(context);
    expect(resolveContext).toHaveBeenCalledWith(
      'business-site',
      'business-site',
      'north'
    );
  }
  return guard.canActivate(context);
}

describe('Owner Console gateway contracts', () => {
  it('requires a supported report target, a matching profile and a grant in that app', async () => {
    const handler = PrivacyController.prototype.getOperatorReports;
    await expect(check(handler, 'content.report.review')).resolves.toBe(true);
    await expect(check(handler, 'unrelated.read')).rejects.toThrow(
      ForbiddenException
    );
    for (const scope of ['owner-console', 'client-interface', ''])
      await expect(
        check(handler, 'content.report.review', scope)
      ).rejects.toThrow(ForbiddenException);
  });
  const handlers = new Map<string, object>();
  const classes = new Map<object, object>();
  for (const controller of [
    AppConfigController,
    TrainerController,
    CommunitiesController,
    CommunityController,
    StoreController,
    ContactController,
    VideosController,
    PrivacyController,
    ForumController,
    PermissionsController,
  ]) {
    for (const key of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = Object.getOwnPropertyDescriptor(
        controller.prototype,
        key
      )?.value;
      if (typeof handler !== 'function') continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler);
      if (method === undefined) continue;
      classes.set(handler, controller);
      handlers.set(
        (
          RequestMethod[method] +
          ' /api/' +
          Reflect.getMetadata(PATH_METADATA, controller) +
          '/' +
          Reflect.getMetadata(PATH_METADATA, handler)
        ).replace(/\/+$/, ''),
        handler
      );
    }
  }
  it.each([
    ...OWNER_CONSOLE_MUTATION_MATRIX,
    ...['leads', 'hai/leads'].flatMap((path) =>
      ['', '/:id'].map((suffix) => ({
        apiEndpoint: 'GET /api/contact/' + path + suffix,
        requiredPermission: 'contact-leads.read',
      }))
    ),
  ])(
    '$apiEndpoint requires $requiredPermission',
    async ({ apiEndpoint, requiredPermission }) => {
      const handler = handlers.get(apiEndpoint);
      expect(handler).toBeDefined();
      if (!handler) return;
      expect([
        ...(Reflect.getMetadata(GUARDS_METADATA, classes.get(handler)!) ?? []),
        ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []),
      ]).toEqual(expect.arrayContaining([AuthGuard, PermissionsGuard]));
      await expect(check(handler, requiredPermission)).resolves.toBe(true);
      await expect(check(handler, 'unrelated.read')).rejects.toBeInstanceOf(
        ForbiddenException
      );
      expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual({
        permissions: [requiredPermission],
      });
    }
  );
});
