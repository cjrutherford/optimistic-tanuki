import { CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

// A job contains no profile, search terms, or posting data. The worker
// reloads the topic, including its current owner and enabled state.
@Entity('lead_discovery_jobs')
export class DiscoveryJob {
  @PrimaryColumn('uuid')
  topicId: string;

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  queuedAt: Date;
}
