import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * RFC 8628 device authorization request. Both the device_code and the
 * user_code are stored only as SHA-256 digests. `status` moves from `pending`
 * to `approved` or `denied` exactly once, and an approved row is consumed by
 * the first successful token poll.
 */
@Entity({ name: 'oauth_device_code' })
export class OAuthDeviceCodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  deviceCodeHash!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  userCodeHash!: string;

  @Column({ type: 'varchar', length: 64 })
  clientId!: string;

  @Column({ type: 'varchar', length: 100 })
  clientName!: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status!: 'pending' | 'approved' | 'denied';

  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastPolledAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  consumedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
