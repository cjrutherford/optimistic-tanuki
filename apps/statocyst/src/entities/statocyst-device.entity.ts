import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { StatocystAccount } from './statocyst-account.entity';

@Entity('statocyst_device')
@Index('UQ_statocyst_device_account_key', ['accountId', 'deviceKey'], {
  unique: true,
})
export class StatocystDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  accountId: string;

  @ManyToOne(() => StatocystAccount, (account) => account.devices, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'accountId' })
  account: StatocystAccount;

  /** Stable id the client generates once and keeps. */
  @Column({ type: 'varchar', length: 128 })
  deviceKey: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 16 })
  platform: 'android' | 'ios' | 'desktop' | 'web';

  @Column({ type: 'varchar', length: 40 })
  appVersion: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  lastSeenAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;
}
