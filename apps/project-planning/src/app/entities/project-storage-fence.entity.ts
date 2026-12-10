import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('project_storage_fence')
export class ProjectStorageFence {
  @PrimaryColumn({ type: 'uuid' }) projectId: string;
  @Column({ type: 'uuid' }) operationId: string;
}

@Entity('project_storage_write')
export class ProjectStorageWrite {
  @PrimaryColumn({ type: 'varchar', length: 512 }) storageKey: string;
  @Column({ type: 'varchar', length: 128 }) tenantId: string;
  @Column({ type: 'uuid' }) projectId: string;
}
