import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ProjectCommands } from '@optimistic-tanuki/constants';
import { ProjectPlanningAccountDeletionOwnerService } from './account-deletion-owner.service';

@Controller()
export class ProjectPlanningAccountDeletionOwnerController {
  constructor(
    private readonly owner: ProjectPlanningAccountDeletionOwnerService
  ) {}
  @MessagePattern({ cmd: ProjectCommands.FENCE_ACCOUNT_DELETION })
  fence(@Payload() value: unknown) {
    return this.owner.execute(value, 'fence');
  }
  @MessagePattern({ cmd: ProjectCommands.ERASE_ACCOUNT_DELETION })
  erase(@Payload() value: unknown) {
    return this.owner.execute(value, 'erase');
  }
  @MessagePattern({ cmd: ProjectCommands.READBACK_ACCOUNT_DELETION })
  readback(@Payload() value: unknown) {
    return this.owner.execute(value, 'readback');
  }
}
