import { lstat, rm } from 'fs/promises';
import { join } from 'path';
import { sanitizeTenantId } from '@optimistic-tanuki/business-security';

/** Call only after writes to this project are durably fenced on every replica. */
async function projectDirectory(
  root: string,
  tenant: string,
  project: string
): Promise<string | null> {
  if (
    !root ||
    sanitizeTenantId(tenant) !== tenant ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      project
    )
  )
    throw Error('PROJECT_STORAGE_SCOPE_INVALID');
  const rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink())
    throw Error('PROJECT_STORAGE_ROOT_INVALID');
  const tenantPath = join(root, tenant);
  try {
    const tenantStat = await lstat(tenantPath);
    if (!tenantStat.isDirectory() || tenantStat.isSymbolicLink())
      throw Error('PROJECT_STORAGE_TENANT_INVALID');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  return join(tenantPath, project);
}

export async function eraseProjectStorage(
  root: string,
  tenant: string,
  project: string
): Promise<void> {
  const directory = await projectDirectory(root, tenant, project);
  if (directory) await rm(directory, { recursive: true, force: true });
}

export async function projectStorageEmpty(
  root: string,
  tenant: string,
  project: string
): Promise<boolean> {
  const directory = await projectDirectory(root, tenant, project);
  if (!directory) return true;
  try {
    await lstat(directory);
    return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true;
    throw error;
  }
}
