import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

@Entity('store_checkouts')
@Index(['userId', 'requestId'], { unique: true })
@Index(['status', 'expiresAt'])
export class CheckoutEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') userId: string;
  @Column('uuid') requestId: string;
  @Column() fingerprint: string;
  @Column('varchar') kind: 'product' | 'booking' | 'donation';
  @Column('int') amountCents: number;
  @Column({ type: 'varchar', default: 'opening' }) status:
    | 'opening'
    | 'open'
    | 'paid'
    | 'cancelled'
    | 'expired'
    | 'refunding'
    | 'refunded'
    | 'fulfilled';
  @Column({ type: 'uuid', nullable: true, unique: true }) referenceId:
    | string
    | null;
  @Column({ type: 'jsonb' }) lines: {
    name: string;
    quantity: number;
    unitPriceCents: number;
    productId?: string;
  }[];
  @Column({ type: 'varchar', nullable: true, unique: true }) sessionId:
    | string
    | null;
  @Column({ type: 'varchar', nullable: true, unique: true }) intentId:
    | string
    | null;
  @Column('timestamptz') expiresAt: Date;
  @CreateDateColumn() createdAt: Date;
}

@Entity('store_checkout_ledger')
@Index(['checkoutId', 'kind'], { unique: true })
export class CheckoutEntry {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') checkoutId: string;
  @ManyToOne(() => CheckoutEntity, { nullable: false })
  @JoinColumn({ name: 'checkoutId' })
  checkout: CheckoutEntity;
  @Column('varchar') kind: 'payment' | 'refund';
  @Column('int') amountCents: number;
  @Column({ unique: true }) providerReference: string;
  @CreateDateColumn() createdAt: Date;
}
