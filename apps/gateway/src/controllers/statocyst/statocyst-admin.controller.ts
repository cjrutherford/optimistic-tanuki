import {
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { ServiceTokens, StatocystCommands } from '@optimistic-tanuki/constants';
import {
  StatocystAdminAccountDetailDto,
  StatocystAdminAccountListDto,
  StatocystDeviceDto,
} from '@optimistic-tanuki/statocyst-contracts';
import { AuthGuard } from '../../auth/auth.guard';
import { DirectoryOwnerScopeGuard } from '../directory/directory.controller';
import { mapStatocystError } from './statocyst-rpc-error';

/**
 * Owner-only Statocyst administration. Gated like the other owner-console
 * routes: AuthGuard checks the owner roles when `x-ot-appscope` is
 * `owner-console`, and DirectoryOwnerScopeGuard refuses any other scope.
 * No statocyst permission is involved.
 */
@ApiTags('statocyst')
@Controller('statocyst/admin')
@UseGuards(AuthGuard, DirectoryOwnerScopeGuard)
export class StatocystAdminController {
  constructor(
    @Inject(ServiceTokens.STATOCYST_SERVICE)
    private readonly statocyst: ClientProxy
  ) {}

  private async send<T>(pattern: string, payload: unknown): Promise<T> {
    return await firstValueFrom(
      this.statocyst
        .send<T>({ cmd: pattern }, payload)
        .pipe(catchError((error) => throwError(() => mapStatocystError(error))))
    );
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Search Statocyst accounts (owner only)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  async listAccounts(
    @Query('search') search?: string,
    @Query('page') page?: string
  ): Promise<StatocystAdminAccountListDto> {
    const parsed = Number.parseInt(page ?? '', 10);
    return await this.send(StatocystCommands.ADMIN_LIST_ACCOUNTS, {
      search,
      page: Number.isInteger(parsed) && parsed > 0 ? parsed : 1,
    });
  }

  @Get('accounts/:id')
  @ApiOperation({ summary: 'Account, devices and library summaries' })
  async getAccount(
    @Param('id', ParseUUIDPipe) id: string
  ): Promise<StatocystAdminAccountDetailDto> {
    return await this.send(StatocystCommands.ADMIN_GET_ACCOUNT, {
      accountId: id,
    });
  }

  @Delete('devices/:id')
  @ApiOperation({ summary: 'Revoke any account device' })
  async revokeDevice(
    @Param('id', ParseUUIDPipe) id: string
  ): Promise<StatocystDeviceDto> {
    return await this.send(StatocystCommands.ADMIN_REVOKE_DEVICE, {
      deviceId: id,
    });
  }
}
