import { verifySessionToken, sessionCookieOptions } from './session-policy';
import { isRollingSessionApp } from '@optimistic-tanuki/models';
import {
  CanActivate,
  SetMetadata,
  ForbiddenException,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ClientProxy } from '@nestjs/microservices';
import {
  AuthCommands,
  RoleCommands,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import { UserContext } from '@optimistic-tanuki/models';
import { firstValueFrom } from 'rxjs';
import { UserDetails } from '../decorators/user.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AppRegistry } from '@optimistic-tanuki/app-registry-backend';
import { GATEWAY_APP_REGISTRY } from '../controllers/registry/registry.tokens';

const REVIEW_ROUTE = Symbol('console forum review');
export const ConsoleReviewRoute = () => SetMetadata(REVIEW_ROUTE, true);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private authService: ClientProxy,
    private reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(ServiceTokens.PERMISSIONS_SERVICE)
    private readonly permissionsClient: ClientProxy,
    @Inject(GATEWAY_APP_REGISTRY) private readonly appRegistry: AppRegistry
  ) {}

  private async assertPrivilegedScopeAccess(
    appScope: unknown,
    profileId: string | undefined,
    context: ExecutionContext,
    user: UserDetails
  ): Promise<void> {
    const requestedScope = Array.isArray(appScope) ? appScope[0] : appScope;
    // A console session must still pass its console role gate when a caller
    // omits or changes the client-supplied scope header.
    const scope =
      user.appId === 'owner-console' && requestedScope !== 'global'
        ? 'owner-console'
        : requestedScope;
    if (scope !== 'owner-console' && scope !== 'global') {
      return;
    }

    if (!profileId) {
      throw new ForbiddenException(
        'A global owner profile is required for this app scope.'
      );
    }

    const roleScope = scope === 'owner-console' ? 'owner-console' : 'global';
    let roles: Array<{
      appScope?: { name: string };
      targetId?: string;
      role?: { name?: string; permissions?: Array<{ name: string }> };
    }>;

    try {
      roles = (await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetUserRoles },
          { profileId, appScope: roleScope }
        )
      )) as Array<{ role?: { name?: string } }>;
    } catch {
      throw new ForbiddenException(
        'Unable to verify privileged app scope access.'
      );
    }

    const allowedRoleNames = new Set(
      scope === 'owner-console'
        ? ['owner_console_owner', 'owner', 'global_admin', 'system_admin']
        : ['owner', 'global_admin', 'system_admin']
    );

    if (
      !roles?.some((assignment) =>
        allowedRoleNames.has(assignment.role?.name || '')
      )
    ) {
      if (
        appScope === 'owner-console' &&
        user.appId === 'owner-console' &&
        this.reflector.get<boolean>(REVIEW_ROUTE, context.getHandler()) ===
          true &&
        roles?.some(
          (a) =>
            a.appScope?.name === 'owner-console' &&
            a.role?.name === 'owner_console_forum_reviewer' &&
            !a.targetId &&
            a.role.permissions?.some((p) => p.name === 'forum.moderate')
        )
      ) {
        user.forumReviewerOnly = true;
        return;
      }
      throw new ForbiddenException(
        'This account is not authorized for Owner Console access.'
      );
    }
  }

  private async introspectToken(
    token: string,
    userId: string,
    appId?: string
  ): Promise<{
    isValid: boolean;
    emailVerified: boolean;
    sessionExpiresAt?: string;
  }> {
    const response = (await firstValueFrom(
      this.authService.send(
        { cmd: AuthCommands.Validate },
        { token, userId, appId, activity: true }
      )
    )) as {
      isValid?: boolean;
      emailVerified?: boolean;
      sessionExpiresAt?: string;
    };
    return {
      isValid: Boolean(response?.isValid),
      emailVerified: response?.emailVerified === true,
      sessionExpiresAt: response?.sessionExpiresAt,
    };
  }

  private registeredHostAppId(host: string | undefined): string | undefined {
    if (!host) return undefined;
    let normalizedHost: string;
    try {
      normalizedHost = new URL(`http://${host.trim()}`).host.toLowerCase();
    } catch {
      return undefined;
    }
    const matches = this.appRegistry.apps.filter((app) => {
      try {
        return [app.uiBaseUrl, app.apiBaseUrl].some(
          (baseUrl) => new URL(baseUrl).host.toLowerCase() === normalizedHost
        );
      } catch {
        return false;
      }
    });
    return matches.length === 1 ? matches[0].appId : undefined;
  }

  private requestAppId(request: {
    headers?: Record<string, string | undefined>;
  }): string | undefined {
    const origin = request.headers?.origin;
    const hostAppId = this.registeredHostAppId(request.headers?.host);
    if (!origin) return hostAppId;
    try {
      const normalized = new URL(origin).origin;
      const originAppId = this.appRegistry.apps.find((app) => {
        try {
          return new URL(app.uiBaseUrl).origin === normalized;
        } catch {
          return false;
        }
      })?.appId;
      // Origin is caller-controlled. When the gateway can identify the app
      // from its actual Host header, require both signals to identify it.
      if (hostAppId && hostAppId !== originAppId) return undefined;
      return originAppId;
    } catch {
      return undefined;
    }
  }

  async parseToken(token: string): Promise<UserDetails> {
    return await verifySessionToken<UserDetails>(this.jwt, token);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const cookieToken =
      typeof request.cookies?.ot_session === 'string'
        ? request.cookies.ot_session
        : '';
    const credential = bearerToken || cookieToken;

    // Try to attach user if token exists, even for public routes. Signature
    // verification alone is not sufficient here: a revoked session still
    // carries a structurally valid JWT. Optional identities must pass the same
    // authentication-service introspection as protected requests before they
    // can influence membership-aware responses.
    if (credential) {
      try {
        const user = await verifySessionToken<UserDetails>(
          this.jwt,
          credential
        );
        const origin = request.headers?.origin;
        const hostAppId = this.registeredHostAppId(request.headers?.host);
        const originAppId = this.requestAppId(request);
        const signedAppId =
          typeof (user as UserDetails & { appId?: unknown }).appId === 'string'
            ? (user as UserDetails & { appId: string }).appId
            : undefined;
        if (
          (origin && !originAppId) ||
          (origin &&
            !hostAppId &&
            (!signedAppId || signedAppId !== originAppId)) ||
          (signedAppId && originAppId && signedAppId !== originAppId) ||
          (signedAppId && hostAppId && signedAppId !== hostAppId)
        ) {
          throw new UnauthorizedException(
            'Session application scope does not match request origin.'
          );
        }
        const authentication = await this.introspectToken(
          credential,
          user.userId,
          signedAppId || originAppId
        );
        if (!authentication.isValid) {
          throw new UnauthorizedException(
            'Unauthorized: Token Invalid (Introspection failed).'
          );
        }

        const userContext: UserContext = {
          userId: user.userId,
          email: user.email,
          name: user.name,
          profileId: user.profileId,
          appId: signedAppId || originAppId,
          scopes: [],
          roles: [],
        };
        userContext.emailVerified = authentication.emailVerified;
        userContext.sessionExpiresAt = authentication.sessionExpiresAt;
        request.user = userContext;
        // The credential itself, whichever way it arrived.
        //
        // The browser signs in with a cookie rather than a bearer header, so a
        // route needing to act as the caller downstream, against the MCP
        // server for instance, cannot read one off the headers. Anything
        // taking a token from the request has to take it from here.
        request.credential = credential;
      } catch (e) {
        // A public endpoint remains anonymously accessible when an optional
        // credential is malformed, expired, revoked, or unavailable to the
        // introspection service. In that case request.user must stay empty so
        // downstream resolvers cannot treat the caller as a member.
        if (!isPublic) {
          if (e instanceof UnauthorizedException) {
            throw e;
          }
          throw new UnauthorizedException(
            'Unauthorized: Token Invalid or Expired.'
          );
        }
      }
    }

    if (isPublic) {
      if (
        request.user &&
        cookieToken &&
        credential === cookieToken &&
        isRollingSessionApp(request.user.appId)
      ) {
        const response = context.switchToHttp().getResponse?.();
        if (typeof response?.cookie === 'function')
          response.cookie(
            'ot_session',
            cookieToken,
            sessionCookieOptions(request.user.appId)
          );
      }
      return true;
    }

    if (!request.user) {
      if (!credential) {
        throw new UnauthorizedException(
          'Unauthorized: No session credential provided.'
        );
      }
      // If we reached here, auth header existed but parsing failed and caught above
      throw new UnauthorizedException('Unauthorized: Token Invalid.');
    }

    await this.assertPrivilegedScopeAccess(
      request.headers['x-ot-appscope'],
      request.user.profileId,
      context,
      request.user
    );

    if (
      cookieToken &&
      credential === cookieToken &&
      isRollingSessionApp(request.user.appId)
    ) {
      const response = context.switchToHttp().getResponse?.();
      if (typeof response?.cookie === 'function')
        response.cookie(
          'ot_session',
          cookieToken,
          sessionCookieOptions(request.user.appId)
        );
    }
    return true;
  }
}
