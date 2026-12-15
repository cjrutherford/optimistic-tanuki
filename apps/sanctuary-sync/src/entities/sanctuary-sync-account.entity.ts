import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { SanctuarySnapshot } from '@optimistic-tanuki/constants';

@Entity('sanctuary_sync_account')
export class SanctuarySyncAccount {
  @PrimaryColumn({ type: 'uuid' })
  accountId: string;

  @Column({ type: 'integer', default: 0 })
  revision: number;

  @Column({ type: 'jsonb', nullable: true })
  snapshot: SanctuarySnapshot | null;

  @Column({ type: 'jsonb', nullable: true })
  recovery: SanctuarySnapshot | null;

  @UpdateDateColumn({ type: 'timestamptz', nullable: true })
  updatedAt: Date | null;
}
