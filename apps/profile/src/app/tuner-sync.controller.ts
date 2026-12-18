import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { TunerCommands } from '@optimistic-tanuki/constants';
import {
  change,
  grantKey,
  read,
  Grant,
  serverKey,
} from '@optimistic-tanuki/tuner-server';
import { mergeSync, SyncState } from './tuner-sync';
@Controller()
export class TunerSyncController {
  @MessagePattern({ cmd: TunerCommands.sync })
  async sync(
    @Payload() data: { serverId: string; version: string; body: any }
  ) {
    const { body, serverId, version } = data;
    const key = grantKey(serverId, body.viewer);
    const grant = await read<Grant>(key);
    if (
      !grant ||
      grant.version !== version ||
      grant.generation !== body.generation
    )
      return { status: 410 };
    try {
      return await change(
        'library:' + grant.account,
        (): SyncState => ({}),
        (state, [g, s]) => {
          if (
            !g ||
            g.generation !== grant.generation ||
            g.account !== grant.account ||
            !s?.active ||
            s.revoked ||
            s.version !== version
          )
            throw Error('Disconnected');
          return mergeSync(state, serverId, body, Date.now());
        },
        [key, serverKey(serverId)]
      );
    } catch (e) {
      if (e.message === 'Disconnected') return { status: 410 };
      if (e.message.startsWith('Invalid sync')) return { status: 400 };
      throw e;
    }
  }
}
