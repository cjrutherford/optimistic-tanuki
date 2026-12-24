import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

import { AuthCommands, RoleCommands } from '@optimistic-tanuki/constants';
import { AuthGuard, ConsoleReviewRoute } from './auth.guard';
import { Reflector } from '@nestjs/core';
import { of, throwError } from 'rxjs';
import { JwtService } from '@nestjs/jwt';

describe('AuthGuard', () => {
  let authGuard: AuthGuard;
  let reflector: Reflector;
  let jwtService: JwtService;
  let clientProxy: any;
  let permissionsClient: any;
  const appRegistry: any = {
    apps: [
      { appId: 'client-interface', uiBaseUrl: 'http://localhost:8080' },
      { appId: 'local-hub', uiBaseUrl: 'http://localhost:8081' },
      { appId: 'opportunity-compass', uiBaseUrl: 'http://localhost:8090' },
    ],
  };

  const mockUserDetails = {
    userId: '123450',
    email: 'test@example.com',
    name: 'Test User',
    iat: 1234567890,
    exp: 1234567890,
    profileId: 'aslkdjfla',
  };

  beforeEach(() => {
    reflector = new Reflector(); // Create a Reflector instance
    reflector.getAllAndOverride = jest.fn().mockReturnValue(false); // Default to non-public route
    clientProxy = {
      send: jest.fn().mockReturnValue(of({})),
    };
    permissionsClient = {
      send: jest.fn().mockReturnValue(of([])),
    };
    jwtService = {
      verifyAsync: jest.fn().mockResolvedValue(mockUserDetails),
      decode: jest.fn(), // Add decode mock if it's used elsewhere
    } as unknown as JwtService; // Cast to JwtService to satisfy type checking

    authGuard = new AuthGuard(
      clientProxy,
      reflector,
      jwtService,
      permissionsClient,
      appRegistry
    );
  });

  describe('canActivate', () => {
    it('allows anonymous access to a public route without a credential', async () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(true);
      const request: any = { headers: {} };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(request.user).toBeUndefined();
      expect(clientProxy.send).not.toHaveBeenCalled();
    });

    it('attaches an optional identity only after authentication introspection succeeds', async () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(true);
      clientProxy.send = jest.fn().mockReturnValue(
        of({
          isValid: true,
          emailVerified: true,
        })
      );
      const request: any = {
        headers: { authorization: 'Bearer optional-token' },
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(clientProxy.send).toHaveBeenCalledWith(
        { cmd: AuthCommands.Validate },
        {
          token: 'optional-token',
          userId: mockUserDetails.userId,
          appId: undefined,
          activity: true,
        }
      );
      expect(request.user).toEqual(
        expect.objectContaining({
          userId: mockUserDetails.userId,
          emailVerified: true,
        })
      );
    });

    it('treats a revoked optional credential as anonymous on a public route', async () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(true);
      clientProxy.send = jest.fn().mockReturnValue(
        of({
          isValid: false,
          emailVerified: false,
        })
      );
      const request: any = {
        headers: { authorization: 'Bearer revoked-token' },
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(clientProxy.send).toHaveBeenCalledWith(
        { cmd: AuthCommands.Validate },
        {
          token: 'revoked-token',
          userId: mockUserDetails.userId,
          appId: undefined,
          activity: true,
        }
      );
      expect(request.user).toBeUndefined();
    });

    it('authenticates a browser session from the HttpOnly session cookie', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {},
            cookies: { ot_session: 'cookie-token' },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(jwtService.verifyAsync).toHaveBeenCalledWith('cookie-token');
    });

    it('binds auth introspection to registered Origin and ignores a forged app-scope header', async () => {
      clientProxy.send = jest
        .fn()
        .mockReturnValue(of({ isValid: true, emailVerified: true }));
      const request: any = {
        headers: {
          authorization: 'Bearer valid-token',
          origin: 'http://localhost:8080',
          host: 'localhost:8080',
          'x-ot-appscope': 'local-hub',
        },
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;
      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(clientProxy.send).toHaveBeenCalledWith(
        { cmd: AuthCommands.Validate },
        {
          token: 'valid-token',
          userId: mockUserDetails.userId,
          appId: 'client-interface',
          activity: true,
        }
      );
      expect(request.user.appId).toBe('client-interface');
    });

    it('rejects an Origin that conflicts with the signed token app scope', async () => {
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
        ...mockUserDetails,
        appId: 'local-hub',
      });
      const request: any = {
        headers: {
          authorization: 'Bearer local-hub-token',
          origin: 'http://localhost:8080',
          host: 'localhost:8080',
        },
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrow(
        'Session application scope does not match request origin.'
      );
      expect(clientProxy.send).not.toHaveBeenCalled();
    });

    it('rejects a forged Origin that conflicts with the registered request Host', async () => {
      const request: any = {
        headers: {
          authorization: 'Bearer forged-origin-token',
          origin: 'http://localhost:8080',
          host: 'localhost:8081',
        },
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrow(
        'Session application scope does not match request origin.'
      );
      expect(clientProxy.send).not.toHaveBeenCalled();
    });

    it('does not trust forwarded host when resolving an application', async () => {
      const request: any = {
        headers: {
          authorization: 'Bearer forged-forwarded-host-token',
          origin: 'http://localhost:8080',
          host: 'gateway.internal',
          'x-forwarded-host': 'localhost:8080',
        },
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrow(
        'Session application scope does not match request origin.'
      );
      expect(clientProxy.send).not.toHaveBeenCalled();
    });

    it('should return true if the user is authenticated', async () => {
      // Mock ExecutionContext and Reflector to simulate an authenticated user
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue(mockUserDetails); // Ensure verifyAsync resolves

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token', // Simulate a valid token
            },
          }),
        }),
        getHandler: jest.fn(), // Mock getHandler
        getClass: jest.fn(), // Mock getClass
      } as unknown as jest.Mocked<ExecutionContext>;

      const canActivate = await authGuard.canActivate(context);
      expect(jwtService.verifyAsync).toHaveBeenCalledWith('valid-token');
      expect(clientProxy.send).toHaveBeenCalledWith(
        { cmd: AuthCommands.Validate },
        {
          token: 'valid-token',
          userId: mockUserDetails.userId,
          appId: undefined,
          activity: true,
        }
      );
      expect(canActivate).toBe(true); // Assuming your guard validates 'valid-token'
    });

    it('should throw UnauthorizedException if no authorization header is provided', async () => {
      // Mock ExecutionContext to simulate an unauthenticated user (no token)
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {}, // No authorization header
          }),
        }),
        getHandler: jest.fn(), // Mock getHandler
        getClass: jest.fn(), // Mock getClass
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrowError(
        UnauthorizedException
      );
    });

    it('should throw UnauthorizedException if authorization header is present but token is missing', async () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer', // No token after Bearer
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrowError(
        UnauthorizedException
      );
    });

    it('should throw UnauthorizedException for invalid token', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: false }));
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue(mockUserDetails); // Still resolves, but authService says invalid

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer invalid-token', // Simulate an invalid token
            },
          }),
        }),
        getHandler: jest.fn(), // Mock getHandler
        getClass: jest.fn(), // Mock getClass
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrowError(
        UnauthorizedException
      );
      expect(jwtService.verifyAsync).toHaveBeenCalledWith('invalid-token');
      expect(clientProxy.send).toHaveBeenCalledWith(
        { cmd: AuthCommands.Validate },
        {
          token: 'invalid-token',
          userId: mockUserDetails.userId,
          appId: undefined,
          activity: true,
        }
      );
    });

    it('should throw UnauthorizedException if jwtService.verifyAsync rejects', async () => {
      (jwtService.verifyAsync as jest.Mock).mockRejectedValue(
        new UnauthorizedException('Invalid JWT')
      );
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer malformed-token',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrowError(
        UnauthorizedException
      );
      expect(jwtService.verifyAsync).toHaveBeenCalledWith('malformed-token');
    });

    it('should throw UnauthorizedException if introspectToken returns a nullish value', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of(null));
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue(mockUserDetails);

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrowError(
        UnauthorizedException
      );
    });

    it('rejects a non-owner attempting to claim the owner-console scope', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      permissionsClient.send = jest.fn().mockReturnValue(of([]));
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token',
              'x-ot-appscope': 'owner-console',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrow(
        ForbiddenException
      );
      expect(permissionsClient.send).toHaveBeenCalledWith(
        { cmd: RoleCommands.GetUserRoles },
        { profileId: mockUserDetails.profileId, appScope: 'owner-console' }
      );
    });

    it('requires the restricted role, explicit permission and a marked console handler', async () => {
      class Routes {
        @ConsoleReviewRoute() review() {}
        other() {}
      }
      const assignment = {
        appScope: { name: 'owner-console' },
        role: {
          name: 'owner_console_forum_reviewer',
          permissions: [{ name: 'forum.moderate' }],
        },
      };
      clientProxy.send = jest.fn(() => of({ isValid: true }));
      permissionsClient.send = jest.fn(() => of([assignment]));
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
        ...mockUserDetails,
        appId: 'owner-console',
      });
      const request: any = {
        headers: {
          authorization: 'Bearer valid-token',
          'x-ot-appscope': 'owner-console',
        },
      };
      const context = (handler: () => void) =>
        ({
          switchToHttp: () => ({ getRequest: () => request }),
          getHandler: () => handler,
          getClass: () => Routes,
        } as unknown as ExecutionContext);
      await expect(
        authGuard.canActivate(context(Routes.prototype.other))
      ).rejects.toThrow(ForbiddenException);
      await expect(
        authGuard.canActivate(context(Routes.prototype.review))
      ).resolves.toBe(true);
      expect(request.user.forumReviewerOnly).toBe(true);
      for (const scope of [undefined, 'client-interface', 'global']) {
        request.headers['x-ot-appscope'] = scope;
        await expect(
          authGuard.canActivate(context(Routes.prototype.review))
        ).rejects.toThrow(ForbiddenException);
      }
      request.headers['x-ot-appscope'] = 'owner-console';
      assignment.role.permissions = [];
      await expect(
        authGuard.canActivate(context(Routes.prototype.review))
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows the owner-console role in the owner-console scope', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      permissionsClient.send = jest
        .fn()
        .mockReturnValue(of([{ role: { name: 'owner_console_owner' } }]));
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token',
              'x-ot-appscope': 'owner-console',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(permissionsClient.send).toHaveBeenCalledWith(
        { cmd: RoleCommands.GetUserRoles },
        { profileId: mockUserDetails.profileId, appScope: 'owner-console' }
      );
    });

    it('allows a global administrator to use the global scope', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      permissionsClient.send = jest
        .fn()
        .mockReturnValue(of([{ role: { name: 'global_admin' } }]));
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token',
              'x-ot-appscope': 'global',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
    });

    it('fails closed when privileged role lookup fails', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      permissionsClient.send = jest
        .fn()
        .mockReturnValue(
          throwError(() => new Error('permissions unavailable'))
        );
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token',
              'x-ot-appscope': 'owner-console',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('does not look up owner roles for ordinary app scopes', async () => {
      clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer valid-token',
              'x-ot-appscope': 'business-site',
            },
          }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as jest.Mocked<ExecutionContext>;

      await expect(authGuard.canActivate(context)).resolves.toBe(true);
      expect(permissionsClient.send).not.toHaveBeenCalled();
    });
  });

  it('authenticates a protected request from the HttpOnly session cookie', async () => {
    clientProxy.send = jest.fn().mockReturnValue(of({ isValid: true }));
    const request: {
      headers: Record<string, string>;
      cookies: Record<string, string>;
      user?: unknown;
    } = {
      headers: {},
      cookies: { ot_session: 'cookie-token' },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as jest.Mocked<ExecutionContext>;

    await expect(authGuard.canActivate(context)).resolves.toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith('cookie-token');
    expect(request.user).toEqual(expect.objectContaining({ userId: '123450' }));
  });
});
