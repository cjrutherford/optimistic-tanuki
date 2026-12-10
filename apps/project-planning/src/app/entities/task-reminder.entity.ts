import {
  Column,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Project } from './project.entity';
import { Task } from './task.entity';

@Entity()
@Unique(['taskId', 'userId'])
export class TaskReminder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  taskId: string;

  @Column()
  projectId: string;

  @Column()
  requestingUserId: string;

  @Column()
  userId: string;

  @Column({ type: 'timestamp' })
  remindAt: Date;

  @Column({ type: 'uuid', nullable: true })
  leaseId?: string;

  @Column({ type: 'timestamp', nullable: true })
  leaseExpiresAt?: Date;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  task: Task;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  project: Project;
}
