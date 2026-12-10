import { sanitizeTenantId } from '@optimistic-tanuki/business-security';
import { DataSource, EntityManager } from 'typeorm';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The deleting participant must take this same transaction lock before installing its project fence. */
export async function lockProjectStorage(
  manager: EntityManager,
  project: string
): Promise<void> {
  if (!UUID.test(project)) throw Error('PROJECT_STORAGE_SCOPE_INVALID');
  await manager.query(
    "SELECT pg_advisory_xact_lock(hashtextextended('ot-project-storage:' || lower($1::text), 0))",
    [project]
  );
}

export async function assertProjectStorageWritable(
  manager: EntityManager,
  project: string
): Promise<void> {
  await lockProjectStorage(manager, project);
  const rows = await manager.query(
    'SELECT "projectId" FROM "project_storage_fence" WHERE "projectId"=$1::uuid',
    [project]
  );
  if (rows.length) throw Error('PROJECT_STORAGE_FENCED');
}

/** Commit the ledger first so a crash after writing bytes cannot hide the storage key. */
export async function registerProjectStorageWrite(
  database: DataSource,
  tenant: string,
  project: string,
  key: string
): Promise<void> {
  const prefix = `${tenant}/${project}/`;
  if (
    sanitizeTenantId(tenant) !== tenant ||
    !UUID.test(project) ||
    !key.startsWith(prefix) ||
    key.length > 512 ||
    key
      .slice(prefix.length)
      .split('/')
      .some(
        (part) => !part || part === '.' || part === '..' || part.includes('\\')
      )
  )
    throw Error('PROJECT_STORAGE_SCOPE_INVALID');
  await database.transaction(async (manager) => {
    await assertProjectStorageWritable(manager, project);
    await manager.query(
      'INSERT INTO "project_storage_write" ("storageKey", "tenantId", "projectId") VALUES ($1,$2,$3::uuid) ON CONFLICT ("storageKey") DO NOTHING',
      [key, tenant, project]
    );
  });
}

export async function withProjectStorageWrite<T>(
  database: DataSource,
  project: string,
  write: () => Promise<T>
): Promise<T> {
  return database.transaction(async (manager) => {
    await assertProjectStorageWritable(manager, project);
    return write();
  });
}
