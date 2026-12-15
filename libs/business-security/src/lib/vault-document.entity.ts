import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { VaultDocumentKind } from '@optimistic-tanuki/models';

export const VAULT_DOCUMENT_KINDS: readonly VaultDocumentKind[] = [
  'transcript',
  'tax_schedule',
  'other',
];

/** One immutable archive per tenant and document ID. Retrieval always requires both. */
@Index('IDX_vault_documents_tenant_document', ['tenantId', 'documentId'], {
  unique: true,
})
@Entity('vault_documents')
export class VaultDocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 128 })
  tenantId: string;

  @Column({ type: 'varchar', length: 128 })
  documentId: string;

  @Column({ type: 'varchar', length: 255 })
  fileName: string;

  @Column({ type: 'varchar', length: 64 })
  mimeType: string;

  /**
   * How the content was classified at ingest, by reading it rather than by
   * trusting the file name. A caller cannot ask for a document to be a
   * transcript and have it believed.
   */
  @Column({ type: 'varchar', length: 32, default: 'other' })
  kind: string;

  @Column({ type: 'varchar', length: 64 })
  documentHash: string;

  /** Versioned authenticated ciphertext for the original bytes and derived text.
   * Legacy text-only rows have no original and require separate reconciliation. */
  @Column({ type: 'text', default: '' })
  contentText: string;

  @CreateDateColumn()
  createdAt: Date;
}
