import { projectDeletionFenceSql } from './account-deletion-policy';

describe('project deletion fence policy', () => {
  it('guards ownership, membership and private actor writes with both identity domains', () => {
    const sql = projectDeletionFenceSql().up.join('\n');
    expect(sql).toContain('ON "project"');
    expect(sql).toContain("'owner', 'profile', 'scalar'");
    expect(sql).toContain("'owner', 'account', 'scalar'");
    expect(sql).toContain("'members', 'profile', 'json'");
    expect(sql).toContain('ON "task_reminder"');
    expect(sql).toContain('ON "ai_change"');
  });
});
