import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { StatocystDevice } from './statocyst-device.entity';
import { StatocystLibrary } from './statocyst-library.entity';

@Entity('statocyst_account')
export class StatocystAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Open Tanuki user id. One Statocyst account per user. */
  @Column({ type: 'uuid', unique: true })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  profileId: string | null;

  @Column({ type: 'varchar', length: 320 })
  email: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  displayName: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'", select: false })
  playlists: unknown[];

  @Column({ type: 'jsonb', default: () => "'{}'", select: false })
  musicState: import('@optimistic-tanuki/statocyst-contracts').MusicState;

  @Column({ type: 'integer', default: 0, select: false })
  playlistRevision: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  lastSeenAt: Date;

  @OneToMany(() => StatocystDevice, (device) => device.account)
  devices: StatocystDevice[];

  @OneToMany(() => StatocystLibrary, (library) => library.account)
  libraries: StatocystLibrary[];
}
