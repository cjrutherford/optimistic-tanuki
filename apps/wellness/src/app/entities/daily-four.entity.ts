import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

@Entity()
export class DailyFourEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_daily_four_entity_id',
  })
  id!: string;

  @Column({ type: 'text' })
  affirmation!: string;

  @Column({ type: 'text', name: 'mindful_activity' })
  mindfulActivity!: string;

  @Column({ type: 'text' })
  gratitude!: string;

  @Column({ type: 'text', name: 'planned_pleasurable' })
  plannedPleasurable!: string;

  @Column({ default: false })
  public!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @Column('uuid', { name: 'profile_id' })
  profileId!: string;
}
