import {
  ProjectStorageFence,
  ProjectStorageWrite,
} from './entities/project-storage-fence.entity';
import { AccountDeletionWriteFenceEntity } from '@optimistic-tanuki/storage';
import { DataSource } from 'typeorm';
import fs from 'fs';
import path from 'path';
import * as yaml from 'js-yaml';
import { Project } from './entities/project.entity';
import { Task } from './entities/task.entity';
import { Risk } from './entities/risk.entity';
import { ProjectJournal } from './entities/project-journal.entity';
import { Change } from './entities/change.entity';
import { TaskTag } from './entities/task-tag.entity';
import { TaskTimeEntry } from './entities/task-time-entry.entity';
import { TaskNote } from './entities/task-note.entity';
import { AiChange } from './entities/ai-change.entity';
import { ProjectInvite } from './entities/project-invite.entity';
import { NexusMilestone } from './entities/nexus-milestone.entity';
import { NexusDrawing } from './entities/nexus-drawing.entity';
import { NexusInspectionPhoto } from './entities/nexus-inspection-photo.entity';
import { NexusChangeOrder } from './entities/nexus-change-order.entity';
import { TaskReminder } from './entities/task-reminder.entity';

const config = yaml.load(
  fs.readFileSync(path.resolve('./src/assets/config.yaml'), 'utf8')
) as Record<string, any>;
const {
  database: {
    host: configHost, // Renamed to avoid conflict
    port,
    username,
    password,
    name: configName, // Renamed to avoid conflict
    database: configDatabase, // Renamed to avoid conflict
  },
} = config;

// Use environment variable for host if available, otherwise use configHost
const host = process.env.POSTGRES_HOST || configHost;
const dbPort = Number(process.env.POSTGRES_PORT || port);
// Use environment variable for database name if available, otherwise use configDatabase or configName
const database = process.env.POSTGRES_DB || configDatabase || configName;

const entities = [
  AccountDeletionWriteFenceEntity,
  ProjectStorageFence,
  ProjectStorageWrite,
  Project,
  Task,
  Risk,
  Change,
  ProjectJournal,
  TaskTag,
  TaskTimeEntry,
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
  `Using database configuration: host=${host}, port=${dbPort}, username=${username}, database=${database}`
);
const staticSource = new DataSource({
  type: 'postgres',
  host: host, // Use the potentially overridden host
  port: dbPort,
  username: process.env.POSTGRES_USER || username,
  password: process.env.POSTGRES_PASSWORD || password,
  database: database, // Use the potentially overridden database name
  entities,
  migrations: ['./migrations/*.ts'],
});
export default staticSource;
