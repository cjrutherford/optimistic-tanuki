import { fenceOwnedProjects } from './account-deletion-project-fence';
const account = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const teammate = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const project = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const operation = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
describe('owned project deletion fence', () => {
  it('fences solo projects after the account fence is installed', async () => {
    const query = jest.fn(async (sql: string) =>
      sql.includes('FROM project WHERE')
        ? [{ id: project, members: [account], deleted: false }]
        : sql.includes('RETURNING')
        ? [{ projectId: project }]
        : []
    );
    expect(
      await fenceOwnedProjects({ query } as never, operation, [account])
    ).toEqual([project]);
    expect(
      query.mock.calls.some(([sql]) => sql.includes('pg_advisory_xact_lock'))
    ).toBe(true);
    expect(
      query.mock.calls.some(([sql]) =>
        sql.includes('INSERT INTO project_storage_fence')
      )
    ).toBe(true);
  });
  it('rejects active shared ownership', async () => {
    const query = jest.fn(async (sql: string) =>
      sql.includes('FROM project WHERE')
        ? [{ id: project, members: [account, teammate], deleted: false }]
        : []
    );
    await expect(
      fenceOwnedProjects({ query } as never, operation, [account])
    ).rejects.toThrow('PROJECT_DELETION_SUCCESSOR_REQUIRED');
    expect(
      query.mock.calls.some(([sql]) =>
        sql.includes('INSERT INTO project_storage_fence')
      )
    ).toBe(false);
  });
  it('fences already-deleted shared projects for permanent erasure', async () => {
    const query = jest.fn(async (sql: string) =>
      sql.includes('FROM project WHERE')
        ? [{ id: project, members: [account, teammate], deleted: true }]
        : sql.includes('RETURNING')
        ? [{ projectId: project }]
        : []
    );
    await expect(
      fenceOwnedProjects({ query } as never, operation, [account])
    ).resolves.toEqual([project]);
  });
});
