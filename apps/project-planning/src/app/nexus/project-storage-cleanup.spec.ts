import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  eraseProjectStorage,
  projectStorageEmpty,
} from './project-storage-cleanup';

describe('project storage cleanup', () => {
  let root: string;
  const project = '11111111-1111-4111-8111-111111111111';
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'project-erasure-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });
  it('removes orphaned and recorded files only within the target project and is retryable', async () => {
    await mkdir(join(root, 'tenant', project, 'change-orders'), {
      recursive: true,
    });
    await writeFile(join(root, 'tenant', project, 'orphan'), 'private');
    await writeFile(
      join(root, 'tenant', project, 'change-orders', 'order.pdf'),
      'private'
    );
    await writeFile(join(root, 'tenant', 'other'), 'retain');
    expect(await projectStorageEmpty(root, 'tenant', project)).toBe(false);
    await eraseProjectStorage(root, 'tenant', project);
    await eraseProjectStorage(root, 'tenant', project);
    expect(await projectStorageEmpty(root, 'tenant', project)).toBe(true);
    expect(await readFile(join(root, 'tenant', 'other'), 'utf8')).toBe(
      'retain'
    );
  });
  it('fails closed for unsafe paths and a symlinked tenant directory', async () => {
    await expect(
      eraseProjectStorage(root, '../outside', project)
    ).rejects.toThrow();
    await symlink(tmpdir(), join(root, 'tenant'));
    await expect(
      eraseProjectStorage(root, 'tenant', project)
    ).rejects.toThrow();
  });
});
