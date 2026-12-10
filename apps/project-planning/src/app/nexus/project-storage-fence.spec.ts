import {
  registerProjectStorageWrite,
  withProjectStorageWrite,
} from './project-storage-fence';

const project = '11111111-1111-4111-8111-111111111111';
const key = `tenant/${project}/photo.jpg`;
function fixture(fenced = false) {
  const query = jest.fn(async (sql: string) =>
    sql.includes('SELECT "projectId"')
      ? fenced
        ? [{ projectId: project }]
        : []
      : []
  );
  const manager = { query };
  const database = {
    transaction: (fn: (value: typeof manager) => unknown) => fn(manager),
  };
  return { query, database: database as never };
}
describe('project storage write fence', () => {
  it('registers storage before bytes and holds the same project lock around writes', async () => {
    const f = fixture();
    await registerProjectStorageWrite(f.database, 'tenant', project, key);
    const write = jest.fn();
    await withProjectStorageWrite(f.database, project, write);
    expect(
      f.query.mock.calls.filter(([sql]) =>
        sql.includes('pg_advisory_xact_lock')
      )
    ).toHaveLength(2);
    expect(
      f.query.mock.calls.some(([sql]) =>
        sql.includes('INSERT INTO "project_storage_write"')
      )
    ).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
  });
  it('rejects fenced projects before registration or byte writes', async () => {
    const f = fixture(true);
    await expect(
      registerProjectStorageWrite(f.database, 'tenant', project, key)
    ).rejects.toThrow('PROJECT_STORAGE_FENCED');
    const write = jest.fn();
    await expect(
      withProjectStorageWrite(f.database, project, write)
    ).rejects.toThrow('PROJECT_STORAGE_FENCED');
    expect(write).not.toHaveBeenCalled();
  });
  it('rejects keys outside the exact tenant and project prefix', async () => {
    const f = fixture();
    await expect(
      registerProjectStorageWrite(
        f.database,
        'tenant',
        project,
        `tenant/${project}/../other`
      )
    ).rejects.toThrow();
    expect(f.query).not.toHaveBeenCalled();
  });
});
