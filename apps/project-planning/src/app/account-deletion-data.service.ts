import { EntityManager } from 'typeorm';
import {
  deletionIdentityKey,
  DeletionIdentity,
} from '@optimistic-tanuki/storage';
import { fenceOwnedProjects } from './account-deletion-project-fence';
import { accountDeletionActorColumns } from './account-deletion-policy';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TABLES = Object.keys(accountDeletionActorColumns);
const SOLO_CHILDREN = [
  'task_note',
  'task_time_entry',
  'task_reminder',
  'project_journal',
  'project_invite',
  'ai_change',
  'nexus_change_orders',
  'nexus_inspection_photos',
  'nexus_milestones',
  'nexus_drawings',
  'risk',
  'change',
  'task',
] as const;

export interface ProjectDeletionDataScope {
  operationId: string;
  identities: readonly DeletionIdentity[];
  canonicalEmails: readonly string[];
  /** IDs and members are always re-read; caller values are never treated as inventory. */
}

function validate(scope: ProjectDeletionDataScope): {
  op: string;
  identities: DeletionIdentity[];
  ids: string[];
  emails: string[];
} {
  if (
    !scope ||
    !UUID.test(scope.operationId) ||
    scope.operationId === '00000000-0000-0000-0000-000000000000' ||
    !Array.isArray(scope.identities) ||
    !scope.identities.length ||
    scope.identities.length > 1000 ||
    !Array.isArray(scope.canonicalEmails) ||
    scope.canonicalEmails.length > 20
  )
    throw Error('PROJECT_DELETION_SCOPE_INVALID');
  const identities = [
    ...new Map(
      scope.identities.map((identity) => {
        if (
          !identity ||
          !['account', 'profile', 'legacy-profile'].includes(identity.kind) ||
          typeof identity.id !== 'string'
        )
          throw Error('PROJECT_DELETION_SCOPE_INVALID');
        return [`${identity.kind}:${identity.id}`, identity];
      })
    ).values(),
  ];
  const ids = [
    ...new Set(
      identities
        .filter((x) => x.kind !== 'legacy-profile')
        .map((x) => x.id.toLowerCase())
    ),
  ];
  if (
    !ids.length ||
    ids.some(
      (id) => !UUID.test(id) || id === '00000000-0000-0000-0000-000000000000'
    )
  )
    throw Error('PROJECT_DELETION_SCOPE_INVALID');
  const emails = [
    ...new Set(
      scope.canonicalEmails.map((email) => {
        if (
          typeof email !== 'string' ||
          email.length > 320 ||
          email !== email.trim() ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        )
          throw Error('PROJECT_DELETION_SCOPE_INVALID');
        return email.toLowerCase();
      })
    ),
  ];
  return { op: scope.operationId.toLowerCase(), identities, ids, emails };
}

async function assertSchema(manager: EntityManager): Promise<void> {
  const expected: Record<string, string[]> = {
    project: ['id', 'owner', 'members', 'createdBy', 'updatedBy', 'deletedBy'],
    task: [
      'id',
      'projectId',
      'assignee',
      'createdBy',
      'updatedBy',
      'deletedBy',
    ],
    risk: [
      'id',
      'projectId',
      'riskOwner',
      'createdBy',
      'updatedBy',
      'deletedBy',
    ],
    change: [
      'id',
      'projectId',
      'requestor',
      'approver',
      'createdBy',
      'updatedBy',
    ],
    project_journal: ['id', 'projectId', 'profileId', 'updatedBy', 'deletedBy'],
    task_note: ['id', 'taskId', 'profileId', 'updatedBy', 'deletedBy'],
    task_time_entry: ['id', 'taskId', 'createdBy', 'updatedBy', 'deletedBy'],
    task_tag: ['id', 'createdBy', 'updatedBy', 'deletedBy'],
    task_reminder: ['id', 'taskId', 'projectId', 'requestingUserId', 'userId'],
    project_invite: ['id', 'projectId', 'invitedBy', 'claimedBy', 'email'],
    ai_change: ['id', 'projectId', 'proposedBy', 'reviewedBy', 'payload'],
    task_tags: ['task_id', 'tag_id'],
    project_storage_fence: ['projectId', 'operationId'],
    account_deletion_write_fence: ['key', 'kind', 'operationId'],
  };
  for (const t of SOLO_CHILDREN.filter((x) => x.startsWith('nexus_')))
    expected[t] = ['id', 'projectId'];
  for (const table of TABLES) expected[table] ??= [];
  const rows: { table_name: string; column_name: string }[] =
    await manager.query(
      'SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=ANY($1::text[])',
      [Object.keys(expected)]
    );
  const columns = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!columns.has(row.table_name)) columns.set(row.table_name, new Set());
    columns.get(row.table_name)!.add(row.column_name);
  }
  for (const [table, names] of Object.entries(expected))
    if (
      !columns.has(table) ||
      names.some((name) => !columns.get(table)!.has(name))
    )
      throw Error('PROJECT_DELETION_SCHEMA_UNSUPPORTED');
}

