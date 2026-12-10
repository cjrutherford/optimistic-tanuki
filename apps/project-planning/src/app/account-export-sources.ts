import { PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES } from '@optimistic-tanuki/constants';
import type { AccountExportPostgresSource } from '@optimistic-tanuki/storage';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTORSHIP = {
  attribution: 'recorded-unverified',
  consent: 'not-inferred',
};
type Field = {
  name: string;
  kind?: 'id' | 'date' | 'boolean' | 'number' | 'decimal' | 'json' | 'array';
  max?: number;
  nullable?: boolean;
};
type Definition = {
  source: string;
  table: string;
  fields: Field[];
  join: string;
  projectId: string;
  ownership?: (identityTable: string) => string;
  extra?: string;
  projectTitle?: boolean;
  taskTitle?: boolean;
};

const id = (v: unknown): string => {
  if (typeof v !== 'string' || !UUID.test(v))
    throw new Error('PROJECT_EXPORT_INVALID_ID');
  return v.toLowerCase();
};
const string = (v: unknown, max: number): string => {
  if (typeof v !== 'string' || Array.from(v).length > max)
    throw new Error('PROJECT_EXPORT_INVALID_TEXT');
  return v;
};
const date = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const raw = v instanceof Date ? v.toISOString() : v;
  if (
    typeof raw !== 'string' ||
    !/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:?\d\d)?$/.test(
      raw
    )
  )
    throw new Error('PROJECT_EXPORT_INVALID_TIMESTAMP');
  const parsed = new Date(
    /[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw.replace(' ', 'T')}Z`
  );
  if (!Number.isFinite(parsed.getTime()))
    throw new Error('PROJECT_EXPORT_INVALID_TIMESTAMP');
  const fraction = raw.match(/\.(\d{1,6})(?:Z|[+-]\d\d:?\d\d)?$/)?.[1] ?? '';
  const utc = parsed.toISOString();
  return fraction.length > 3 ? utc.replace(/Z$/, `${fraction.slice(3)}Z`) : utc;
};
const bool = (v: unknown): boolean => {
  if (typeof v !== 'boolean') throw new Error('PROJECT_EXPORT_INVALID_BOOLEAN');
  return v;
};
const number = (v: unknown): number => {
  const result = typeof v === 'number' ? v : Number(v);
  if (!Number.isSafeInteger(result))
    throw new Error('PROJECT_EXPORT_INVALID_NUMBER');
  return result;
};
const decimal = (v: unknown, max: number): string => {
  const value = string(String(v), max);
  if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value))
    throw new Error('PROJECT_EXPORT_INVALID_DECIMAL');
  return value;
};
const json = (v: unknown): unknown => {
  const value = typeof v === 'string' ? JSON.parse(v) : v;
  if (
    !value ||
    typeof value !== 'object' ||
    Buffer.byteLength(JSON.stringify(value)) > 100_000
  )
    throw new Error('PROJECT_EXPORT_INVALID_JSON');
  return value;
};
const uuidArray = (v: unknown): string[] => {
  const value = typeof v === 'string' ? JSON.parse(v) : v;
  if (!Array.isArray(value) || value.length > 10_000)
    throw new Error('PROJECT_EXPORT_INVALID_ARRAY');
  return value.map(id);
};
const profileIdentity = (table: string, column: string, alias = 'r') =>
  `EXISTS (SELECT 1 FROM "${table}" identities WHERE lower(identities.id::text)=lower(${alias}."${column}"::text))`;

const project = (
  name: string,
  kind: Field['kind'] = undefined,
  max = 4096,
  nullable = false
): Field => ({ name, kind, max, nullable });
const definitions: Definition[] = [
  {
    source: 'Project',
    table: 'project',
    join: '',
    projectId: 'r.id',
    projectTitle: false,
    ownership: (table) => profileIdentity(table, 'createdBy'),
    fields: [
      project('id', 'id'),
      project('name', undefined, 512),
      project('description', undefined, 10000),
      project('appScope', undefined, 128),
      project('isPublic', 'boolean'),
      project('requireHumanApproval', 'boolean'),
      project('startDate', 'date'),
      project('endDate', 'date', 4096, true),
      project('status', undefined, 64),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'Task',
    table: 'task',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    ownership: (table) => profileIdentity(table, 'createdBy'),
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('title', undefined, 512),
      project('description', undefined, 10000),
      project('status', undefined, 64),
      project('priority', undefined, 64),
      project('dueDate', 'date', 4096, true),
      project('appScope', undefined, 128),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
      project('tags', 'json', 100000),
    ],
  },
  {
    source: 'TaskNote',
    table: 'task_note',
    join: 'LEFT JOIN task t ON t.id=r."taskId" LEFT JOIN project p ON p.id=t."projectId"',
    projectId: 'p.id',
    projectTitle: true,
    taskTitle: true,
    ownership: (table) => profileIdentity(table, 'profileId'),
    fields: [
      project('id', 'id'),
      project('taskId', 'id'),
      project('content', undefined, 10000),
      project('createdAt', 'date'),
      project('analysis', undefined, 10000, true),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'TaskTimeEntry',
    table: 'task_time_entry',
    join: 'LEFT JOIN task t ON t.id=r."taskId" LEFT JOIN project p ON p.id=t."projectId"',
    projectId: 'p.id',
    projectTitle: true,
    taskTitle: true,
    ownership: (table) => profileIdentity(table, 'createdBy'),
    fields: [
      project('id', 'id'),
      project('taskId', 'id'),
      project('endTime', 'date', 4096, true),
      project('elapsedSeconds', 'number'),
      project('description', undefined, 10000, true),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'TaskTag',
    table: 'task_tag',
    join: 'LEFT JOIN task_tags tt ON tt.tag_id=r.id LEFT JOIN task t ON t.id=tt.task_id LEFT JOIN project p ON p.id=t."projectId"',
    projectId: 'p.id',
    projectTitle: false,
    ownership: (table) => profileIdentity(table, 'createdBy'),
    fields: [
      project('id', 'id'),
      project('name', undefined, 256),
      project('color', undefined, 64, true),
      project('description', undefined, 2048, true),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'TaskReminder',
    table: 'task_reminder',
    join: 'LEFT JOIN task t ON t.id=r."taskId" LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    taskTitle: true,
    ownership: (table) =>
      `(lower(r."userId"::text)=$1 OR lower(r."requestingUserId"::text)=$1 OR ${profileIdentity(
        table,
        'userId'
      )} OR ${profileIdentity(table, 'requestingUserId')})`,
    fields: [
      project('id', 'id'),
      project('taskId', 'id'),
      project('projectId', 'id'),
      project('remindAt', 'date'),
    ],
  },
  {
    source: 'Risk',
    table: 'risk',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    ownership: (table) =>
      `(${profileIdentity(table, 'createdBy')} OR ${profileIdentity(
        table,
        'riskOwner'
      )})`,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('description', undefined, 10000),
      project('impact', undefined, 64),
      project('likelihood', undefined, 64),
      project('status', undefined, 64),
      project('resolution', undefined, 64),
      project('appScope', undefined, 128),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
      project('mitigationPlan', undefined, 10000, true),
    ],
  },
  {
    source: 'Change',
    table: 'change',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    ownership: (table) =>
      `(${profileIdentity(table, 'createdBy')} OR ${profileIdentity(
        table,
        'requestor'
      )})`,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('changeType', undefined, 64),
      project('status', undefined, 64),
      project('changeDescription', undefined, 10000),
      project('changeDate', 'date'),
      project('appScope', undefined, 128),
      project('resolution', undefined, 64),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'ProjectJournal',
    table: 'project_journal',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    ownership: (table) => profileIdentity(table, 'profileId'),
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('content', undefined, 10000),
      project('createdAt', 'date'),
      project('analysis', undefined, 10000, true),
      project('updatedAt', 'date'),
      project('deletedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'ProjectInvite',
    table: 'project_invite',
    join: 'LEFT JOIN project p ON p.id::text=r."projectId"::text',
    projectId: 'r."projectId"',
    projectTitle: true,
    ownership: (table) =>
      `(${profileIdentity(table, 'invitedBy')} OR ${profileIdentity(
        table,
        'claimedBy'
      )})`,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('status', undefined, 32),
      project('createdAt', 'date'),
      project('respondedAt', 'date', 4096, true),
    ],
  },
  {
    source: 'AiChange',
    table: 'ai_change',
    join: 'LEFT JOIN project p ON p.id::text=r."projectId"::text',
    projectId: 'r."projectId"',
    projectTitle: true,
    ownership: (table) => profileIdentity(table, 'proposedBy'),
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('operation', undefined, 64),
      project('payload', 'json', 100000),
      project('reason', undefined, 10000, true),
      project('status', undefined, 32),
      project('applied', 'boolean'),
      project('appliedEntityId', 'id', 4096, true),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
    ],
  },
  {
    source: 'NexusChangeOrder',
    table: 'nexus_change_orders',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('title', undefined, 255),
      project('description', undefined, 10000),
      project('amountCents', 'decimal', 32),
      project('status', undefined, 32),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
    ],
  },
  {
    source: 'NexusDrawing',
    table: 'nexus_drawings',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('title', undefined, 255),
      project('version', undefined, 64),
      project('sha256', undefined, 64),
      project('coiStatus', undefined, 32),
      project('coiExpiresAt', 'date', 4096, true),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
    ],
  },
  {
    source: 'NexusInspectionPhoto',
    table: 'nexus_inspection_photos',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('fileName', undefined, 255),
      project('sha256', undefined, 64),
      project('antivirusStatus', undefined, 64),
      project('capturedAt', 'date'),
      project('createdAt', 'date'),
    ],
  },
  {
    source: 'NexusMilestone',
    table: 'nexus_milestones',
    join: 'LEFT JOIN project p ON p.id=r."projectId"',
    projectId: 'r."projectId"',
    projectTitle: true,
    fields: [
      project('id', 'id'),
      project('projectId', 'id'),
      project('phase', undefined, 200),
      project('status', undefined, 32),
      project('plannedStart', 'date'),
      project('plannedEnd', 'date'),
      project('actualStart', 'date', 4096, true),
      project('actualEnd', 'date', 4096, true),
      project('progressPercent', 'number'),
      project('predecessorIds', 'array'),
      project('notes', undefined, 10000, true),
      project('createdAt', 'date'),
      project('updatedAt', 'date'),
    ],
  },
];

function makeSource(
  def: Definition,
  profileTable: string
): AccountExportPostgresSource {
  const outputFields = def.fields
    .filter(({ name }) => !(def.source === 'Task' && name === 'tags'))
    .map(({ name, kind, max = 4096 }) => {
      if (kind === 'array') return `to_json(r."${name}")::text AS "${name}"`;
      if (kind === 'boolean' || kind === 'number')
        return `r."${name}" AS "${name}"`;
      return `left(r."${name}"::text,${max + 1}) AS "${name}"`;
    });
  if (def.source === 'Project')
    outputFields.push(
      'EXISTS (SELECT 1 FROM "__PROFILE_TABLE__" identities WHERE lower(identities.id::text)=lower(r.owner::text)) AS "isOwner"',
      'EXISTS (SELECT 1 FROM "__PROFILE_TABLE__" identities WHERE lower(identities.id::text)=lower(r."createdBy"::text)) AS "isCreator"'
    );
  const projectFields =
    def.source === 'Project'
      ? 'true AS "projectAccessible"'
      : 'EXISTS (SELECT 1 FROM "__PROFILE_TABLE__" identities WHERE lower(identities.id::text)=lower(p.owner::text)) OR EXISTS (SELECT 1 FROM unnest(p.members) member(id) JOIN "__PROFILE_TABLE__" identities ON lower(identities.id::text)=lower(member.id::text))';
  const projectAccess =
    def.source === 'Project'
      ? `(EXISTS (SELECT 1 FROM "__PROFILE_TABLE__" identities WHERE lower(identities.id::text)=lower(r.owner::text)) OR EXISTS (SELECT 1 FROM unnest(r.members) member(id) JOIN "__PROFILE_TABLE__" identities ON lower(identities.id::text)=lower(member.id::text)))`
      : `(EXISTS (SELECT 1 FROM "__PROFILE_TABLE__" identities WHERE lower(identities.id::text)=lower(p.owner::text)) OR EXISTS (SELECT 1 FROM unnest(p.members) member(id) JOIN "__PROFILE_TABLE__" identities ON lower(identities.id::text)=lower(member.id::text)))`;
  if (def.source === 'Task')
    outputFields.push(
      `(SELECT COALESCE(json_agg(CASE WHEN (${projectAccess}) THEN json_build_object('id',tag.id::text,'title',left(tag.name::text,257)) ELSE json_build_object('id',tag.id::text) END ORDER BY tag.id),'[]'::json)::text FROM task_tags tagLink JOIN task_tag tag ON tag.id=tagLink.tag_id WHERE tagLink.task_id=r.id) AS "tags"`
    );
  if (def.source !== 'Project') {
    outputFields.push(`(${projectFields}) AS "projectAccessible"`);
    if (def.projectTitle)
      outputFields.push(
        `CASE WHEN ${projectAccess} THEN left(p.name::text,513) ELSE NULL END AS "projectTitle"`
      );
    if (
      def.projectTitle &&
      !def.fields.some(({ name }) => name === 'projectId')
    )
      outputFields.push(`${def.projectId}::text AS "projectId"`);
  }
  if (def.taskTitle)
    outputFields.push(
      `CASE WHEN ${projectAccess} THEN left(t.title::text,513) ELSE NULL END AS "taskTitle"`
    );
  const ownership = def.ownership?.('__PROFILE_TABLE__');
  const accountScope = ownership
    ? `(${projectAccess} OR (${ownership}))`
    : projectAccess;
  const orderBy =
    def.source === 'TaskTag'
      ? 'r.id, r.id::text COLLATE "C"'
      : 'r.id::text COLLATE "C"';
  // The shared owner always binds account, cursor and limit. Type the account
  // slot even for sources scoped entirely through the profile snapshot table.
  let sql = `SELECT ${outputFields.join(',')} FROM "${def.table}" r ${
    def.join
  } WHERE $1::text IS NOT NULL AND ${accountScope} AND ($2::text IS NULL OR r.id::text COLLATE "C">$2 COLLATE "C") ORDER BY ${orderBy} LIMIT $3`;
  // The table name is supplied by the owner service's validated temporary profile snapshot.
  sql = sql.split('"__PROFILE_TABLE__"').join(`"${profileTable}"`);
  if (def.source === 'TaskTag')
    sql = sql.replace('SELECT ', 'SELECT DISTINCT ON (r.id) ');
  return {
    source: def.source,
    sql,
    project(row, accountId) {
      id(accountId);
      const result: Record<string, unknown> = {};
      for (const field of def.fields) {
        const value = row[field.name];
        if (value === null || value === undefined) {
          if (field.nullable) result[field.name] = null;
          else throw new Error('PROJECT_EXPORT_INVALID_VALUE');
          continue;
        }
        if (field.kind === 'id') result[field.name] = id(value);
        else if (field.kind === 'date') result[field.name] = date(value);
        else if (field.kind === 'boolean') result[field.name] = bool(value);
        else if (field.kind === 'number') result[field.name] = number(value);
        else if (field.kind === 'decimal')
          result[field.name] = decimal(value, field.max ?? 32);
        else if (field.kind === 'json') result[field.name] = json(value);
        else if (field.kind === 'array') result[field.name] = uuidArray(value);
        else result[field.name] = string(value, field.max ?? 4096);
      }
      if (def.source !== 'Project') {
        const accessible = bool(row.projectAccessible);
        if (def.projectTitle && accessible)
          result.projectTitle = string(row.projectTitle, 512);
        if (def.projectTitle) {
          result.projectId = id(row.projectId);
          result.projectReferenceAccess = accessible ? 'current' : 'restricted';
        }
      }
      if (def.taskTitle) {
        if (row.projectAccessible === true)
          result.taskTitle = string(row.taskTitle, 512);
        result.taskId = id(row.taskId);
        result.taskReferenceAccess =
          row.projectAccessible === true ? 'current' : 'restricted';
      }
      if (def.source === 'Project') {
        const isOwner = bool(row.isOwner);
        result.accountRole = isOwner
          ? 'owner'
          : bool(row.isCreator)
          ? 'creator'
          : 'member';
      }
      return { ...result, ...ACTORSHIP };
    },
  };
}

export function createProjectPlanningAccountExportSources(
  profileTable: string
): AccountExportPostgresSource[] {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(profileTable))
    throw new Error('PROJECT_EXPORT_INVALID_PROFILE_TABLE');
  if (
    definitions.map(({ source }) => source).join('|') !==
    PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES.join('|')
  )
    throw new Error('PROJECT_EXPORT_SOURCE_REGISTRY_MISMATCH');
  return definitions.map((definition) => makeSource(definition, profileTable));
}
