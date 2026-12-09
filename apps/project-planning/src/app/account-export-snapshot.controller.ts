import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ProjectPlanningCommands } from '@optimistic-tanuki/constants';
import { ProjectPlanningAccountExportSnapshotService } from './account-export-snapshot.service';

@Controller()
export class ProjectPlanningAccountExportSnapshotController {
  constructor(
    private readonly captures: ProjectPlanningAccountExportSnapshotService
  ) {}

  @MessagePattern({ cmd: ProjectPlanningCommands.OPEN_ACCOUNT_EXPORT_CAPTURE })
  open(@Payload() input: unknown) {
    return this.captures.open(input);
  }

  @MessagePattern({ cmd: ProjectPlanningCommands.READ_ACCOUNT_EXPORT_CAPTURE })
  read(@Payload() input: unknown) {
    return this.captures.read(input);
  }

  @MessagePattern({
    cmd: ProjectPlanningCommands.RELEASE_ACCOUNT_EXPORT_CAPTURE,
  })
  release(@Payload() input: unknown) {
    return this.captures.release(input);
  }
}
