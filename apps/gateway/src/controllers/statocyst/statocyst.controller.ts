import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpException,
  Inject,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import {
  RoleCommands,
  ServiceTokens,
  STATOCYST_APP_SCOPE,
  StatocystCommands,
} from '@optimistic-tanuki/constants';
import {
  RegisterDeviceDto,
  StatocystActor,
  StatocystDeviceDto,
  StatocystLibraryDto,
  StatocystLibraryListDto,
  StatocystSessionDto,
  UpsertLibraryDto,
} from '@optimistic-tanuki/statocyst-contracts';
import { AuthGuard } from '../../auth/auth.guard';
import { gatewayWriteLimit } from '../../app/throttler-config';
import { RequirePermissions } from '../../decorators/permissions.decorator';
import { User, UserDetails } from '../../decorators/user.decorator';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { StatocystScopeGuard } from './statocyst-scope.guard';

const STATOCYST_WRITE_THROTTLE = {
  long: {
    limit: gatewayWriteLimit('THROTTLE_STATOCYST_WRITE_LIMIT', 60, 1000, 5000),
    ttl: 60000,
  },
};

const DEVICE_HEADER = 'x-statocyst-device';
const DeviceHeaderDoc = () =>
  ApiHeader({
    name: DEVICE_HEADER,
    required: false,
    description:
      'Registered device key, used to attribute the call to a device',
  });

@ApiTags('statocyst')
@Controller('statocyst')
@UseGuards(AuthGuard, StatocystScopeGuard, PermissionsGuard)
export class StatocystController {
  constructor(
    @Inject(ServiceTokens.STATOCYST_SERVICE)
    private readonly statocyst: ClientProxy,
    @Inject(ServiceTokens.PERMISSIONS_SERVICE)
    private readonly permissionsClient: ClientProxy
  ) {}

  private readonly logger = new Logger(StatocystController.name);

