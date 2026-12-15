import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspaceResolverService } from '../app/workspace-context/workspace-resolver.service';
import {
  WORKSPACE_CONTEXT_KEY,
  WorkspaceContextRequirement,
} from '../decorators/workspace-context.decorator';
import { ClientProxy } from '@nestjs/microservices';
import { Inject } from '@nestjs/common';
import { CommunityCommands, ServiceTokens } from '@optimistic-tanuki/constants';
import { firstValueFrom } from 'rxjs';
import { HttpException } from '@nestjs/common';

@Injectable()
export class WorkspaceContextGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly resolver: WorkspaceResolverService,
    @Inject(ServiceTokens.SOCIAL_SERVICE)
    private readonly socialClient: ClientProxy
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement =
      this.reflector.getAllAndOverride<WorkspaceContextRequirement>(
        WORKSPACE_CONTEXT_KEY,
        [context.getHandler(), context.getClass()]
      );
    if (!requirement) return true;

    const request = context.switchToHttp().getRequest();
    const raw = request[requirement.source]?.[requirement.path];
    if (raw != null && typeof raw !== 'string')
      throw new BadRequestException('Invalid workspace selector');
    const slug = raw?.trim();
    if (!slug) {
      if (requirement.optional) return true;
      throw new BadRequestException('Workspace selector is required');
    }
    const appScopeHeader = request.headers['x-ot-appscope'];
    const callerScope = Array.isArray(appScopeHeader)
      ? appScopeHeader[0]
      : appScopeHeader;
    const appScope =
      callerScope === 'owner-console' && requirement.ownerConsoleScope
        ? requirement.ownerConsoleScope
        : callerScope;
    if (!appScope) throw new BadRequestException('App scope is required');

    const sourceId = requirement.resource
      ? (
          await firstValueFrom(
            this.socialClient.send(
              {
                cmd:
                  requirement.resource === 'member'
                    ? CommunityCommands.FIND_MEMBER
                    : CommunityCommands.FIND_INVITE,
              },
              { id: slug }
            )
          )
        )?.communityId
      : slug;
    if (!sourceId)
      throw new BadRequestException('Workspace resource was not found');
    const kinds =
      requirement.supportedKinds ??
      (requirement.kind ? [requirement.kind] : []);
    if (kinds.length === 0) {
      throw new BadRequestException('Workspace kind policy is required');
    }

    if (callerScope === 'owner-console' && requirement.ownerConsoleOwned) {
      request.workspaceContext = {
        ...(await this.resolver.resolveOwnedContext(
          request.user,
          kinds,
          sourceId,
          requirement.sourceService
        )),
        strict: true,
      };
      return true;
    }

    let resolved: Awaited<
      ReturnType<WorkspaceResolverService['resolveContext']>
    >;
    let lastError: unknown;
    for (const kind of kinds) {
      try {
        resolved = requirement.sourceService
          ? await this.resolver.resolveContextBySource(appScope, kind, {
              service: requirement.sourceService,
              sourceId,
            })
          : await this.resolver.resolveContext(appScope, kind, slug);
        lastError = undefined;
        break;
      } catch (error) {
        lastError = error;
        const status =
          error instanceof HttpException ? error.getStatus() : undefined;
        // A 403 is an authoritative scope/status denial and must not be
        // weakened by trying another kind. A 404 can mean this selector is
        // valid but belongs to another supported kind.
        if (status !== 404) {
          throw error;
        }
      }
    }
    if (lastError) throw lastError;
    request.workspaceContext = {
      ...resolved,
      strict: requirement.strict === true,
    };
    return true;
  }
}
