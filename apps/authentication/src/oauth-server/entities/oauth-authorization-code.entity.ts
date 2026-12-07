import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * A single-use authorization code issued by `/oauth/authorize`. Only the
 * SHA-256 of the code is stored, so a database read cannot be replayed.
 */
@Entity({ name: 'oauth_authorization_code' })
export class OAuthAuthorizationCodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  codeHash!: string;

  @Column({ type: 'varchar', length: 64 })
  clientId!: string;

  @Column({ type: 'text' })
  redirectUri!: string;

  @Column({ type: 'varchar', length: 128 })
  codeChallenge!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  /** The refresh-token family this sign-in will own; revoked if the code is replayed. */
  @Column({ type: 'uuid' })
  familyId!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
