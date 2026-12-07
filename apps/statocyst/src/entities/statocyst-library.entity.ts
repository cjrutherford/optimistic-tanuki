import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { StatocystAccount } from './statocyst-account.entity';

export interface StatocystLibraryUrl {
  url: string;
  type: 'lan' | 'public' | 'relay';
}

/**
 * A synced library and how to reach it. Connection details only: access
 * tokens, passwords and API keys never reach this table (see
 * `findForbiddenSecretKey` in statocyst-contracts).
 *
 * Deleting sets `deletedAt` and bumps `version` so other devices learn about it
 * from the next sync. Timestamps are set by the service, not the database, so
 * `updatedAt` is a strictly increasing per-library cursor with millisecond
 * precision on both sides.
 */
@Entity('statocyst_library')
@Index('UQ_statocyst_library_account_server_live', ['accountId', 'serverId'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Index('IDX_statocyst_library_account_updated', ['accountId', 'updatedAt'])
export class StatocystLibrary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  accountId: string;

  @ManyToOne(() => StatocystAccount, (account) => account.libraries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'accountId' })
  account: StatocystAccount;

  @Column({ type: 'varchar', length: 16, default: 'jellyfin' })
  kind: 'jellyfin';

  /** Jellyfin's own server id. */
  @Column({ type: 'varchar', length: 128 })
  serverId: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Ordered by preference. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  urls: StatocystLibraryUrl[];

  @Column({ type: 'varchar', length: 253, nullable: true })
  relayHost: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  userName: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  settings: Record<string, unknown>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  updatedByDeviceId: string | null;

  @Column({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz' })
  updatedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