  /**
   * Grants `statocyst_user` in the statocyst scope. Idempotent: an existing
   * assignment is success. Runs after the account is created, so a failure
   * leaves only an account the next /session call will retry the grant for.
   */
  private async ensureUserRole(profileId: string | null): Promise<void> {
    if (!profileId) {
      return;
    }
    try {
      const role = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetByName },
          { name: 'statocyst_user', appScope: STATOCYST_APP_SCOPE }
        )
      );
      if (!role) {
        throw new Error('role statocyst_user is not seeded');
      }
      const existing = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetUserRoles },
          { profileId, appScope: STATOCYST_APP_SCOPE }
        )
      );
      const assigned = Array.isArray(existing)
        ? existing.some(
            (a: { role?: { id?: string } }) => a.role?.id === role.id
          )
        : false;
      if (assigned) {
        return;
      }
      await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.Assign },
          {
            roleId: role.id,
            profileId,
            appScopeId: role.appScope?.id,
          }
        )
      );
    } catch (error) {
      this.logger.error(
        `Failed to grant statocyst_user to profile ${profileId}: ${error}`
      );
      throw new InternalServerErrorException(
        'Could not grant statocyst access'
      );
    }
  }

  /** The caller as the service sees them, taken only from the verified token. */
  private actor(user: UserDetails): StatocystActor {
    return {
      userId: user.userId,
      email: user.email,
      name: user.name ?? null,
      profileId: user.profileId ?? null,
    };
  }

  private mapError(error: unknown): never {
    if (error instanceof HttpException) {
      throw error;
    }
    const body =
      typeof error === 'object' && error !== null
        ? (error as {
            statusCode?: unknown;
            message?: unknown;
            current?: unknown;
          })
        : {};
    const message =
      typeof body.message === 'string'
        ? body.message
        : error instanceof Error
        ? error.message
        : 'Statocyst request failed';
    switch (Number(body.statusCode)) {
      case 400:
        throw new BadRequestException(message);
      case 403:
        throw new ForbiddenException(message);
      case 404:
        throw new NotFoundException(message);
      case 409:
        // The microservice filter drops extra fields, so the current copy the
        // client needs to merge is rebuilt here.
        throw new ConflictException({
          statusCode: 409,
          message,
          current: body.current ?? null,
        });
      default:
        throw new InternalServerErrorException(message);
    }
  }

  private async send<T>(pattern: string, payload: unknown): Promise<T> {
    return await firstValueFrom(
      this.statocyst
        .send<T>({ cmd: pattern }, payload)
        .pipe(catchError((error) => throwError(() => this.mapError(error))))
    );
  }

  // No @RequirePermissions: this is where the role is first granted, so it
  // must be reachable before the caller holds any statocyst permission.
  @Get('session')
  @ApiOperation({ summary: 'Get or create the caller account' })
  @DeviceHeaderDoc()
  async session(
    @User() user: UserDetails,
    @Headers(DEVICE_HEADER) deviceKey?: string
  ): Promise<StatocystSessionDto> {
    const session = await this.send<StatocystSessionDto>(
      StatocystCommands.GET_OR_CREATE_ACCOUNT,
      { actor: this.actor(user), deviceKey }
    );
    await this.ensureUserRole(user.profileId ?? null);
    return session;
  }

  @Post('devices')
  @RequirePermissions('statocyst.device.register')
  @Throttle(STATOCYST_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Register or refresh a device' })
  async registerDevice(
    @User() user: UserDetails,
    @Body() device: RegisterDeviceDto
  ): Promise<StatocystDeviceDto> {
    return await this.send(StatocystCommands.REGISTER_DEVICE, {
      actor: this.actor(user),
      device,
    });
  }

  @Get('devices')
  @RequirePermissions('statocyst.device.read')
  @ApiOperation({ summary: 'List the caller devices' })
  async listDevices(@User() user: UserDetails): Promise<StatocystDeviceDto[]> {
    return await this.send(StatocystCommands.LIST_DEVICES, {
      actor: this.actor(user),
    });
  }

  @Delete('devices/:id')
  @RequirePermissions('statocyst.device.revoke')
  @Throttle(STATOCYST_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Revoke a device' })
  async revokeDevice(
    @User() user: UserDetails,
    @Param('id', new ParseUUIDPipe()) id: string
  ): Promise<StatocystDeviceDto> {
    return await this.send(StatocystCommands.REVOKE_DEVICE, {
      actor: this.actor(user),
      deviceId: id,
    });
  }

  @Get('libraries')
  @RequirePermissions('statocyst.library.read')
  @ApiOperation({ summary: 'List libraries changed since a cursor' })
  @ApiQuery({
    name: 'since',
    required: false,
    description: 'Cursor from a previous sync',
  })
  async listLibraries(
    @User() user: UserDetails,
    @Query('since') since?: string
  ): Promise<StatocystLibraryListDto> {
    return await this.send(StatocystCommands.LIST_LIBRARIES, {
      actor: this.actor(user),
      since,
    });
  }

  @Put('libraries/:serverId')
  @RequirePermissions('statocyst.library.write')
  @Throttle(STATOCYST_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Create or update a library (baseVersion guarded)' })
  @DeviceHeaderDoc()
  async upsertLibrary(
    @User() user: UserDetails,
    @Param('serverId') serverId: string,
    @Body() library: UpsertLibraryDto,
    @Headers(DEVICE_HEADER) deviceKey?: string
  ): Promise<StatocystLibraryDto> {
    return await this.send(StatocystCommands.UPSERT_LIBRARY, {
      actor: this.actor(user),
      serverId,
      library,
      deviceKey,
    });
  }

  @Delete('libraries/:serverId')
  @RequirePermissions('statocyst.library.write')
  @Throttle(STATOCYST_WRITE_THROTTLE)
  @ApiOperation({
    summary: 'Delete a library (tombstone, baseVersion guarded)',
  })
  @ApiQuery({
    name: 'baseVersion',
    required: true,
    description: 'Version the caller last saw',
  })
  @DeviceHeaderDoc()
  async deleteLibrary(
    @User() user: UserDetails,
    @Param('serverId') serverId: string,
    @Query('baseVersion') baseVersion?: string,
    @Headers(DEVICE_HEADER) deviceKey?: string
  ): Promise<StatocystLibraryDto> {
    if (baseVersion === undefined || !/^\d+$/.test(baseVersion)) {
      throw new BadRequestException(
        'baseVersion query parameter must be a non-negative integer'
      );
    }
    return await this.send(StatocystCommands.DELETE_LIBRARY, {
      actor: this.actor(user),
      serverId,
      baseVersion: Number(baseVersion),
      deviceKey,
    });
  }
}
