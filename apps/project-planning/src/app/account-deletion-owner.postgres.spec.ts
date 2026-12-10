import { mkdtemp, mkdir, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { ACCOUNT_DELETION_CONTRACT_VERSION } from '@optimistic-tanuki/models';
import { ProjectPlanningAccountDeletionOwnerController } from './account-deletion-owner.controller';
import { ProjectPlanningAccountDeletionOwnerService } from './account-deletion-owner.service';

const url = process.env['PROJECT_PLANNING_DELETION_PG_URL'];
const runPg = url ? describe : describe.skip;
runPg(
  'project planning signed owner handlers against isolated PostgreSQL',
  () => {
    let db: DataSource;
    let root: string;
    const roots: string[] = [];
    const accountId = randomUUID();
    const profileId = randomUUID();
    const projectId = randomUUID();
    const operationId = randomUUID();
    const scope = {
      currentProfileIds: [profileId],
      legacyProfileIds: [] as string[],
    };
    const authority = {
      validate: jest.fn(async () => ({ accountId, scope })),
      canonicalEmail: jest.fn(async () => 'departing@example.test'),
    };
    const grant = (action: 'fence' | 'erase' | 'readback') => ({
      contractVersion: ACCOUNT_DELETION_CONTRACT_VERSION,
      operationId,
      accountId,
      appId: 'client-interface' as const,
      owner: 'project-planning' as const,
      action,
      attempt: 1,
      leaseOwner: randomUUID(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      signature: 'a'.repeat(64),
    });

    beforeAll(async () => {
      if (!url) return;
      const parsed = new URL(url);
      if (parsed.pathname !== '/forge_deletion_data_20261208')
        throw Error('POSTGRES_TEST_DATABASE_NOT_ISOLATED');
      db = new DataSource({
        type: 'postgres',
        url,
        extra: { statement_timeout: 8000, lock_timeout: 4000 },
      });
      await db.initialize();
      const check = await db.query(
        "SELECT to_regclass('public.project_storage_write') AS ledger"
      );
      if (!check[0]?.ledger)
        throw Error('PROJECT_DELETION_MIGRATIONS_REQUIRED');
      root = await mkdtemp(join(tmpdir(), 'project-deletion-owner-'));
      roots.push(root);
      process.env['NEXUS_PHOTO_STORAGE_PATH'] = root;
      const folder = join(root, 'verified-tenant', projectId);
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, 'fixture.jpg'), 'fixture');
      await db.query(
        'INSERT INTO project (id,owner,members,name,description,"startDate",status,"createdBy","createdAt","updatedBy","updatedAt") VALUES ($1,$2,ARRAY[]::text[],\'owner-handler\',\'fixture\',now(),\'active\',$2,now(),$2,now())',
        [projectId, profileId]
      );
      await db.query(
        'INSERT INTO project_storage_write ("storageKey","tenantId","projectId") VALUES ($1,$2,$3)',
        [
          `verified-tenant/${projectId}/fixture.jpg`,
          'verified-tenant',
          projectId,
        ]
      );
    });

    afterAll(async () => {
      if (db?.isInitialized) {
        await db.query(
          'DELETE FROM project_storage_write WHERE "projectId"=$1',
          [projectId]
        );
        await db.query(
          'DELETE FROM project_storage_fence WHERE "projectId"=$1',
          [projectId]
        );
        await db.destroy();
      }
      for (const path of roots)
        await rm(path, { recursive: true, force: true });
    });

    it('fences, erases ledgered local bytes, and reads back through the authorized RPC controller', async () => {
      const service = new ProjectPlanningAccountDeletionOwnerService(
        db,
        authority as never
      );
      const controller = new ProjectPlanningAccountDeletionOwnerController(
        service
      );
      await expect(controller.fence(grant('fence'))).resolves.toMatchObject({
        verified: true,
        fenced: true,
        remaining: 1,
      });
      await expect(controller.erase(grant('erase'))).resolves.toMatchObject({
        verified: true,
        remaining: 0,
      });
      await expect(
        access(join(root, 'verified-tenant', projectId))
      ).rejects.toMatchObject({ code: 'ENOENT' });
      const keys = await db.query(
        'SELECT "storageKey" FROM project_storage_write WHERE "projectId"=$1',
        [projectId]
      );
      expect(keys).toHaveLength(1);
      expect(keys[0].storageKey).toMatch(/^erased:[0-9a-f]{64}$/);
      const replicaRoot = await mkdtemp(
        join(tmpdir(), 'project-deletion-owner-replica-')
      );
      roots.push(replicaRoot);
      process.env['NEXUS_PHOTO_STORAGE_PATH'] = replicaRoot;
      const replicaProject = join(replicaRoot, 'verified-tenant', projectId);
      await mkdir(replicaProject, { recursive: true });
      await writeFile(
        join(replicaProject, 'replica-retry.jpg'),
        'replica fixture'
      );
      await expect(controller.erase(grant('erase'))).resolves.toMatchObject({
        verified: true,
        remaining: 0,
      });
      await expect(access(replicaProject)).rejects.toMatchObject({
        code: 'ENOENT',
      });
      await expect(
        controller.readback(grant('readback'))
      ).resolves.toMatchObject({ verified: true, remaining: 0 });
      expect(authority.canonicalEmail).toHaveBeenCalled();
    });
  }
);
