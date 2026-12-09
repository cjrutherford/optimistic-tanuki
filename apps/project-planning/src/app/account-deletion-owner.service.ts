import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AccountDeletionAction,
  validateDeletionGrantShape,
  validateDeletionIdentityDomains,
} from '@optimistic-tanuki/models';
import {
  AccountDeletionAuthorityClient,
  DeletionIdentity,
  installDeletionWriteFence,
  localCustodyProbe,
} from '@optimistic-tanuki/storage';
import {
  eraseProjectAccountData,
  readBackProjectAccountData,
} from './account-deletion-data.service';
import { fenceOwnedProjects } from './account-deletion-project-fence';
import {
  eraseProjectStorage,
  projectStorageEmpty,
} from './nexus/project-storage-cleanup';
import { lstat, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { sanitizeTenantId } from '@optimistic-tanuki/business-security';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
@Injectable()
export class ProjectPlanningAccountDeletionOwnerService {
  constructor(
    @Inject('PROJECT_PLANNING_CONNECTION') private readonly db: DataSource,
    private readonly authority: AccountDeletionAuthorityClient
  ) {}

  async execute(value: unknown, action: AccountDeletionAction) {
    if (
      !validateDeletionGrantShape(value) ||
      value.owner !== 'project-planning' ||
      value.action !== action ||
      !['fence', 'erase', 'readback'].includes(action)
    )
      throw Error('PROJECT_DELETION_GRANT_INVALID');
    const grant = Object.freeze({ ...value });
    const { scope } = await this.authority.validate(
      grant,
      'project-planning',
      action
    );
    if (
      !scope ||
      !validateDeletionIdentityDomains(scope) ||
      scope.currentProfileIds.length > 999 ||
      scope.legacyProfileIds.length > 999
    )
      throw Error('PROJECT_DELETION_SCOPE_INVALID');
    const identities: DeletionIdentity[] = [
      { kind: 'account', id: grant.accountId },
      ...scope.currentProfileIds.map((id) => ({
        kind: 'profile' as const,
        id,
      })),
      ...scope.legacyProfileIds.map((id) => ({
        kind: 'legacy-profile' as const,
        id,
      })),
    ];
    const email =
      action === 'fence'
        ? undefined
        : await this.authority.canonicalEmail(grant);
    const dataScope = {
      operationId: grant.operationId,
      identities,
      canonicalEmails: email ? [email] : [],
    };
    const root =
      process.env['NEXUS_PHOTO_STORAGE_PATH'] ||
      '/var/lib/optimistic-tanuki/nexus-photos';
    const fresh = async () => {
      const current = await this.authority.validate(
        grant,
        'project-planning',
        action
      );
      if (JSON.stringify(current.scope) !== JSON.stringify(scope))
        throw Error('PROJECT_DELETION_SCOPE_CHANGED');
    };
    if (action === 'fence') {
      const projects = await this.db.transaction(async (m) => {
        await m.query("SET LOCAL lock_timeout='5s'");
        await m.query("SET LOCAL statement_timeout='12s'");
        await installDeletionWriteFence(m, grant.operationId, identities);
        return fenceOwnedProjects(m, grant.operationId, [
          grant.accountId,
          ...scope.currentProfileIds,
        ]);
      });
      await fresh();
      return {
        verified: true as const,
        fenced: true,
        remaining: projects.length,
      };
    }
    if (action === 'erase' || action === 'readback') {
      try {
        const rootStat = await lstat(root);
        if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw Error();
      } catch {
        throw Error('PROJECT_DELETION_STORAGE_CUSTODY_UNVERIFIED');
      }
      const probe = randomUUID();
      try {
        const identity = await localCustodyProbe(root, probe, 'write');
        if ((await localCustodyProbe(root, probe, 'read')) !== identity)
          throw Error();
      } catch {
        throw Error('PROJECT_DELETION_STORAGE_CUSTODY_UNVERIFIED');
      } finally {
        await localCustodyProbe(root, probe, 'remove').catch(() => {});
      }
      // Persisted write-ledger rows are the retry inventory. Unknown drawing custody blocks before any database erasure.
      const plans: { projectId: string; tenantId: string }[] =
        await this.db.query(
          'SELECT DISTINCT f."projectId"::text AS "projectId", w."tenantId" FROM project_storage_fence f JOIN project_storage_write w ON w."projectId"=f."projectId" WHERE f."operationId"=$1::uuid',
          [grant.operationId]
        );
      const tenantsByProject = new Map<string, Set<string>>();
      for (const plan of plans) {
        if (
          !UUID.test(plan.projectId) ||
          !plan.tenantId ||
          sanitizeTenantId(plan.tenantId) !== plan.tenantId
        )
          throw Error('PROJECT_DELETION_STORAGE_INVENTORY_INVALID');
        const id = plan.projectId.toLowerCase();
        const tenants = tenantsByProject.get(id) ?? new Set<string>();
        tenants.add(plan.tenantId);
        tenantsByProject.set(id, tenants);
      }
      if ([...tenantsByProject.values()].some((tenants) => tenants.size !== 1))
        throw Error('PROJECT_DELETION_TENANT_BINDING_CONFLICT');
      const scopedKeys: {
        storageKey: string;
        projectId: string;
        tenantId: string;
      }[] = await this.db.query(
        'SELECT w."storageKey",w."projectId"::text AS "projectId",w."tenantId" FROM project_storage_write w JOIN project_storage_fence f ON f."projectId"=w."projectId" WHERE f."operationId"=$1::uuid',
        [grant.operationId]
      );
      for (const row of scopedKeys) {
        if (row.storageKey.startsWith('erased:')) {
          if (!/^erased:[0-9a-f]{64}$/.test(row.storageKey))
            throw Error('PROJECT_DELETION_STORAGE_INVENTORY_INVALID');
          continue;
        }
        const prefix = `${row.tenantId}/${row.projectId}/`;
        const parts = row.storageKey.slice(prefix.length).split('/');
        if (
          !row.storageKey.startsWith(prefix) ||
          !parts.length ||
          parts.some(
            (part) =>
              !part || part === '.' || part === '..' || part.includes('\\')
          )
        )
          throw Error('PROJECT_DELETION_STORAGE_INVENTORY_INVALID');
      }
      const allLedger: { projectId: string; tenantId: string }[] =
        await this.db.query(
          'SELECT DISTINCT "projectId"::text AS "projectId", "tenantId" FROM project_storage_write LIMIT 10001'
        );
      if (allLedger.length > 10000)
        throw Error('PROJECT_DELETION_STORAGE_INVENTORY_BOUND');
      if (
        allLedger.some(
          (row) =>
            !UUID.test(row.projectId) ||
            !row.tenantId ||
            sanitizeTenantId(row.tenantId) !== row.tenantId
        )
      )
        throw Error('PROJECT_DELETION_STORAGE_INVENTORY_INVALID');
      const known = new Set(
        allLedger.map((x) => `${x.tenantId}/${x.projectId.toLowerCase()}`)
      );
      const tenants = await readdir(root, { withFileTypes: true });
      if (tenants.length > 10000)
        throw Error('PROJECT_DELETION_STORAGE_INVENTORY_BOUND');
      let inventoryCount = tenants.length;
      for (const tenant of tenants) {
        if (tenant.name === '.ot-store-custody-v1') continue;
        if (!tenant.isDirectory() || tenant.isSymbolicLink())
          throw Error('PROJECT_DELETION_STORAGE_ORPHAN_UNKNOWN');
        const projects = await readdir(`${root}/${tenant.name}`, {
          withFileTypes: true,
        });
        inventoryCount += projects.length;
        if (inventoryCount > 10000)
          throw Error('PROJECT_DELETION_STORAGE_INVENTORY_BOUND');
        for (const directory of projects) {
          if (
            !directory.isDirectory() ||
            directory.isSymbolicLink() ||
            !UUID.test(directory.name) ||
            !known.has(`${tenant.name}/${directory.name.toLowerCase()}`)
          )
            throw Error('PROJECT_DELETION_STORAGE_ORPHAN_UNKNOWN');
        }
      }
      const drawings = await this.db.query(
        'SELECT d.id FROM nexus_drawings d JOIN project_storage_fence f ON f."projectId"=d."projectId" WHERE f."operationId"=$1::uuid AND d."storageKey" IS NOT NULL LIMIT 1',
        [grant.operationId]
      );
      if (drawings.length)
        throw Error('PROJECT_DELETION_EXTERNAL_DRAWING_CUSTODY_UNKNOWN');
      const unledgeredPhotos = await this.db.query(
        'SELECT p.id FROM nexus_inspection_photos p JOIN project_storage_fence f ON f."projectId"=p."projectId" LEFT JOIN project_storage_write w ON w."projectId"=p."projectId" WHERE f."operationId"=$1::uuid AND w."projectId" IS NULL LIMIT 1',
        [grant.operationId]
      );
      if (unledgeredPhotos.length)
        throw Error('PROJECT_DELETION_UNLEDGERED_STORAGE_UNKNOWN');
      if (
        plans.some(
          (p) =>
            !UUID.test(p.projectId) || !p.tenantId || p.tenantId.length > 128
        )
      )
        throw Error('PROJECT_DELETION_STORAGE_INVENTORY_INVALID');
      await fresh();
      await this.db.transaction(async (m) => {
        await m.query("SET LOCAL lock_timeout='5s'");
        await m.query("SET LOCAL statement_timeout='12s'");
        await m.query("SELECT set_config('ot.deletion_operation',$1,true)", [
          grant.operationId,
        ]);
        await eraseProjectAccountData(m, dataScope);
      });
      await fresh();
      for (const plan of plans)
        await eraseProjectStorage(root, plan.tenantId, plan.projectId);
      for (const plan of plans)
        if (!(await projectStorageEmpty(root, plan.tenantId, plan.projectId)))
          throw Error('PROJECT_DELETION_STORAGE_READBACK_FAILED');
      const rawKeys: { storageKey: string }[] = await this.db.query(
        'SELECT w."storageKey" FROM project_storage_write w JOIN project_storage_fence f ON f."projectId"=w."projectId" WHERE f."operationId"=$1::uuid AND w."storageKey" NOT LIKE \'erased:%\'',
        [grant.operationId]
      );
      for (const row of rawKeys) {
        const erasedKey = `erased:${createHash('sha256')
          .update(row.storageKey)
          .digest('hex')}`;
        await this.db.query(
          'UPDATE project_storage_write SET "storageKey"=$1 WHERE "storageKey"=$2',
          [erasedKey, row.storageKey]
        );
      }
    }
    await fresh();
    await this.db.transaction(async (m) =>
      readBackProjectAccountData(m, dataScope)
    );
    if (action === 'erase' || action === 'readback') {
      const plans: { projectId: string; tenantId: string }[] =
        await this.db.query(
          'SELECT DISTINCT f."projectId"::text AS "projectId", w."tenantId" FROM project_storage_fence f JOIN project_storage_write w ON w."projectId"=f."projectId" WHERE f."operationId"=$1::uuid',
          [grant.operationId]
        );
      for (const p of plans)
        if (!(await projectStorageEmpty(root, p.tenantId, p.projectId)))
          throw Error('PROJECT_DELETION_STORAGE_READBACK_FAILED');
    }
    await fresh();
    return { verified: true as const, remaining: 0 };
  }
}
