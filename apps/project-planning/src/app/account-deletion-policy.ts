import { generateDeletionWriteFenceSql } from '@optimistic-tanuki/storage';

// Historic callers used both account and profile UUIDs in these columns.
export const accountDeletionActorColumns: Readonly<
  Record<string, readonly string[]>
> = {
  project: ['owner', 'createdBy', 'updatedBy', 'deletedBy'],
  task: ['assignee', 'createdBy', 'updatedBy', 'deletedBy'],
  risk: ['riskOwner', 'createdBy', 'updatedBy', 'deletedBy'],
  change: ['requestor', 'approver', 'createdBy', 'updatedBy'],
  project_journal: ['profileId', 'updatedBy', 'deletedBy'],
  task_note: ['profileId', 'updatedBy', 'deletedBy'],
  task_time_entry: ['createdBy', 'updatedBy', 'deletedBy'],
  task_tag: ['createdBy', 'updatedBy', 'deletedBy'],
  task_reminder: ['requestingUserId', 'userId'],
  project_invite: ['invitedBy', 'claimedBy'],
  ai_change: ['proposedBy', 'reviewedBy'],
};
export const projectDeletionFenceSql = () =>
  generateDeletionWriteFenceSql(
    Object.entries(accountDeletionActorColumns).map(([table, names]) => ({
      table,
      identities: [
        ...names.flatMap((column) => [
          { column, kind: 'profile' as const },
          { column, kind: 'account' as const },
        ]),
        ...(table === 'project'
          ? [
              {
                column: 'members',
                kind: 'profile' as const,
                array: 'json' as const,
              },
              {
                column: 'members',
                kind: 'account' as const,
                array: 'json' as const,
              },
            ]
          : []),
      ],
    }))
  );
