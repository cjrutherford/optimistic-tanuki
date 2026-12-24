import {
  AuthCommands,
  ProfileCommands,
  RoleCommands,
} from '@optimistic-tanuki/constants';
import {
  CreateProfileDto,
  LoginRequest,
  ProfileDto,
} from '@optimistic-tanuki/models';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  RoleInitBuilder,
  RoleInitService,
} from '@optimistic-tanuki/permission-lib';
import {
  catchError,
  firstValueFrom,
  TimeoutError,
  timeout,
  throwError,
} from 'rxjs';

type RpcClient = Pick<ClientProxy, 'send'> &
  Partial<Pick<ClientProxy, 'connect' | 'close'>>;

const AUTH_USER_ID_TIMEOUT_MS = 5000;
const PROFILE_GET_ALL_TIMEOUT_MS = 5000;
const RPC_CONNECTION_TIMEOUT_MS = 5000;

@Injectable()
export class LoginAccountBootstrapService {
  constructor(
    private readonly authClient: RpcClient,
    private readonly profileClient: RpcClient,
    private readonly permissionsClient: Pick<ClientProxy, 'send'>,
    private readonly roleInit: Pick<RoleInitService, 'processNow'>
  ) {}

  private readonly clientConnections = new Map<object, Promise<void>>();

