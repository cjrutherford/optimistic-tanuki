import { PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES } from '@optimistic-tanuki/constants';
import { createProjectPlanningAccountExportSources } from './account-export-sources';

const accountId = '11111111-1111-4111-8111-111111111111';
const projectId = '22222222-2222-4222-8222-222222222222';
const taskId = '33333333-3333-4333-8333-333333333333';

describe('project-planning account export sources', () => {
  const sources = createProjectPlanningAccountExportSources('profile');

  it('covers every registered project-domain source once', () => {
    expect(sources.map((source) => source.source)).toEqual(
      PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES
    );
    expect(new Set(sources.map((source) => source.source)).size).toBe(
      sources.length
    );
  });

  it('selects projects through owner or membership and exports only the account role', () => {
    const project = sources.find((source) => source.source === 'Project')!;
    expect(project.sql).toContain(
      'lower(identities.id::text)=lower(r.owner::text)'
    );
    expect(project.sql).toContain('unnest(r.members)');
    const exported = project.project(
      {
        id: projectId,
        isOwner: false,
        isCreator: false,
        name: 'Shared work',
        description: 'Description',
        appScope: 'project-planning',
        isPublic: false,
        requireHumanApproval: true,
        startDate: '2025-01-01T00:00:00Z',
        endDate: null,
        status: 'active',
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
        deletedAt: null,
      },
      accountId
    );
    expect(exported).toMatchObject({ accountRole: 'member' });
    expect(exported).not.toHaveProperty('owner');
    expect(exported).not.toHaveProperty('members');
  });

  it('limits personal notes to their author and adds project and task titles', () => {
    const note = sources.find((source) => source.source === 'TaskNote')!;
    expect(note.sql).toContain(
      'lower(identities.id::text)=lower(r."profileId"::text)'
    );
    expect(note.sql).toContain('CASE WHEN (EXISTS');
    expect(note.sql).toContain('ELSE NULL END AS "projectTitle"');
    expect(note.sql).toContain('ELSE NULL END AS "taskTitle"');
    const exported = note.project(
      {
        id: '55555555-5555-4555-8555-555555555555',
        taskId,
        projectId,
        content: 'My note',
        createdAt: '2025-01-01T00:00:00Z',
        analysis: null,
        updatedAt: '2025-01-01T00:00:00Z',
        deletedAt: null,
        projectAccessible: true,
        projectTitle: 'Build',
        taskTitle: 'Foundation',
      },
      accountId
    );
    expect(exported).toMatchObject({
      projectTitle: 'Build',
      taskTitle: 'Foundation',
      taskId,
      projectId,
    });
    expect(exported).not.toHaveProperty('profileId');
  });

  it('keeps an author’s own task note after access revocation while redacting team titles', () => {
    const note = sources.find((source) => source.source === 'TaskNote')!;
    expect(note.sql).toContain(') OR (EXISTS');
    const exported = note.project(
      {
        id: '55555555-5555-4555-8555-555555555555',
        taskId,
        projectId,
        content: 'My note remains portable',
        createdAt: '2025-01-01T00:00:00Z',
        analysis: null,
        updatedAt: '2025-01-01T00:00:00Z',
        deletedAt: null,
        projectAccessible: false,
        projectTitle: null,
        taskTitle: null,
      },
      accountId
    );
    expect(exported).toMatchObject({
      content: 'My note remains portable',
      projectId,
      taskId,
      projectReferenceAccess: 'restricted',
      taskReferenceAccess: 'restricted',
    });
    expect(exported).not.toHaveProperty('projectTitle');
    expect(exported).not.toHaveProperty('taskTitle');
  });

  it('omits invitation credentials and Nexus private storage or signature fields', () => {
    const invite = sources.find((source) => source.source === 'ProjectInvite')!;
    const drawing = sources.find((source) => source.source === 'NexusDrawing')!;
    const order = sources.find(
      (source) => source.source === 'NexusChangeOrder'
    )!;
    expect(invite.sql).not.toContain('r."email"');
    expect(invite.sql).not.toContain('r."token"');
    expect(drawing.sql).not.toContain('r."storageKey"');
    expect(order.sql).not.toContain('r."signatures"');
  });

  it('includes soft-deleted rows with deletion timestamps and rejects malformed values', () => {
    const task = sources.find((source) => source.source === 'Task')!;
    expect(task.sql).not.toContain('deletedAt" IS NULL');
    expect(() => task.project({ id: 'bad' }, accountId)).toThrow(
      'PROJECT_EXPORT_INVALID_ID'
    );
  });
});
