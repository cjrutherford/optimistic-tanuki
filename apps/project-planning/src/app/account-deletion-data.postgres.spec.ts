import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { ProjectService } from './project/project.service';
import {
  fencedDeletionTransaction,
  installDeletionWriteFence,
} from '@optimistic-tanuki/storage';
import {
  eraseProjectAccountData,
  readBackProjectAccountData,
} from './account-deletion-data.service';

const url = process.env['PROJECT_PLANNING_DELETION_PG_URL'];
const runPg = url ? describe : describe.skip;

runPg('project account deletion data against isolated PostgreSQL', () => {
  let db: DataSource;
  const operationId = randomUUID();
  const accountId = randomUUID();
  const profileId = randomUUID();
  const identities = [
    { kind: 'account' as const, id: accountId },
    { kind: 'profile' as const, id: profileId },
  ];
  const scope = {
    operationId,
    identities,
    canonicalEmails: ['departing@example.test'],
  };

  beforeAll(async () => {
    const parsed = new URL(url!);
    if (parsed.pathname !== '/forge_deletion_data_20261208')
      throw Error('POSTGRES_TEST_DATABASE_NOT_ISOLATED');
    db = new DataSource({
      type: 'postgres',
      url,
      extra: { statement_timeout: 8000, lock_timeout: 4000 },
    });
    await db.initialize();
    const tables = await db.query(
      "SELECT to_regclass('public.project') AS project, to_regclass('public.project_storage_fence') AS storage_fence"
    );
    if (!tables[0]?.project || !tables[0]?.storage_fence)
      throw Error('PROJECT_DELETION_MIGRATIONS_REQUIRED');
  });

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
  });

  it('erases an exclusively owned project and its task while retaining durable fences; retry reads clean', async () => {
    const projectId = randomUUID();
    const taskId = randomUUID();
    await fencedDeletionTransaction(db, operationId, async (manager) => {
      await installDeletionWriteFence(manager, operationId, identities);
      await manager.query(
        'INSERT INTO project (id,owner,members,name,description,"startDate",status,"createdBy","createdAt","updatedBy","updatedAt") VALUES ($1,$2,ARRAY[]::text[],\'solo\',\'fixture\',now(),\'active\',$2,now(),$2,now())',
        [projectId, profileId]
      );
      await manager.query(
        'INSERT INTO task (id,title,description,"createdBy","createdAt","updatedBy","updatedAt","projectId") VALUES ($1,\'private\',\'fixture\',$2,now(),$2,now(),$3)',
        [taskId, profileId, projectId]
      );
      await manager.query(
        'INSERT INTO task_note ("profileId",content,"updatedBy","updatedAt","taskId") VALUES ($1,\'private note\',$1,now(),$2)',
        [profileId, taskId]
      );
      await manager.query(
        'INSERT INTO task_time_entry ("startTime","createdBy","createdAt","updatedBy","updatedAt","taskId") VALUES (now(),$1,now(),$1,now(),$2)',
        [profileId, taskId]
      );
      await manager.query(
        'INSERT INTO task_reminder ("taskId","projectId","requestingUserId","userId","remindAt") VALUES ($1,$2,$3,$3,now())',
        [taskId, projectId, profileId]
      );
      const tag = randomUUID();
      await manager.query(
        'INSERT INTO task_tag (id,name,"createdBy","createdAt","updatedBy","updatedAt") VALUES ($1,$2,$3,now(),$3,now())',
        [tag, `solo-${tag}`, profileId]
      );
      await manager.query(
        'INSERT INTO task_tags (task_id,tag_id) VALUES ($1,$2)',
        [taskId, tag]
      );
      await manager.query(
        'INSERT INTO project_journal ("profileId",content,"updatedBy","updatedAt","projectId") VALUES ($1,\'private journal\',$1,now(),$2)',
        [profileId, projectId]
      );
      await manager.query(
        "INSERT INTO nexus_drawings (\"tenantId\",\"projectId\",title,version,\"storageKey\",sha256) VALUES ('fixture',$1,'drawing','1','fixture/key','deadbeef')",
        [projectId]
      );
      await manager.query(
        'INSERT INTO nexus_inspection_photos ("tenantId","projectId","fileName","storageKey",sha256,"capturedAt") VALUES (\'fixture\',$1,\'photo.jpg\',\'fixture/photo\',\'deadbeef\',now())',
        [projectId]
      );
      await manager.query(
        'INSERT INTO nexus_milestones ("tenantId","projectId",phase,"plannedStart","plannedEnd") VALUES (\'fixture\',$1,\'phase\',now(),now())',
        [projectId]
      );
      await manager.query(
        'INSERT INTO nexus_change_orders ("tenantId","projectId",title,description,"amountCents") VALUES (\'fixture\',$1,\'change\',\'fixture\',100)',
        [projectId]
      );
    });
    await fencedDeletionTransaction(db, operationId, async (manager) => {
      const originalQuery = manager.query.bind(manager);
      manager.query = async (sql: string, parameters?: unknown[]) => {
        try {
          return await originalQuery(sql, parameters);
        } catch (error) {
          throw new Error(`FAILED SQL: ${sql} :: ${String(error)}`);
        }
      };
      const result = await eraseProjectAccountData(manager, scope);
      expect(result.soloProjects).toEqual([projectId]);
      await readBackProjectAccountData(manager, scope);
      for (const table of [
        'task_note',
        'task_time_entry',
        'task_reminder',
        'project_journal',
        'nexus_drawings',
        'nexus_inspection_photos',
        'nexus_milestones',
        'nexus_change_orders',
      ]) {
        const rows =
          table === 'task_note' ||
          table === 'task_time_entry' ||
          table === 'task_reminder'
            ? await manager.query(
                `SELECT count(*)::int AS count FROM "${table}" WHERE "taskId"=$1`,
                [taskId]
              )
            : await manager.query(
                `SELECT count(*)::int AS count FROM "${table}" WHERE "projectId"::text=$1`,
                [projectId]
              );
        expect(Number(rows[0].count)).toBe(0);
      }
      expect(
        await manager.query('SELECT id FROM task_tag WHERE "createdBy"=$1', [
          profileId,
        ])
      ).toHaveLength(0);
      const durable = await manager.query(
        'SELECT "operationId" FROM project_storage_fence WHERE "projectId"=$1',
        [projectId]
      );
      expect(String(durable[0]?.operationId)).toBe(operationId);
    });
    await fencedDeletionTransaction(db, operationId, async (manager) => {
      expect(
        (await eraseProjectAccountData(manager, scope)).soloProjects
      ).toEqual([]);
      await readBackProjectAccountData(manager, scope);
      expect(
        await manager.query('SELECT id FROM task WHERE id=$1', [taskId])
      ).toHaveLength(0);
    });
  });

  it('preserves shared work and counterparty history while clearing departing references and private rows', async () => {
    const op = randomUUID();
    const departingAccount = randomUUID();
    const departingProfile = randomUUID();
    const other = randomUUID();
    const owner = randomUUID();
    const projectId = randomUUID();
    const formerProject = randomUUID();
    const formerTask = randomUUID();
    const ownTask = randomUUID();
    const otherTask = randomUUID();
    const identities = [
      { kind: 'account' as const, id: departingAccount },
      { kind: 'profile' as const, id: departingProfile },
    ];
    await fencedDeletionTransaction(db, op, async (manager) => {
      await installDeletionWriteFence(manager, op, identities);
      await manager.query(
        'INSERT INTO project (id,owner,members,name,description,"startDate",status,"createdBy","createdAt","updatedBy","updatedAt") VALUES ($1,$2,ARRAY[$3]::text[],\'shared\',\'fixture\',now(),\'active\',$2,now(),$2,now())',
        [projectId, owner, departingProfile]
      );
      await manager.query(
        'INSERT INTO task (id,title,description,assignee,"createdBy","createdAt","updatedBy","updatedAt","projectId") VALUES ($1,\'retained task\',\'history\',$2,$2,now(),$2,now(),$3),($4,\'other task\',\'counterpart\',$5,$5,now(),$5,now(),$3)',
        [ownTask, departingProfile, projectId, otherTask, other]
      );
      await manager.query(
        'INSERT INTO task_note ("profileId",content,"updatedBy","updatedAt","taskId") VALUES ($1,\'retained note\',$1,now(),$2)',
        [departingProfile, ownTask]
      );
      await manager.query(
        'INSERT INTO task_time_entry ("startTime","createdBy","createdAt","updatedBy","updatedAt","taskId") VALUES (now(),$1,now(),$1,now(),$2)',
        [departingProfile, ownTask]
      );
      await manager.query(
        'INSERT INTO risk (description,"createdBy","createdAt","updatedBy","updatedAt","riskOwner","projectId") VALUES (\'retained risk\',$1,now(),$1,now(),$1,$2)',
        [departingProfile, projectId]
      );
      await manager.query(
        'INSERT INTO task_reminder ("taskId","projectId","requestingUserId","userId","remindAt") VALUES ($1,$2,$3,$3,now()),($4,$2,$5,$5,now())',
        [ownTask, projectId, departingProfile, otherTask, other]
      );
      await manager.query(
        "INSERT INTO ai_change (\"projectId\",\"proposedBy\",operation,payload) VALUES ($1,$2,'UPDATE','{}'),($1,$3,'UPDATE','{}')",
        [projectId, departingProfile, other]
      );
      await manager.query(
        'INSERT INTO project_invite ("projectId",email,"invitedBy",token,"claimedBy") VALUES ($1,\'departing@example.test\',$2,$5,NULL),($1,\'actor@example.test\',$3,$6,NULL),($1,\'counterparty@example.test\',$4,$7,NULL)',
        [
          projectId,
          other,
          departingProfile,
          other,
          randomUUID(),
          randomUUID(),
          randomUUID(),
        ]
      );
    });
    await fencedDeletionTransaction(db, op, async (manager) => {
      await manager.query(
        `INSERT INTO project (id,owner,members,name,description,"startDate",status,"createdBy","createdAt","updatedBy","updatedAt") VALUES ($1,$2,ARRAY[]::text[],'former project','history',now(),'active',$2,now(),$2,now())`,
        [formerProject, owner]
      );
      await manager.query(
        `INSERT INTO task (id,title,description,assignee,"createdBy","createdAt","updatedBy","updatedAt","projectId") VALUES ($1,'Former member task','Retain team history',$2,$2,now(),$2,now(),$3)`,
        [formerTask, departingProfile, formerProject]
      );
      await manager.query(
        `INSERT INTO ai_change ("projectId","proposedBy",operation,payload) VALUES ($1,$2,'task.update',$3::jsonb)`,
        [projectId, other, JSON.stringify({ assignee: departingProfile })]
      );
      await eraseProjectAccountData(manager, {
        operationId: op,
        identities,
        canonicalEmails: ['departing@example.test'],
      });
      await readBackProjectAccountData(manager, {
        operationId: op,
        identities,
        canonicalEmails: ['departing@example.test'],
      });
    });
    const projectRows = await db.query(
      'SELECT owner,members FROM project WHERE id=$1',
      [projectId]
    );
    expect(projectRows).toHaveLength(1);
    expect(projectRows[0].owner).toBe(owner);
    expect(projectRows[0].members).not.toContain(departingProfile);
    const tasks = await db.query(
      'SELECT id,title,description,assignee,"createdBy" FROM task WHERE "projectId"=$1 ORDER BY title',
      [projectId]
    );
    expect(
      await db.query(
        'SELECT title,assignee,"createdBy" FROM task WHERE id=$1',
        [formerTask]
      )
    ).toEqual([
      {
        title: 'Former member task',
        assignee: null,
        createdBy: '00000000-0000-0000-0000-000000000000',
      },
    ]);
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({
      title: 'other task',
      assignee: other,
      createdBy: other,
    });
    expect(tasks[1]).toMatchObject({
      title: 'retained task',
      description: 'history',
      assignee: null,
      createdBy: '00000000-0000-0000-0000-000000000000',
    });
    expect(
      (
        await db.query(
          'SELECT content,"profileId" FROM task_note WHERE "taskId"=$1',
          [ownTask]
        )
      )[0]
    ).toMatchObject({
      content: 'retained note',
      profileId: '00000000-0000-0000-0000-000000000000',
    });
    expect(
      await db.query('SELECT id FROM task_time_entry WHERE "taskId"=$1', [
        ownTask,
      ])
    ).toHaveLength(1);
    expect(
      await db.query('SELECT id FROM task_reminder WHERE "userId"=$1', [
        departingProfile,
      ])
    ).toHaveLength(0);
    expect(
      await db.query('SELECT id FROM task_reminder WHERE "userId"=$1', [other])
    ).toHaveLength(1);
    expect(
      await db.query('SELECT id FROM ai_change WHERE "proposedBy"=$1', [
        departingProfile,
      ])
    ).toHaveLength(0);
    expect(
      await db.query('SELECT id FROM ai_change WHERE "proposedBy"=$1', [other])
    ).toHaveLength(1);
    expect(
      await db.query(
        'SELECT id FROM project_invite WHERE lower(email)=ANY($1::text[]) OR "invitedBy"=$2',
        [['departing@example.test'], other]
      )
    ).toHaveLength(1);
  });

  it('finds active shared ownership in preflight and preserves it during erasure', async () => {
    const op = randomUUID();
    const owner = randomUUID();
    const account = randomUUID();
    const member = randomUUID();
    const projectId = randomUUID();
    const actorIdentities = [
      { kind: 'account' as const, id: account },
      { kind: 'profile' as const, id: owner },
    ];
    await fencedDeletionTransaction(db, op, async (manager) => {
      await installDeletionWriteFence(manager, op, actorIdentities);
      await manager.query(
        'INSERT INTO project (id,owner,members,name,description,"startDate",status,"createdBy","createdAt","updatedBy","updatedAt") VALUES ($1,$2,ARRAY[$3]::text[],\'shared\',\'fixture\',now(),\'active\',$2,now(),$2,now())',
        [projectId, owner, member]
      );
    });
    const preflight = new ProjectService({
      query: (sql: string, parameters: unknown[]) => db.query(sql, parameters),
    } as never);
    await expect(
      preflight.checkAccountDeletion([account, owner])
    ).resolves.toEqual([{ id: projectId, name: 'shared' }]);
    await expect(
      fencedDeletionTransaction(db, op, (manager) =>
        eraseProjectAccountData(manager, {
          operationId: op,
          identities: actorIdentities,
          canonicalEmails: [],
        })
      )
    ).rejects.toThrow('PROJECT_DELETION_SUCCESSOR_REQUIRED');
    const surviving = await db.query(
      'SELECT id,members,"deletedAt" FROM project WHERE id=$1',
      [projectId]
    );
    expect(surviving).toHaveLength(1);
    expect(surviving[0].members).toContain(member);
    expect(surviving[0].deletedAt).toBeNull();
  });
  it('permanently erases an already-deleted shared project and its member-authored children', async () => {
    const op = randomUUID(),
      account = randomUUID(),
      owner = randomUUID(),
      member = randomUUID(),
      projectId = randomUUID(),
      taskId = randomUUID();
    const actorIdentities = [
      { kind: 'account' as const, id: account },
      { kind: 'profile' as const, id: owner },
    ];
    const dataScope = {
      operationId: op,
      identities: actorIdentities,
      canonicalEmails: [],
    };
    await fencedDeletionTransaction(db, op, async (manager) => {
      await installDeletionWriteFence(manager, op, actorIdentities);
      await manager.query(
        'INSERT INTO project (id,owner,members,name,description,"startDate",status,"createdBy","createdAt","updatedBy","updatedAt","deletedBy","deletedAt") VALUES ($1,$2,ARRAY[$3]::text[],\'deleted shared\',\'fixture\',now(),\'deleted\',$2,now(),$2,now(),$2,now())',
        [projectId, owner, member]
      );
      await manager.query(
        'INSERT INTO task (id,title,description,"createdBy","createdAt","updatedBy","updatedAt","projectId") VALUES ($1,\'member task\',\'fixture\',$2,now(),$2,now(),$3)',
        [taskId, member, projectId]
      );
      await manager.query(
        'INSERT INTO task_note ("profileId",content,"updatedBy","updatedAt","taskId") VALUES ($1,\'member note\',$1,now(),$2)',
        [member, taskId]
      );
    });
    const preflight = new ProjectService({
      query: (sql: string, parameters: unknown[]) => db.query(sql, parameters),
    } as never);
    await expect(
      preflight.checkAccountDeletion([account, owner])
    ).resolves.toEqual([]);
    await fencedDeletionTransaction(db, op, (manager) =>
      eraseProjectAccountData(manager, dataScope)
    );
    await expect(
      db.query('SELECT id FROM project WHERE id=$1', [projectId])
    ).resolves.toEqual([]);
    await expect(
      db.query('SELECT id FROM task WHERE id=$1', [taskId])
    ).resolves.toEqual([]);
    await expect(
      db.query('SELECT id FROM task_note WHERE "taskId"=$1', [taskId])
    ).resolves.toEqual([]);
    await expect(
      db.transaction((manager) =>
        readBackProjectAccountData(manager, dataScope)
      )
    ).resolves.toBeUndefined();
    await fencedDeletionTransaction(db, op, (manager) =>
      eraseProjectAccountData(manager, dataScope)
    );
  });
});