  private async connectOnce(
    client: RpcClient,
    operation: string
  ): Promise<void> {
    if (typeof client.connect !== 'function') {
      return;
    }

    const timeoutMarker = Symbol('connection-timeout');
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    let connection: Promise<unknown>;

    try {
      connection = Promise.resolve(client.connect());
      connection.catch(() => undefined);
      await Promise.race([
        connection,
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(timeoutMarker),
            RPC_CONNECTION_TIMEOUT_MS
          );
        }),
      ]);
    } catch (error) {
      if (error === timeoutMarker) {
        throw new Error(`${operation} connection timed out`);
      }
      throw new Error(`${operation} connection failed`);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  private resetClient(client: RpcClient): void {
    try {
      client.close?.();
    } catch {
      // A failed reset must not replace the operation-specific safe error.
    }
  }

  private async connectWithRetry(
    client: RpcClient,
    operation: string
  ): Promise<void> {
    try {
      await this.connectOnce(client, operation);
      return;
    } catch {
      this.resetClient(client);
    }

    try {
      await this.connectOnce(client, operation);
    } catch (error) {
      this.resetClient(client);
      throw error;
    }
  }

  private async ensureConnection(
    client: RpcClient,
    operation: string
  ): Promise<void> {
    let connection = this.clientConnections.get(client);
    if (!connection) {
      connection = this.connectWithRetry(client, operation);
      this.clientConnections.set(client, connection);
      connection.catch(() => {
        if (this.clientConnections.get(client) === connection) {
          this.clientConnections.delete(client);
        }
      });
    }
    await connection;
  }

  private async sendWithConnectionAndTimeout<T>(
    client: RpcClient,
    pattern: object,
    payload: unknown,
    operation: string,
    timeoutMs: number
  ): Promise<T> {
    await this.ensureConnection(client, operation);

    return firstValueFrom(
      client.send(pattern, payload).pipe(
        timeout(timeoutMs),
        catchError((error: unknown) =>
          error instanceof TimeoutError
            ? throwError(() => new Error(`${operation} request timed out`))
            : throwError(() => error)
        )
      )
    ) as Promise<T>;
  }

  private async getProfiles(userId: string): Promise<ProfileDto[]> {
    return this.sendWithConnectionAndTimeout<ProfileDto[]>(
      this.profileClient,
      { cmd: ProfileCommands.GetAll },
      { where: { userId } },
      'Profile GetAll',
      PROFILE_GET_ALL_TIMEOUT_MS
    );
  }

  /**
   * The user's profile for an app scope, created on first use: seeded from the
   * global profile (name, avatar, bio) with the app's default roles. Idempotent
   * (the profile service dedupes per user and scope). Throws when the user has
   * no profile at all to seed from.
   */
  async ensureAppProfile(
    userId: string,
    appScope: string,
    fallbackName = ''
  ): Promise<ProfileDto> {
    const profiles = await this.getProfiles(userId);
    const globalProfile = profiles.find(
      (profile) => !profile.appScope || profile.appScope === 'global'
    );
    const seedProfile = globalProfile || profiles[0] || null;

    if (appScope === 'global') {
      if (!seedProfile) {
        throw new Error('No profile available for user');
      }
      return seedProfile;
    }

    const existing = profiles.find((profile) => profile.appScope === appScope);
    if (existing) {
      return existing;
    }
    if (!seedProfile) {
      throw new Error('No profile available for user');
    }

    const newProfile: CreateProfileDto & {
      appScope: string;
      copyPermissionsFromGlobalProfile?: boolean;
    } = {
      userId: seedProfile.userId,
      name: seedProfile.profileName || fallbackName,
      description: '',
      profilePic: seedProfile.avatarUrl || '',
      coverPic: '',
      bio: seedProfile.bio || '',
      location: '',
      occupation: '',
      interests: '',
      skills: '',
      appScope,
      copyPermissionsFromGlobalProfile: false,
    };

    const createdProfile = (await firstValueFrom(
      this.profileClient.send({ cmd: ProfileCommands.Create }, newProfile)
    )) as ProfileDto;

    await this.roleInit.processNow(
      new RoleInitBuilder()
        .setScopeName(appScope)
        .setProfile(createdProfile.id)
        .addDefaultProfileOwner(createdProfile.id, appScope)
        .addAppScopeDefaults()
        .addAssetOwnerPermissions()
        .build()
    );
    return createdProfile;
  }

  async login(data: LoginRequest, appScope?: string, appId?: string) {
    const normalizedRequest: LoginRequest = {
      ...data,
      email: data.email.trim().toLowerCase(),
    };
    const userIdResult: string | { userId?: string; id?: string } =
      await this.sendWithConnectionAndTimeout(
        this.authClient,
        { cmd: AuthCommands.UserIdFromEmail },
        { email: normalizedRequest.email },
        'Auth UserIdFromEmail',
        AUTH_USER_ID_TIMEOUT_MS
      );
    const userId =
      typeof userIdResult === 'string'
        ? userIdResult
        : userIdResult?.userId || userIdResult?.id;

    if (!userId) {
      throw new Error(
        `Unable to resolve userId for email=${normalizedRequest.email}`
      );
    }

    const normalizedAppScope = appScope?.trim();
    const effectiveAppScope =
      normalizedAppScope === 'owner-console'
        ? 'global'
        : normalizedAppScope || appId?.trim();
    if (!effectiveAppScope) {
      throw new Error('App scope required for login');
    }

    const profileToUse = await this.ensureAppProfile(
      userId,
      effectiveAppScope,
      normalizedRequest.email
    );

    if (appScope === 'owner-console') {
      const [ownerConsoleRoles, globalRoles] = await Promise.all([
        firstValueFrom(
          this.permissionsClient.send(
            { cmd: RoleCommands.GetUserRoles },
            { profileId: profileToUse.id, appScope: 'owner-console' }
          )
        ),
        firstValueFrom(
          this.permissionsClient.send(
            { cmd: RoleCommands.GetUserRoles },
            { profileId: profileToUse.id, appScope: 'global' }
          )
        ),
      ]);
      const roles = [
        ...((ownerConsoleRoles ?? []) as Array<{ role?: { name?: string } }>),
        ...((globalRoles ?? []) as Array<{ role?: { name?: string } }>),
      ];

      const allowedRoleNames = new Set([
        'owner_console_owner',
        'owner',
        'global_admin',
        'system_admin',
      ]);
      const hasOwnerConsoleAccess = roles.some((assignment) =>
        allowedRoleNames.has(assignment.role?.name || '')
      );

      const restricted =
        Array.isArray(ownerConsoleRoles) &&
        ownerConsoleRoles.some(
          (assignment) =>
            assignment?.appScope?.name === 'owner-console' &&
            assignment?.role?.name === 'owner_console_forum_reviewer' &&
            !assignment.targetId &&
            assignment.role.permissions?.some(
              (p: { name: string }) => p.name === 'forum.moderate'
            )
        );
      if (!hasOwnerConsoleAccess && !restricted) {
        // A 403, not a bare Error: the gateway passes HttpExceptions through,
        // so the console can tell "not an owner" from a failed sign-in.
        throw new ForbiddenException({
          statusCode: 403,
          code: 'OWNER_ACCESS_REQUIRED',
          message: 'This account is not authorized for Owner Console access.',
        });
      }

      const hasOwnerConsoleRole = (
        (ownerConsoleRoles ?? []) as Array<{ role?: { name?: string } }>
      ).some((assignment) => assignment.role?.name === 'owner_console_owner');
      if (hasOwnerConsoleAccess && !hasOwnerConsoleRole) {
        await this.roleInit.processNow(
          new RoleInitBuilder()
            .setScopeName('owner-console')
            .setProfile(profileToUse.id)
            .assignOwnerRole()
            .build()
        );
      }
    }

    return firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.Login },
        {
          ...normalizedRequest,
          profileId: profileToUse.id,
          ...(appId ? { appId } : {}),
        }
      )
    );
  }
}
