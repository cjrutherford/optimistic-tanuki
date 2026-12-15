import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

@Entity()
export class DailySixEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_daily_six_entity_id',
  })
  id!: string;

  @Column({ type: 'text' })
  affirmation!: string;

  @Column({ type: 'text' })
  judgement!: string;

  @Column({ type: 'text', name: 'non_judgement' })
  nonJudgement!: string;

  @Column({ type: 'text', name: 'mindful_activity' })
  mindfulActivity!: string;

  @Column({ type: 'text' })
  gratitude!: string;

  @Column({ default: false })
  public!: boolean;

  @Column({ type: 'text', name: 'planned_pleasurable', nullable: true })
  plannedPleasurable!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @Column('uuid', { name: 'profile_id' })
  profileId!: string;
}
