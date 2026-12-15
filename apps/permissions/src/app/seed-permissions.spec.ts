import * as fs from 'fs';
import * as path from 'path';
import { SeedData, validateSeedData } from './seed-permissions';

const seedData = require('../assets/default-permissions.json') as SeedData;

describe('permissions seed integrity', () => {
  it('keeps intake and resource management grants on the two owner roles', () => {
    for (const permission of [
      'contact-leads.read',
      'contact-leads.update',
      'contact-leads.respond',
      'store.resource.create',
      'store.resource.update',
      'store.resource.delete',
    ]) {
      expect(seedData.permissions).toContainEqual(
        expect.objectContaining({ name: permission, appScope: 'owner-console' })
      );
      const roles = seedData.role_permissions
        .filter(
          (grant) =>
            grant.permission === permission &&
            grant.permissionAppScope === 'owner-console'
        )
        .map((grant) => grant.role)
        .sort();
      expect(roles).toEqual(['owner', 'owner_console_owner']);
    }
  });

  it('seeds the directory operator permissions for the owner-console owner roles', () => {
    for (const name of [
      'directory.review',
      'directory.rights',
      'directory.operate',
      'directory.export',
    ]) {
      expect(seedData.permissions).toContainEqual(
        expect.objectContaining({ name, appScope: 'owner-console' })
      );
      for (const role of [
        'owner_console_owner',
        'owner',
        'global_admin',
        'system_admin',
      ]) {
        expect(seedData.role_permissions).toContainEqual({
          role,
          permission: name,
          permissionAppScope: 'owner-console',
        });
      }
    }
  });

  it('seeds forum moderation permissions and roles in Client Interface and Local Hub scopes', () => {
    for (const [scope, roleName] of [
      ['client-interface', 'client_interface_forum_moderator'],
      ['local-hub', 'local_hub_forum_moderator'],
    ]) {
      expect(seedData.permissions).toContainEqual(
        expect.objectContaining({ name: 'forum.moderate', appScope: scope })
      );
      expect(seedData.roles).toContainEqual(
        expect.objectContaining({ name: roleName, appScope: scope })
      );
      expect(seedData.role_permissions).toContainEqual({
        role: roleName,
        permission: 'forum.moderate',
        permissionAppScope: scope,
      });
    }

    expect(seedData.role_permissions).not.toContainEqual(
      expect.objectContaining({
        role: 'client_interface_forum_moderator',
        permissionAppScope: 'forum',
      })
    );
    expect(seedData.role_permissions).not.toContainEqual(
      expect.objectContaining({
        role: 'local_hub_forum_moderator',
        permissionAppScope: 'forum',
      })
    );
  });

  it('lets ordinary forum authors attempt only their own topic and thread deletion', () => {
    const forumAuthorParentDeletes = seedData.role_permissions
      .filter(
        (association) =>
          association.role === 'forum_user' &&
          ['forum.topic.delete', 'forum.thread.delete'].includes(
            association.permission
          )
      )
      .map((association) => association.permission)
      .sort();

    expect(forumAuthorParentDeletes).toEqual([
      'forum.thread.delete',
      'forum.topic.delete',
    ]);
    expect(seedData.role_permissions).not.toContainEqual({
      role: 'forum_user',
      permission: 'forum.topic.create',
      permissionAppScope: 'forum',
    });
  });

  it('grants Forge planners the exact delete permissions exposed by Forge project controls', () => {
    const plannerDeletePermissions = seedData.role_permissions
      .filter(
        (association) =>
          association.role === 'forgeofwill_planner' &&
          association.permission.endsWith('.delete')
      )
      .map((association) => association.permission)
      .sort();

    expect(plannerDeletePermissions).toEqual([
      'project-planning.change.delete',
      'project-planning.journal.delete',
      'project-planning.project.delete',
      'project-planning.risk.delete',
      'project-planning.task-note.delete',
      'project-planning.task-time-entry.delete',
      'project-planning.task.delete',
      'project-planning.timer.delete',
    ]);
  });

  it('seeds Local Hub asset creation only in its own app scope', () => {
    expect(seedData.permissions).toContainEqual(
      expect.objectContaining({
        name: 'asset.create',
        resource: 'asset',
        action: 'create',
        appScope: 'local-hub',
      })
    );
    expect(seedData.role_permissions).toContainEqual({
      role: 'local_hub_member',
      permission: 'asset.create',
      permissionAppScope: 'local-hub',
    });
    expect(seedData.role_permissions).not.toContainEqual(
      expect.objectContaining({
        role: 'local_hub_member',
        permission: 'asset.create',
        permissionAppScope: expect.not.stringMatching(/^local-hub$/),
      })
    );
    expect(seedData.role_permissions).not.toContainEqual(
      expect.objectContaining({
        role: 'local_hub_member',
        permission: expect.stringMatching(/^asset\.(read|update|delete)$/),
      })
    );
  });

  it('backfills asset.create onto existing Local Hub member roles idempotently', () => {
    const shellSeed = fs.readFileSync(
      path.resolve(__dirname, '../../../../scripts/seed-permissions.sh'),
      'utf8'
    );

    expect(shellSeed).toContain(
      "('asset.create', 'Create asset (local-hub)', 'asset', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub'))"
    );
    expect(shellSeed).toContain("  'asset.create',\n  'election.vote'");
    expect(shellSeed).toContain(
      "WHERE r.name = 'local_hub_member'\nON CONFLICT DO NOTHING;"
    );
    expect(shellSeed).not.toContain(
      "p.name IN ('asset.create') AND p.\"appScopeId\" = (SELECT id FROM app_scope WHERE name='client-interface')\nWHERE r.name = 'local_hub_member'"
    );
  });

  it('resolves every role-permission association to a declared role and permission scope', () => {
    const roles = new Set(
      seedData.roles.map((role: { name: string }) => role.name)
    );
    const permissions = new Set(
      seedData.permissions.map(
        (permission: { name: string; appScope?: string }) =>
          `${permission.name}\u0000${permission.appScope ?? ''}`
      )
    );
    const unresolved = seedData.role_permissions.filter(
      (association: {
        role: string;
        permission: string;
        permissionAppScope: string;
      }) =>
        !roles.has(association.role) ||
        !permissions.has(
          `${association.permission}\u0000${
            association.permissionAppScope ?? ''
          }`
        )
    );

    expect(unresolved).toEqual([]);
  });

  it('validates seed references before creating the application context', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, 'seed-permissions.ts'),
      'utf8'
    );

    expect(source.indexOf('validateSeedData(seedData)')).toBeGreaterThan(-1);
    expect(source.indexOf('validateSeedData(seedData)')).toBeLessThan(
      source.indexOf('NestFactory.createApplicationContext')
    );
  });

  it('rejects an association whose role is not declared', () => {
    const invalidSeedData: SeedData = {
      ...seedData,
      role_permissions: [
        ...seedData.role_permissions,
        {
          role: 'missing-role',
          permission: seedData.permissions[0].name,
          permissionAppScope: seedData.permissions[0].appScope ?? '',
        },
      ],
    };

    expect(() => validateSeedData(invalidSeedData)).toThrow(
      'role "missing-role" is not declared'
    );
  });

  it('rejects an association whose permission is not declared in the referenced scope', () => {
    const invalidSeedData: SeedData = {
      ...seedData,
      role_permissions: [
        ...seedData.role_permissions,
        {
          role: seedData.roles[0].name,
          permission: 'missing.permission',
          permissionAppScope: 'global',
        },
      ],
    };

    expect(() => validateSeedData(invalidSeedData)).toThrow(
      'permission "missing.permission" is not declared in app scope "global"'
    );
  });

  it('declares the configurable-client owner contract in its own app scope', () => {
    expect(seedData.app_scopes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'configurable-client', active: true }),
      ])
    );
    expect(seedData.roles).toContainEqual({
      name: 'configurable_client_owner',
      description: 'Configurable-client workspace owner for app configuration',
      appScope: 'configurable-client',
    });

    expect(
      seedData.role_permissions.filter(
        (association) => association.role === 'configurable_client_owner'
      )
    ).toEqual([
      {
        role: 'configurable_client_owner',
        permission: 'app-config.create',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'app-config.read',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'app-config.update',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'app-config.delete',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'blog.post.create',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'blog.post.read',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'blog.post.update',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'blog.post.delete',
        permissionAppScope: 'configurable-client',
      },
      {
        role: 'configurable_client_owner',
        permission: 'blog.post.publish',
        permissionAppScope: 'configurable-client',
      },
    ]);
    expect(seedData.role_permissions).not.toContainEqual(
      expect.objectContaining({
        role: 'configurable_client_owner',
        permissionAppScope: 'business-site',
      })
    );
  });

  it('grants tenant Blog publication only to the business owner in both seeds', () => {
    const permission = 'blog.post.publish';
    expect(seedData.permissions).toContainEqual(
      expect.objectContaining({
        name: permission,
        appScope: 'business-site',
        action: 'publish',
      })
    );
    expect(
      seedData.role_permissions
        .filter(
          (entry) =>
            entry.permission === permission &&
            entry.permissionAppScope === 'business-site'
        )
        .map((entry) => entry.role)
    ).toEqual(['business_site_owner']);
    const shell = fs.readFileSync(
      path.resolve(__dirname, '../../../../scripts/seed-permissions.sh'),
      'utf8'
    );
    expect(shell).toContain(
      "('blog.post.publish', 'Publish workspace Blog posts'"
    );
    expect(shell).toContain(`'blog.post.publish'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='business-site')
WHERE r.name = 'business_site_owner'`);
  });

  it('keeps the shell seed aligned with the configurable-client blog contract', () => {
    const shellSeed = fs.readFileSync(
      path.resolve(__dirname, '../../../../scripts/seed-permissions.sh'),
      'utf8'
    );

    for (const permission of [
      "('blog.post.read', 'Read configurable-client Blog posts and catalogs'",
      "('blog.post.create', 'Create configurable-client Blog posts and catalogs'",
      "('blog.post.update', 'Update configurable-client Blog posts'",
      "('blog.post.delete', 'Delete configurable-client Blog posts'",
      "('blog.post.publish', 'Publish configurable-client Blog posts'",
    ]) {
      expect(shellSeed).toContain(permission);
    }

    expect(shellSeed).toContain(
      "'blog.post.publish'\n) AND p.\"appScopeId\" = (SELECT id FROM app_scope WHERE name='configurable-client')"
    );
  });

  it('canonicalizes duplicate targetless permissions without collapsing targeted rows', () => {
    const shellSeed = fs.readFileSync(
      path.resolve(__dirname, '../../../../scripts/seed-permissions.sh'),
      'utf8'
    );

    expect(shellSeed).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS permission_name_appscope_targetless_idx'
    );
    expect(shellSeed).toContain('WHERE "targetId" IS NULL;');
    expect(shellSeed).toContain(
      'CREATE TEMP TABLE permission_targetless_aliases'
    );
    expect(shellSeed).toContain('DELETE FROM "role_permissions"');
    expect(shellSeed).toContain('UPDATE "role_permissions"');
    expect(shellSeed).toContain('DELETE FROM "permission"');
    expect(shellSeed).not.toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS permission_name_appscope_idx ON "permission" (name, "appScopeId");'
    );
    expect(shellSeed).toContain(
      'ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;'
    );
  });
});
