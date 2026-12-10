import { EntityManager } from 'typeorm';
import { lockProjectStorage } from './nexus/project-storage-fence';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Caller must have installed the account/profile identity fences in this transaction. */
export async function fenceOwnedProjects(
  manager: EntityManager,
  operation: string,
  identities: readonly string[]
): Promise<string[]> {
  if (
    !UUID.test(operation) ||
    !identities.length ||
    identities.length > 1000 ||
    identities.some((id) => !UUID.test(id))
  )
    throw Error('PROJECT_DELETION_SCOPE_INVALID');
  const ids = [...new Set(identities.map((id) => id.toLowerCase()))];
  const rows: { id: string; members: string[]; deleted: boolean }[] =
    await manager.query(
      'SELECT id,members,("deletedAt" IS NOT NULL) AS deleted FROM project WHERE lower(owner)=ANY($1::text[]) ORDER BY id LIMIT 10001 FOR UPDATE',
      [ids]
    );
  if (
    !Array.isArray(rows) ||
    rows.length > 10000 ||
    rows.some(
      (row) =>
        !UUID.test(row.id) ||
        typeof row.deleted !== 'boolean' ||
        !Array.isArray(row.members) ||
        row.members.some(
          (member) => typeof member !== 'string' || !UUID.test(member)
        )
    )
  )
    throw Error('PROJECT_DELETION_INVENTORY_INVALID');
  if (
    rows.some(
      (row) =>
        !row.deleted &&
        row.members.some((member) => !ids.includes(member.toLowerCase()))
    )
  )
    throw Error('PROJECT_DELETION_SUCCESSOR_REQUIRED');
  for (const row of rows) {
    await lockProjectStorage(manager, row.id);
    const inserted = await manager.query(
      'INSERT INTO project_storage_fence ("projectId","operationId") VALUES ($1::uuid,$2::uuid) ON CONFLICT ("projectId") DO UPDATE SET "operationId"=EXCLUDED."operationId" WHERE project_storage_fence."operationId"=EXCLUDED."operationId" RETURNING "projectId"',
      [row.id, operation]
    );
    if (inserted.length !== 1) throw Error('PROJECT_DELETION_FENCE_CONFLICT');
  }
  return rows.map((row) => row.id);
}
