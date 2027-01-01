import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  Put,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  AuthCommands,
  ServiceTokens,
  StatocystCommands,
} from '@optimistic-tanuki/constants';
import type {
  MusicState,
  PlaylistSnapshot,
  StatocystActor,
} from '@optimistic-tanuki/statocyst-contracts';
import { firstValueFrom } from 'rxjs';
import { mapStatocystError } from './statocyst-rpc-error';

@Controller('oauth/playlists')
export class PlaylistController {
  constructor(
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly auth: ClientProxy,
    @Inject(ServiceTokens.STATOCYST_SERVICE)
    private readonly statocyst: ClientProxy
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
    @Body() snapshot: PlaylistSnapshot
  ) {
    if (!snapshot) throw new BadRequestException();
    return this.exchange(authorization, snapshot);
  }

  @Put('sync')
  @Header('Cache-Control', 'no-store')
  async syncMusic(
    @Headers('authorization') authorization: string,
    @Body() changes: MusicState
  ) {
    const actor = await this.actor(authorization);
    return firstValueFrom(
      this.statocyst.send(
        { cmd: StatocystCommands.MUSIC_SYNC },
        { actor, changes }
      )
    ).catch(mapStatocystError);
  }

  private async actor(authorization: string) {
    const token = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException();
    const actor = await firstValueFrom(
      this.auth.send<StatocystActor | null>(
        { cmd: AuthCommands.OAuthStatocystActor },
        { token }
      )
    );
    if (!actor?.userId) throw new UnauthorizedException();
    return actor;
  }

  private async exchange(authorization: string, snapshot?: PlaylistSnapshot) {
    const actor = await this.actor(authorization);
    const result = await firstValueFrom(
      this.statocyst.send(
        { cmd: StatocystCommands.PLAYLISTS },
        { actor, snapshot }
      )
    ).catch(mapStatocystError);
    if (result.conflict)
      throw new ConflictException('Playlist revision changed');
    return result;
  }
}