async function requireIdentityFences(
  manager: EntityManager,
  op: string,
  identities: DeletionIdentity[]
): Promise<void> {
  for (const identity of identities) {
    const key = deletionIdentityKey(identity.kind, identity.id);
    const rows = await manager.query(
      'SELECT "operationId" FROM account_deletion_write_fence WHERE key=$1 FOR UPDATE',
      [key]
    );
    if (rows.length !== 1 || String(rows[0].operationId).toLowerCase() !== op)
      throw Error('PROJECT_DELETION_IDENTITY_FENCE_REQUIRED');
  }
}

/** Transaction-only trusted owner primitive. Caller must use fencedDeletionTransaction. */
export async function eraseProjectAccountData(
  manager: EntityManager,
  scope: ProjectDeletionDataScope
): Promise<{ soloProjects: string[] }> {
  const { op, identities, ids, emails } = validate(scope);
  const ctx = await manager.query(
    "SELECT current_setting('ot.deletion_operation',true) AS operation"
  );
  if (String(ctx?.[0]?.operation ?? '').toLowerCase() !== op)
    throw Error('PROJECT_DELETION_OPERATION_CONTEXT_REQUIRED');
  await assertSchema(manager);
  await requireIdentityFences(manager, op, identities);
  const soloProjects = await fenceOwnedProjects(manager, op, ids);
  const allProjects: { id: string; members: string[]; owner: string }[] =
    await manager.query(
      'SELECT id,owner,members FROM project WHERE lower(owner)=ANY($1::text[]) OR members && $1::text[] ORDER BY id FOR UPDATE',
      [ids]
    );
  const owned = new Set(soloProjects.map((x) => x.toLowerCase()));
  const targets = allProjects.filter((p) => owned.has(p.id.toLowerCase()));
  const identityValues = ids;
  const actorPred = (alias: string, columns: readonly string[]) =>
    columns
      .map((column) => `lower(${alias}."${column}")=ANY($1::text[])`)
      .join(' OR ');
  // Private records are scoped to the departing actor or trusted email, even when another project owns the referenced work.
  for (const table of [
    'task_reminder',
    'project_invite',
    'ai_change',
  ] as const) {
    const actorCols = accountDeletionActorColumns[table];
    const emailClause =
      table === 'project_invite' && emails.length
        ? ' OR lower(email)=ANY($2::text[])'
        : '';
    await manager.query(
      `DELETE FROM "${table}" WHERE (${actorPred(
        '"' + table + '"',
        actorCols
      )})${emailClause}`,
      emailClause ? [identityValues, emails] : [identityValues]
    );
  }
  await manager.query(
    'DELETE FROM ai_change WHERE EXISTS (SELECT 1 FROM unnest($1::text[]) subject(value) WHERE strpos(lower(payload::text), subject.value)>0)',
    [[...ids, ...emails]]
  );
  // Remove project task-tag links before dependent rows. Keep shared tags while any surviving task references them.
  if (targets.length) {
    const projectIds = targets.map((p) => p.id);
    await manager.query(
      'DELETE FROM task_tags WHERE task_id IN (SELECT id FROM task WHERE "projectId"=ANY($1::uuid[]))',
      [projectIds]
    );
    for (const table of SOLO_CHILDREN) {
      if (table === 'task') continue;
      if (table === 'task_note' || table === 'task_time_entry')
        await manager.query(
          `DELETE FROM "${table}" WHERE "taskId" IN (SELECT id FROM task WHERE "projectId"=ANY($1::uuid[]))`,
          [projectIds]
        );
      else
        await manager.query(
          `DELETE FROM "${table}" WHERE "projectId"::text=ANY($1::uuid[]::text[])`,
          [projectIds]
        );
    }
    await manager.query('DELETE FROM task WHERE "projectId"=ANY($1::uuid[])', [
      projectIds,
    ]);
    await manager.query('DELETE FROM project WHERE id=ANY($1::uuid[])', [
      projectIds,
    ]);
    await manager.query(
      'DELETE FROM task_tag tag WHERE NOT EXISTS (SELECT 1 FROM task_tags tt WHERE tt.tag_id=tag.id) AND (' +
        actorPred('tag', accountDeletionActorColumns.task_tag) +
        ')',
      [identityValues]
    );
  }
  // Preserve collaborative records and clear references only when those fields are UUID columns/identity values.
  const nil = '00000000-0000-0000-0000-000000000000';
  await manager.query(
    'UPDATE project SET members=ARRAY(SELECT member FROM unnest(members) member WHERE lower(member)<>ALL($1::text[])) WHERE EXISTS (SELECT 1 FROM unnest(members) member WHERE lower(member)=ANY($1::text[]))',
    [ids]
  );
  for (const table of [
    'project',
    'task',
    'risk',
    'change',
    'project_journal',
    'task_note',
    'task_time_entry',
    'task_tag',
    'project_invite',
    'ai_change',
  ] as const) {
    const fields = accountDeletionActorColumns[table];
    for (const column of fields) {
      const clearedValue =
        table === 'task' && column === 'assignee' ? null : nil;
      await manager.query(
        `UPDATE "${table}" SET "${column}"=$2 WHERE lower("${column}"::text)=ANY($1::text[])`,
        [ids, clearedValue]
      );
    }
  }
  return { soloProjects };
}

