import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  InternalServerErrorException,
  Put,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  AuthCommands,
  SanctuarySyncCommands,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import type {
  SanctuarySyncActor,
  SanctuarySyncWrite,
} from '@optimistic-tanuki/constants';
import { firstValueFrom } from 'rxjs';

@Controller('oauth/sanctuary')
export class SanctuarySyncController {
  constructor(
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly auth: ClientProxy,
    @Inject(ServiceTokens.SANCTUARY_SYNC_SERVICE)
    private readonly sync: ClientProxy
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  read(@Headers('authorization') authorization: string) {
    return this.exchange(authorization);
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  write(
    @Headers('authorization') authorization: string,
    @Body() write: SanctuarySyncWrite
  ) {
    if (!write || typeof write !== 'object') throw new BadRequestException();
    return this.exchange(authorization, write);
  }

  private async exchange(authorization: string, write?: SanctuarySyncWrite) {
    const token = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException();
    const actor = await firstValueFrom(
      this.auth.send<SanctuarySyncActor | null>(
        { cmd: AuthCommands.SanctuaryActor },
        { token }
      )
    );
    if (!actor?.userId) throw new UnauthorizedException();
    const result = await firstValueFrom(
      this.sync.send({ cmd: SanctuarySyncCommands.SNAPSHOT }, { actor, write })
    ).catch((error: unknown) => {
      const body =
        typeof error === 'object' && error !== null
          ? (error as { statusCode?: unknown; message?: unknown })
          : {};
      const message =
        typeof body.message === 'string'
          ? body.message
          : 'Sanctuary sync request failed';
      if (Number(body.statusCode) === 400)
        throw new BadRequestException(message);
      throw new InternalServerErrorException(message);
    });
    if (result?.conflict)
      throw new ConflictException('Sanctuary revision changed');
    return result;
  }
}
