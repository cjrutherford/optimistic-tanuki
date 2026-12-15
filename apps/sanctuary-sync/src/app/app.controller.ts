import { BadRequestException, Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { SanctuarySyncCommands } from '@optimistic-tanuki/constants';
import type {
  SanctuarySyncActor,
  SanctuarySyncWrite,
} from '@optimistic-tanuki/constants';
import { SanctuarySyncService } from './sanctuary-sync.service';

@Controller()
export class AppController {
  constructor(private readonly sync: SanctuarySyncService) {}

  @MessagePattern({ cmd: SanctuarySyncCommands.SNAPSHOT })
  async snapshot(
    @Payload()
    payload: {
      actor: SanctuarySyncActor;
      write?: SanctuarySyncWrite;
    }
  ) {
    try {
      return await this.sync.snapshot(payload.actor, payload.write);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new RpcException({ statusCode: 400, message: error.message });
      }
      throw error;
    }
  }
}