export async function readBackProjectAccountData(
  manager: EntityManager,
  scope: ProjectDeletionDataScope
): Promise<void> {
  const { identities, ids, op, emails } = validate(scope);
  const refs = [...new Set(identities.map((x) => x.id.toLowerCase()))];
  for (const [table, columns] of Object.entries(accountDeletionActorColumns))
    for (const column of columns) {
      const rows = await manager.query(
        `SELECT count(*)::int AS count FROM "${table}" WHERE lower("${column}"::text)=ANY($1::text[])`,
        [refs]
      );
      if (Number(rows[0]?.count) !== 0)
        throw Error('PROJECT_DELETION_READBACK_FAILED');
    }
  const remaining = await manager.query(
    'SELECT count(*)::int AS count FROM project WHERE lower(owner)=ANY($1::text[])',
    [ids]
  );
  if (Number(remaining[0]?.count) !== 0)
    throw Error('PROJECT_DELETION_READBACK_FAILED');
  const proposalRefs = await manager.query(
    'SELECT count(*)::int AS count FROM ai_change WHERE EXISTS (SELECT 1 FROM unnest($1::text[]) subject(value) WHERE strpos(lower(payload::text), subject.value)>0)',
    [[...ids, ...emails]]
  );
  if (Number(proposalRefs[0]?.count) !== 0)
    throw Error('PROJECT_DELETION_READBACK_FAILED');
  const memberRefs = await manager.query(
    'SELECT count(*)::int AS count FROM project p CROSS JOIN LATERAL unnest(p.members) member WHERE lower(member)=ANY($1::text[])',
    [refs]
  );
  if (Number(memberRefs[0]?.count) !== 0)
    throw Error('PROJECT_DELETION_READBACK_FAILED');
  const fenced = await manager.query(
    'SELECT "projectId" FROM project_storage_fence WHERE "operationId"=$1',
    [op]
  );
  const projectIds = fenced.map((row: { projectId: string }) => row.projectId);
  if (projectIds.length) {
    for (const table of SOLO_CHILDREN) {
      const count =
        table === 'task_note' || table === 'task_time_entry'
          ? await manager.query(
              `SELECT count(*)::int AS count FROM "${table}" WHERE "taskId" IN (SELECT id FROM task WHERE "projectId"=ANY($1::uuid[]))`,
              [projectIds]
            )
          : table === 'task'
          ? await manager.query(
              'SELECT count(*)::int AS count FROM task WHERE "projectId"=ANY($1::uuid[])',
              [projectIds]
            )
          : await manager.query(
              `SELECT count(*)::int AS count FROM "${table}" WHERE "projectId"::text=ANY($1::uuid[]::text[])`,
              [projectIds]
            );
      if (Number(count[0]?.count) !== 0)
        throw Error('PROJECT_DELETION_READBACK_FAILED');
    }
    const joins = await manager.query(
      'SELECT count(*)::int AS count FROM task_tags WHERE task_id IN (SELECT id FROM task WHERE "projectId"=ANY($1::uuid[]))',
      [projectIds]
    );
    if (Number(joins[0]?.count) !== 0)
      throw Error('PROJECT_DELETION_READBACK_FAILED');
  }
  if (emails.length) {
    const invites = await manager.query(
      'SELECT count(*)::int AS count FROM project_invite WHERE lower(email)=ANY($1::text[])',
      [emails]
    );
    if (Number(invites[0]?.count) !== 0)
      throw Error('PROJECT_DELETION_READBACK_FAILED');
  }
}
