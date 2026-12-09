import {
  ProjectStorageFence,
  ProjectStorageWrite,
} from './entities/project-storage-fence.entity';
import { AccountDeletionWriteFenceEntity } from '@optimistic-tanuki/storage';
import { ConfigService } from '@nestjs/config';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { Project } from './entities/project.entity';
import { Task } from './entities/task.entity';
import { Risk } from './entities/risk.entity';
import { Change } from './entities/change.entity';
import { ProjectJournal } from './entities/project-journal.entity';
import { TaskTimeEntry } from './entities/task-time-entry.entity';
import { TaskTag } from './entities/task-tag.entity';
import { TaskNote } from './entities/task-note.entity';
import { AiChange } from './entities/ai-change.entity';
import { ProjectInvite } from './entities/project-invite.entity';
import { NexusMilestone } from './entities/nexus-milestone.entity';
import { NexusDrawing } from './entities/nexus-drawing.entity';
import { NexusInspectionPhoto } from './entities/nexus-inspection-photo.entity';
import { NexusChangeOrder } from './entities/nexus-change-order.entity';
import { TaskReminder } from './entities/task-reminder.entity';

const loadDatabase = (config: ConfigService) => {
  const database = config.get('database');
  const entities = [
    AccountDeletionWriteFenceEntity,
    ProjectStorageFence,
    ProjectStorageWrite,
    Project,
    Task,
    Risk,
    Change,
    ProjectJournal,
    TaskTimeEntry,
    TaskTag,
    TaskNote,
    AiChange,
    ProjectInvite,
    NexusMilestone,
    NexusDrawing,
    NexusInspectionPhoto,
    NexusChangeOrder,
    TaskReminder,
  ];
  console.log(
    `Using database configuration: host=${database.host}, port=${database.port}, username=${database.username}, database=${database.database}`
  );
  const ormConfig: PostgresConnectionOptions = {
    type: 'postgres',
    host: database.host,
    port: database.port,
    username: database.username,
    password: database.password,
    database: database.database || database.name,
    entities,
  };
  return ormConfig;
};

export default loadDatabase;
