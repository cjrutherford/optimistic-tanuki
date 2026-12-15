#!/bin/bash
set -euo pipefail

# Usage: scripts/seed-app-scopes.sh
# Expects POSTGRES_HOST, POSTGRES_PORT, POSTGRES_USER, POSTGRES_PASSWORD to be set in the environment.
# Will connect to the ot_permissions database by default.

POSTGRES_HOST=${POSTGRES_HOST:-127.0.0.1}
POSTGRES_PORT=${POSTGRES_PORT:-5432}
POSTGRES_USER=${POSTGRES_USER:-postgres}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-postgres}
POSTGRES_DB=${POSTGRES_DB:-ot_permissions}
AUTHENTICATION_DB=${AUTHENTICATION_DB:-ot_authentication}
PROFILE_DB=${PROFILE_DB:-ot_profile}
SKIP_PERMISSION_USER_ASSIGNMENTS=${SKIP_PERMISSION_USER_ASSIGNMENTS:-false}
RUN_MIGRATIONS=${RUN_MIGRATIONS:-false}

if ! command -v psql >/dev/null 2>&1; then
  echo "psql not found in PATH. Please install the Postgres client." >&2
  exit 1
fi

export PGPASSWORD="$POSTGRES_PASSWORD"

resolve_profile_id() {
  local email="$1"
  local app_scope="$2"
  local user_id

  user_id=$(psql -tA -v ON_ERROR_STOP=1 \
    -v "email=$email" \
    -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$AUTHENTICATION_DB" <<'SQL'
SELECT id FROM user_entity WHERE email = :'email' LIMIT 1;
SQL
  )
  user_id=$(printf '%s' "$user_id" | tr -d '[:space:]')

  if [ -z "$user_id" ]; then
    return 0
  fi

  psql -tA -v ON_ERROR_STOP=1 \
    -v "user_id=$user_id" \
    -v "app_scope=$app_scope" \
    -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$PROFILE_DB" <<'SQL' \
    | tr -d '[:space:]'
SELECT id FROM profile
WHERE "userId" = :'user_id'
  AND "appScope" = :'app_scope'
ORDER BY created_at DESC
LIMIT 1;
SQL
}

seed_role_assignment() {
  local email="$1"
  local role_name="$2"
  local app_scope="$3"
  local profile_id

  profile_id=$(resolve_profile_id "$email" "$app_scope")
  if [ -z "$profile_id" ]; then
    echo "Skipping role assignment for $email in $app_scope: scoped profile not found."
    return 0
  fi

  psql -v ON_ERROR_STOP=1 \
    -v "profile_id=$profile_id" \
    -v "role_name=$role_name" \
    -v "app_scope=$app_scope" \
    -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
INSERT INTO "role_assignment" ("profileId", "roleId", "appScopeId", "created_at")
SELECT
  :'profile_id',
  r.id,
  s.id,
  NOW()
FROM "role" r
JOIN "app_scope" s ON s.name = :'app_scope'
WHERE r.name = :'role_name'
  AND NOT EXISTS (
    SELECT 1 FROM "role_assignment" ra
    WHERE ra."profileId" = :'profile_id'
      AND ra."roleId" = r.id
      AND ra."appScopeId" = s.id
  )
ON CONFLICT DO NOTHING;
SQL
}

ensure_permissions_schema() {
  if psql -tAc "SELECT to_regclass('public.app_scope')" \
    -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" |
    grep -q 'app_scope'; then
    return 0
  fi

  if [ "$RUN_MIGRATIONS" != "true" ]; then
    echo "Permissions schema missing in $POSTGRES_DB." >&2
    echo "Re-run with RUN_MIGRATIONS=true to automatically apply migrations, or run migrations manually first." >&2
    exit 1
  fi

  echo "Permissions schema missing in $POSTGRES_DB. Running permissions migrations first..."

  ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
  if [ ! -d "$ROOT_DIR/node_modules" ]; then
    echo "Installing dependencies required for permission migrations..."
    (cd "$ROOT_DIR" && corepack enable && pnpm install --frozen-lockfile)
  fi

  (
    cd "$ROOT_DIR/apps/permissions"
    export TS_NODE_PROJECT=./tsconfig.app.json
    export POSTGRES_DB="$POSTGRES_DB"
    node -r ts-node/register -r tsconfig-paths/register \
      "$ROOT_DIR/node_modules/typeorm/cli.js" \
      -d ./src/app/staticDatabase.ts migration:run
  )
}

echo "Seeding app scopes into database: $POSTGRES_DB on $POSTGRES_HOST:$POSTGRES_PORT"
ensure_permissions_schema

psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
INSERT INTO "app_scope" ("name", "description", "active") VALUES
('global', 'Global scope - applies across all applications', true),
('forgeofwill', 'Forge of Will application', true),
('client-interface', 'Main client interface', true),
('finance', 'Finance application', true),
('digital-homestead', 'Digital Homestead application', true),
('christopherrutherford-net', 'Personal website', true),
('blogging', 'Blogging platform', true),
('project-planning', 'Project planning application', true),
('assets', 'Assets service', true),
('social', 'Social features', true),
('authentication', 'Authentication service', true),
('profile', 'Profile service', true),
('local-hub', 'Local Hub - classifieds, communities, and city pages', true),
('video-client', 'Video platform and channel communities', true),
('business-site', 'Business site and client portal', true),
('configurable-client', 'Configurable client application', true)
ON CONFLICT ("name") DO UPDATE SET
  "description" = EXCLUDED."description",
  "active" = EXCLUDED."active";
SQL

psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('digital_grange_moderator', 'Review Digital Grange reports and manage topics', (SELECT id FROM app_scope WHERE name='digital-homestead')),
  ('digital_homesteader', 'Manage own profile and blog posts from Digital Homestead', (SELECT id FROM app_scope WHERE name = 'digital-homestead')),
  ('digital_follower', 'Follower: read profiles and social content for Digital Homestead', (SELECT id FROM app_scope WHERE name = 'digital-homestead'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('client_profile_owner', 'Owner of profile data via client-interface', (SELECT id FROM app_scope WHERE name = 'client-interface')),
  ('client_follower', 'Follower role for client-interface (view/subscribe)', (SELECT id FROM app_scope WHERE name = 'client-interface')),
  ('client_asset_manager', 'Manage own assets via client-interface', (SELECT id FROM app_scope WHERE name = 'client-interface'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('finance_member', 'Finance member with workspace read access and limited contribution rights', (SELECT id FROM app_scope WHERE name = 'finance')),
  ('finance_bookkeeper', 'Finance operator for transaction, import, and reconciliation work', (SELECT id FROM app_scope WHERE name = 'finance')),
  ('finance_manager', 'Finance manager for accounts, budgets, recurring flows, and onboarding', (SELECT id FROM app_scope WHERE name = 'finance')),
  ('finance_admin', 'Finance administrator with tenant and member management authority', (SELECT id FROM app_scope WHERE name = 'finance'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('forgeofwill_planner', 'Project planner role for Forge of Will (project-planning)', (SELECT id FROM app_scope WHERE name = 'forgeofwill')),
  ('forgeofwill_profile_owner', 'Profile owner role for Forge of Will (profile integration)', (SELECT id FROM app_scope WHERE name = 'forgeofwill'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('blog_author', 'Author role for blogging', (SELECT id FROM app_scope WHERE name = 'blogging')),
  ('blog_reader', 'Reader role for blogging', (SELECT id FROM app_scope WHERE name = 'blogging'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('asset_owner', 'Owner of assets', (SELECT id FROM app_scope WHERE name = 'assets'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('social_user', 'Social user (follow/post)', (SELECT id FROM app_scope WHERE name = 'social'))
ON CONFLICT ("name") DO NOTHING;

-- Local Hub roles
INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('local_hub_member', 'Local Hub community member with classifieds access', (SELECT id FROM app_scope WHERE name = 'local-hub')),
  ('local_hub_community_poster', 'Community-scoped poster for local-hub communities', (SELECT id FROM app_scope WHERE name = 'local-hub'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('video_client_member', 'Standard member for the video platform community experience', (SELECT id FROM app_scope WHERE name = 'video-client')),
  ('video_channel_creator', 'Creator role for managing a video channel, schedule, and live feed', (SELECT id FROM app_scope WHERE name = 'video-client'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('business_site_owner', 'Business workspace owner for site configuration and portal management', (SELECT id FROM app_scope WHERE name = 'business-site')),
  ('business_site_client', 'Business-site client account with scoped portal access', (SELECT id FROM app_scope WHERE name = 'business-site'))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('configurable_client_owner', 'Configurable-client workspace owner for app configuration', (SELECT id FROM app_scope WHERE name = 'configurable-client'))
ON CONFLICT ("name") DO NOTHING;


-- Global scope roles
INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('owner_console_owner', 'Owner console administrator with full permissions', (SELECT id FROM app_scope WHERE name = 'global')),
  ('global_admin', 'Global administrator with elevated permissions', (SELECT id FROM app_scope WHERE name = 'global')),
  ('system_admin', 'System administrator with full system access', (SELECT id FROM app_scope WHERE name = 'global')),
  ('standard_user', 'Standard user with basic permissions', (SELECT id FROM app_scope WHERE name = 'global'))
ON CONFLICT ("name") DO NOTHING;

-- Standard user roles for each app scope
INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('forgeofwill_standard_user', 'Standard user for Forge of Will', (SELECT id FROM app_scope WHERE name = 'forgeofwill')),
  ('client_interface_user', 'Standard user for client interface', (SELECT id FROM app_scope WHERE name = 'client-interface')),
  ('digital_standard_user', 'Standard user for Digital Homestead', (SELECT id FROM app_scope WHERE name = 'digital-homestead')),
  ('christopherrutherford_standard_user', 'Standard user for Christopher Rutherford site', (SELECT id FROM app_scope WHERE name = 'christopherrutherford-net')),
  ('christopherrutherford_owner_user', 'Owner user for Christopher Rutherford site', (SELECT id FROM app_scope WHERE name = 'christopherrutherford-net')),
  ('local_hub_standard_user', 'Standard user for Local Hub', (SELECT id FROM app_scope WHERE name = 'local-hub'))
ON CONFLICT ("name") DO NOTHING;

COMMIT;
SQL

psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;

-- Keep one targetless permission per name and app scope while preserving every
-- resource-targeted permission row. Older runs attempted an unfiltered unique
-- index here, which failed as soon as the database contained two legitimate
-- target-specific rows for the same permission name.
DROP INDEX IF EXISTS permission_name_appscope_idx;

CREATE TEMP TABLE permission_targetless_aliases ON COMMIT DROP AS
SELECT duplicate.id AS duplicate_id, canonical.id AS canonical_id
FROM "permission" duplicate
JOIN LATERAL (
  SELECT candidate.id
  FROM "permission" candidate
  WHERE candidate.name = duplicate.name
    AND candidate."appScopeId" IS NOT DISTINCT FROM duplicate."appScopeId"
    AND candidate."targetId" IS NULL
  ORDER BY candidate.id
  LIMIT 1
) canonical ON canonical.id <> duplicate.id
WHERE duplicate."targetId" IS NULL;

-- A role can reference both duplicate targetless rows. Remove only the
-- duplicate link when the canonical row is already linked, then repoint all
-- remaining links before deleting the duplicate permission rows.
DELETE FROM "role_permissions" duplicate_link
USING permission_targetless_aliases alias
WHERE duplicate_link.permission_id = alias.duplicate_id
  AND EXISTS (
    SELECT 1
    FROM "role_permissions" canonical_link
    WHERE canonical_link.role_id = duplicate_link.role_id
      AND canonical_link.permission_id = alias.canonical_id
  );

WITH duplicate_links AS (
  SELECT duplicate_link.role_id,
         duplicate_link.permission_id,
         ROW_NUMBER() OVER (
           PARTITION BY duplicate_link.role_id, alias.canonical_id
           ORDER BY duplicate_link.permission_id
         ) AS duplicate_rank
  FROM "role_permissions" duplicate_link
  JOIN permission_targetless_aliases alias
    ON duplicate_link.permission_id = alias.duplicate_id
)
DELETE FROM "role_permissions" role_link
USING duplicate_links
WHERE role_link.role_id = duplicate_links.role_id
  AND role_link.permission_id = duplicate_links.permission_id
  AND duplicate_links.duplicate_rank > 1;

UPDATE "role_permissions" role_link
SET permission_id = alias.canonical_id
FROM permission_targetless_aliases alias
WHERE role_link.permission_id = alias.duplicate_id;

DELETE FROM "app_scope_permissions" duplicate_link
USING permission_targetless_aliases alias
WHERE duplicate_link.permission_id = alias.duplicate_id
  AND EXISTS (
    SELECT 1
    FROM "app_scope_permissions" canonical_link
    WHERE canonical_link.app_scope_id = duplicate_link.app_scope_id
      AND canonical_link.permission_id = alias.canonical_id
  );

WITH duplicate_scope_links AS (
  SELECT duplicate_link.app_scope_id,
         duplicate_link.permission_id,
         ROW_NUMBER() OVER (
           PARTITION BY duplicate_link.app_scope_id, alias.canonical_id
           ORDER BY duplicate_link.permission_id
         ) AS duplicate_rank
  FROM "app_scope_permissions" duplicate_link
  JOIN permission_targetless_aliases alias
    ON duplicate_link.permission_id = alias.duplicate_id
)
DELETE FROM "app_scope_permissions" scope_link
USING duplicate_scope_links
WHERE scope_link.app_scope_id = duplicate_scope_links.app_scope_id
  AND scope_link.permission_id = duplicate_scope_links.permission_id
  AND duplicate_scope_links.duplicate_rank > 1;

UPDATE "app_scope_permissions" scope_link
SET permission_id = alias.canonical_id
FROM permission_targetless_aliases alias
WHERE scope_link.permission_id = alias.duplicate_id;

DELETE FROM "permission" duplicate
USING permission_targetless_aliases alias
WHERE duplicate.id = alias.duplicate_id;

CREATE UNIQUE INDEX IF NOT EXISTS permission_name_appscope_targetless_idx
  ON "permission" (name, "appScopeId")
  WHERE "targetId" IS NULL;

-- Digital Grange has its own audience and moderator assignments.
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
SELECT 'forum.' || resource || '.' || action, grants.description, resource, action, NULL, scope.id
FROM app_scope scope
CROSS JOIN (VALUES ('thread','create','Create a forum thread'),
                   ('post','create','Post a reply'),
                   ('topic','create','Create a forum topic')) AS grants(resource,action,description)
WHERE scope.name='digital-homestead'
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES ('forum.moderate','Review Digital Grange reports','forum','moderate',NULL,(SELECT id FROM app_scope WHERE name='digital-homestead'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Profile permissions (insert once per relevant app scope)
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('profile.read', 'Read profile', 'profile', 'read', NULL, (SELECT id FROM app_scope WHERE name='client-interface')),
  ('profile.update', 'Update profile', 'profile', 'update', NULL, (SELECT id FROM app_scope WHERE name='client-interface'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Configurable-client permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('app-config.create', 'Create configurable-client app configurations', 'app-config', 'create', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('app-config.read', 'Read configurable-client app configurations', 'app-config', 'read', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('app-config.update', 'Update configurable-client app configurations', 'app-config', 'update', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('app-config.delete', 'Delete configurable-client app configurations', 'app-config', 'delete', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('blog.post.read', 'Read configurable-client Blog posts and catalogs', 'blog.post', 'read', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('blog.post.create', 'Create configurable-client Blog posts and catalogs', 'blog.post', 'create', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('blog.post.update', 'Update configurable-client Blog posts', 'blog.post', 'update', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('blog.post.delete', 'Delete configurable-client Blog posts', 'blog.post', 'delete', NULL, (SELECT id FROM app_scope WHERE name='configurable-client')),
  ('blog.post.publish', 'Publish configurable-client Blog posts', 'blog.post', 'publish', NULL, (SELECT id FROM app_scope WHERE name='configurable-client'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Also add profile-scoped permission entries (same names) for the profile service app scope
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('profile.read', 'Read profile (profile service)', 'profile', 'read', NULL, (SELECT id FROM app_scope WHERE name='profile')),
  ('profile.update', 'Update profile (profile service)', 'profile', 'update', NULL, (SELECT id FROM app_scope WHERE name='profile'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Asset permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('asset.create', 'Create asset', 'asset', 'create', NULL, (SELECT id FROM app_scope WHERE name='client-interface')),
  ('asset.read',   'Read asset',   'asset', 'read',   NULL, (SELECT id FROM app_scope WHERE name='client-interface')),
  ('asset.update', 'Update asset', 'asset', 'update', NULL, (SELECT id FROM app_scope WHERE name='client-interface')),
  ('asset.delete', 'Delete asset', 'asset', 'delete', NULL, (SELECT id FROM app_scope WHERE name='client-interface'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Finance permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('finance.account.create', 'Create finance account', 'finance.account', 'create', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.account.read', 'Read finance account', 'finance.account', 'read', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.account.update', 'Update finance account', 'finance.account', 'update', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.account.delete', 'Delete finance account', 'finance.account', 'delete', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.transaction.create', 'Create finance transaction', 'finance.transaction', 'create', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.transaction.read', 'Read finance transaction', 'finance.transaction', 'read', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.transaction.update', 'Update finance transaction', 'finance.transaction', 'update', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.transaction.delete', 'Delete finance transaction', 'finance.transaction', 'delete', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.inventory.create', 'Create finance inventory item', 'finance.inventory', 'create', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.inventory.read', 'Read finance inventory item', 'finance.inventory', 'read', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.inventory.update', 'Update finance inventory item', 'finance.inventory', 'update', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.inventory.delete', 'Delete finance inventory item', 'finance.inventory', 'delete', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.budget.create', 'Create finance budget', 'finance.budget', 'create', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.budget.read', 'Read finance budget', 'finance.budget', 'read', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.budget.update', 'Update finance budget', 'finance.budget', 'update', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.budget.delete', 'Delete finance budget', 'finance.budget', 'delete', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.recurring.create', 'Create finance recurring item', 'finance.recurring', 'create', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.recurring.read', 'Read finance recurring item', 'finance.recurring', 'read', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.recurring.update', 'Update finance recurring item', 'finance.recurring', 'update', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.recurring.delete', 'Delete finance recurring item', 'finance.recurring', 'delete', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.summary.read', 'Read finance workspace summary and work queues', 'finance.summary', 'read', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.bank.manage', 'Manage finance bank connections', 'finance.bank', 'manage', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.onboarding.manage', 'Bootstrap and manage finance onboarding', 'finance.onboarding', 'manage', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.tenant.manage', 'Manage finance tenants', 'finance.tenant', 'manage', NULL, (SELECT id FROM app_scope WHERE name='finance')),
  ('finance.member.manage', 'Manage finance tenant members', 'finance.member', 'manage', NULL, (SELECT id FROM app_scope WHERE name='finance'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Reaction permissions for client-interface scope (mapped from social)
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('social.reaction.create', 'Create reaction', 'reaction', 'create', NULL, (SELECT id FROM app_scope WHERE name='client-interface')),
  ('social.reaction.read',   'Read reaction',   'reaction', 'read',   NULL, (SELECT id FROM app_scope WHERE name='client-interface'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Blogging permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('blog.post.create', 'Create blog post', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='blogging')),
  ('blog.post.read',   'Read blog post',   'post', 'read',   NULL, (SELECT id FROM app_scope WHERE name='blogging')),
  ('blog.post.update', 'Update blog post', 'post', 'update', NULL, (SELECT id FROM app_scope WHERE name='blogging')),
  ('blog.post.delete', 'Delete blog post', 'post', 'delete', NULL, (SELECT id FROM app_scope WHERE name='blogging'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Project / planning permissions (forgeofwill / project-planning)
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('project.create', 'Create project', 'project', 'create', NULL, (SELECT id FROM app_scope WHERE name='project-planning')),
  ('project.read',   'Read project',   'project', 'read',   NULL, (SELECT id FROM app_scope WHERE name='project-planning')),
  ('project.update', 'Update project', 'project', 'update', NULL, (SELECT id FROM app_scope WHERE name='project-planning')),
  ('task.create',    'Create task',    'task', 'create', NULL, (SELECT id FROM app_scope WHERE name='project-planning')),
  ('task.read',      'Read task',      'task', 'read',   NULL, (SELECT id FROM app_scope WHERE name='project-planning')),
  ('task.update',    'Update task',    'task', 'update', NULL, (SELECT id FROM app_scope WHERE name='project-planning'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Social permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('social.follow', 'Follow/unfollow users', 'follow', 'create', NULL, (SELECT id FROM app_scope WHERE name='social')),
  ('social.post.create', 'Create social post', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='social')),
  ('social.post.read',   'Read social post',   'post', 'read',   NULL, (SELECT id FROM app_scope WHERE name='social'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Reaction permissions for social scope
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('social.reaction.create', 'Create reaction', 'reaction', 'create', NULL, (SELECT id FROM app_scope WHERE name='social')),
  ('social.reaction.read',   'Read reaction',   'reaction', 'read',   NULL, (SELECT id FROM app_scope WHERE name='social'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Global scope permissions for owner-console registered users
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('profile.read', 'Read profile (global)', 'profile', 'read', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('profile.update', 'Update profile (global)', 'profile', 'update', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('profile.delete', 'Delete profile (global)', 'profile', 'delete', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('asset.create', 'Create asset (global)', 'asset', 'create', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('asset.read', 'Read asset (global)', 'asset', 'read', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('asset.update', 'Update asset (global)', 'asset', 'update', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('asset.delete', 'Delete asset (global)', 'asset', 'delete', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('social.follow', 'Follow/unfollow users (global)', 'follow', 'create', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('social.post.create', 'Create social post (global)', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('social.post.read', 'Read social post (global)', 'post', 'read', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('social.post.update', 'Update social post (global)', 'post', 'update', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('social.post.delete', 'Delete social post (global)', 'post', 'delete', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('blog.post.create', 'Create blog post (global)', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('blog.post.read', 'Read blog post (global)', 'post', 'read', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('blog.post.update', 'Update blog post (global)', 'post', 'update', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('blog.post.delete', 'Delete blog post (global)', 'post', 'delete', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('project.create', 'Create project (global)', 'project', 'create', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('project.read', 'Read project (global)', 'project', 'read', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('project.update', 'Update project (global)', 'project', 'update', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('project.delete', 'Delete project (global)', 'project', 'delete', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('task.create', 'Create task (global)', 'task', 'create', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('task.read', 'Read task (global)', 'task', 'read', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('task.update', 'Update task (global)', 'task', 'update', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('task.delete', 'Delete task (global)', 'task', 'delete', NULL, (SELECT id FROM app_scope WHERE name='global')),
  ('videos.video.update', 'Monitor and retry video processing (global owner)', 'videos.video', 'update', NULL, (SELECT id FROM app_scope WHERE name='global'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Forgeofwill scope permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('profile.read', 'Read profile (forgeofwill)', 'profile', 'read', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('profile.update', 'Update profile (forgeofwill)', 'profile', 'update', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('asset.create', 'Create asset (forgeofwill)', 'asset', 'create', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('asset.read', 'Read asset (forgeofwill)', 'asset', 'read', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('asset.update', 'Update asset (forgeofwill)', 'asset', 'update', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('asset.delete', 'Delete asset (forgeofwill)', 'asset', 'delete', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('social.post.create', 'Create social post (forgeofwill)', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill')),
  ('social.post.read', 'Read social post (forgeofwill)', 'post', 'read', NULL, (SELECT id FROM app_scope WHERE name='forgeofwill'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Local Hub scope permissions (classifieds, community management)
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('classified.create', 'Create classified ad', 'classified', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('classified.read', 'Read classified ad', 'classified', 'read', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('classified.update', 'Update classified ad', 'classified', 'update', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('classified.delete', 'Delete classified ad', 'classified', 'delete', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('community.join', 'Join community', 'community', 'join', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('community.leave', 'Leave community', 'community', 'leave', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('community.read', 'Read community', 'community', 'read', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('community.create', 'Create community', 'community', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('asset.create', 'Create asset (local-hub)', 'asset', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('business.create', 'Create business page', 'business', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('business.update', 'Update business page', 'business', 'update', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('election.vote', 'Vote in community elections', 'election', 'vote', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('election.nominate', 'Nominate in community elections', 'election', 'nominate', NULL, (SELECT id FROM app_scope WHERE name='local-hub'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Local Hub social permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('social.follow', 'Follow/unfollow users (local-hub)', 'follow', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.post.create', 'Create social post (local-hub)', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.post.read', 'Read social post (local-hub)', 'post', 'read', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.post.update', 'Update social post (local-hub)', 'post', 'update', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.post.delete', 'Delete social post (local-hub)', 'post', 'delete', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.comment.create', 'Create comment (local-hub)', 'comment', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.vote.create', 'Vote (local-hub)', 'vote', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.reaction.create', 'Create reaction (local-hub)', 'reaction', 'create', NULL, (SELECT id FROM app_scope WHERE name='local-hub')),
  ('social.reaction.read', 'Read reaction (local-hub)', 'reaction', 'read', NULL, (SELECT id FROM app_scope WHERE name='local-hub'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Business-site permissions
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('app-config.read', 'Read business site configuration', 'app-config', 'read', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('app-config.update', 'Update business site configuration', 'app-config', 'update', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('business-site.catalog.update', 'Update business-site catalog source', 'business-site.catalog', 'update', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('store.product.view', 'View workspace Store products and catalogs', 'store.product', 'read', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('store.product.create', 'Create workspace Store products and catalogs', 'store.product', 'create', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('store.product.update', 'Update workspace Store products', 'store.product', 'update', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('store.product.delete', 'Delete workspace Store products', 'store.product', 'delete', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('blog.post.read', 'Read workspace Blog posts and catalogs', 'blog.post', 'read', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('blog.post.create', 'Create workspace Blog posts and catalogs', 'blog.post', 'create', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('blog.post.update', 'Update workspace Blog posts', 'blog.post', 'update', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('blog.post.delete', 'Delete workspace Blog posts', 'blog.post', 'delete', NULL, (SELECT id FROM app_scope WHERE name='business-site')),
  ('blog.post.publish', 'Publish workspace Blog posts', 'blog.post', 'publish', NULL, (SELECT id FROM app_scope WHERE name='business-site'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- Map permissions to roles (role_permissions)
-- Note: when mapping, choose the permission row that matches the role's app scope.
-- digital_homesteader (digital-homestead scope) should map to blogging permissions (blogging scope)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name = 'profile.read' AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='digital-homestead')
WHERE r.name = 'digital_homesteader'
ON CONFLICT DO NOTHING;

-- digital_homesteader blog mapping
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('blog.post.create', 'blog.post.read', 'blog.post.update', 'blog.post.delete') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='blogging')
WHERE r.name = 'digital_homesteader'
ON CONFLICT DO NOTHING;

-- digital_follower
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('profile.read','blog.post.read','social.post.read') AND (
    (p.name = 'profile.read' AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='digital-homestead'))
    OR (p.name <> 'profile.read')
)
WHERE r.name = 'digital_follower'
ON CONFLICT DO NOTHING;

-- client_profile_owner (use client-interface profile permissions)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('profile.read', 'profile.update') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='client-interface')
WHERE r.name = 'client_profile_owner'
ON CONFLICT DO NOTHING;

-- client_follower
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name = 'profile.read' AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='client-interface')
WHERE r.name = 'client_follower'
ON CONFLICT DO NOTHING;

-- client_asset_manager
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('asset.create', 'asset.read', 'asset.update', 'asset.delete') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='client-interface')
WHERE r.name = 'client_asset_manager'
ON CONFLICT DO NOTHING;

-- forgeofwill_planner (project-planning permissions)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('project.create', 'project.read', 'project.update', 'task.create', 'task.read', 'task.update') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='project-planning')
WHERE r.name = 'forgeofwill_planner'
ON CONFLICT DO NOTHING;

-- forgeofwill_profile_owner (use profile permission rows tied to forgeofwill scope if present,
-- otherwise fall back to profile service/profile name rows - map to profile.read/profile.update with profile appScope)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('profile.read', 'profile.update') AND p."appScopeId" = (
    SELECT COALESCE(
      (SELECT id FROM app_scope WHERE name = 'forgeofwill'),
      (SELECT id FROM app_scope WHERE name = 'profile')
    )
)
WHERE r.name = 'forgeofwill_profile_owner'
ON CONFLICT DO NOTHING;

-- blogging roles
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('blog.post.create', 'blog.post.read', 'blog.post.update', 'blog.post.delete') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='blogging')
WHERE r.name = 'blog_author'
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name = 'blog.post.read' AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='blogging')
WHERE r.name = 'blog_reader'
ON CONFLICT DO NOTHING;

-- assets role
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('asset.create', 'asset.read', 'asset.update', 'asset.delete') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='assets')
WHERE r.name = 'asset_owner'
ON CONFLICT DO NOTHING;

-- social role
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('social.follow', 'social.post.create', 'social.post.read', 'social.reaction.create', 'social.reaction.read') AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='social')
WHERE r.name = 'social_user'
ON CONFLICT DO NOTHING;

-- Global scope owner roles (owner_console_owner, global_admin, system_admin) - full permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r 
CROSS JOIN permission p 
WHERE r.name IN ('owner', 'owner_console_owner', 'global_admin', 'system_admin')
  AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='global')
ON CONFLICT DO NOTHING;

-- Owner Console video processing operations
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
SELECT 'videos.video.update', 'Monitor and retry video processing', 'videos.video', 'update', NULL, scope.id
FROM app_scope scope
WHERE scope.name = 'owner-console'
  AND NOT EXISTS (
    SELECT 1
    FROM permission existing
    WHERE existing.name = 'videos.video.update'
      AND existing."appScopeId" = scope.id
  );

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name = 'videos.video.update'
  AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='owner-console')
WHERE r.name = 'owner_console_owner'
ON CONFLICT DO NOTHING;

-- Owner Console security operations
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
SELECT permission.name, permission.description, permission.resource, permission.action, NULL, scope.id
FROM (VALUES
  ('security.observability.read', 'Read public edge security telemetry', 'security.observability', 'read'),
  ('security.enforcement.manage', 'Manage public edge security enforcement', 'security.enforcement', 'manage')
) AS permission(name, description, resource, action)
CROSS JOIN app_scope scope
WHERE scope.name = 'owner-console'
  AND NOT EXISTS (
    SELECT 1 FROM "permission" existing
    WHERE existing.name = permission.name AND existing."appScopeId" = scope.id
  );

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN ('security.observability.read', 'security.enforcement.manage')
  AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='owner-console')
WHERE r.name = 'owner_console_owner'
ON CONFLICT DO NOTHING;

-- standard_user (global scope) - basic read/write permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'profile.read', 'profile.update',
  'asset.create', 'asset.read', 'asset.update',
  'social.follow', 'social.post.create', 'social.post.read',
  'social.reaction.create', 'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='global')
WHERE r.name = 'standard_user'
ON CONFLICT DO NOTHING;

-- forgeofwill_standard_user - profile and social permissions for forgeofwill scope
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'profile.read', 'profile.update',
  'asset.create', 'asset.read', 'asset.update', 'asset.delete',
  'social.post.create', 'social.post.read',
  'social.reaction.create', 'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='forgeofwill')
WHERE r.name = 'forgeofwill_standard_user'
ON CONFLICT DO NOTHING;

-- client_interface_user - basic client interface permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'profile.read', 'profile.update',
  'asset.create', 'asset.read', 'asset.update',
  'social.reaction.create', 'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='client-interface')
WHERE r.name = 'client_interface_user'
ON CONFLICT DO NOTHING;

-- client_interface_user - social permissions via social app scope
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN (
  'social.post.create',
  'social.post.read',
  'social.post.update',
  'social.post.delete',
  'social.comment.create',
  'social.vote.create',
  'social.follow',
  'social.reaction.create',
  'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='social')
WHERE r.name = 'client_interface_user'
ON CONFLICT DO NOTHING;

-- finance_member - read access plus limited account and transaction contribution
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN (
  'finance.account.read',
  'finance.transaction.read',
  'finance.inventory.read',
  'finance.inventory.create',
  'finance.inventory.update',
  'finance.inventory.delete',
  'finance.budget.read',
  'finance.budget.create',
  'finance.budget.update',
  'finance.budget.delete',
  'finance.recurring.read',
  'finance.recurring.create',
  'finance.recurring.update',
  'finance.recurring.delete',
  'finance.summary.read',
  'finance.account.create',
  'finance.account.update',
  'finance.account.delete',
  'finance.transaction.create',
  'finance.transaction.update',
  'finance.transaction.delete',
  'finance.bank.manage',
  'finance.onboarding.manage',
  'finance.tenant.manage'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='finance')
WHERE r.name = 'finance_member'
ON CONFLICT DO NOTHING;

-- finance_bookkeeper - transaction/import/reconciliation operations
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN (
  'finance.account.read',
  'finance.transaction.create',
  'finance.transaction.read',
  'finance.transaction.update',
  'finance.transaction.delete',
  'finance.inventory.read',
  'finance.budget.read',
  'finance.recurring.read',
  'finance.summary.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='finance')
WHERE r.name = 'finance_bookkeeper'
ON CONFLICT DO NOTHING;

-- finance_manager - budgeting, recurring, account setup, onboarding
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN (
  'finance.account.create',
  'finance.account.read',
  'finance.account.update',
  'finance.transaction.read',
  'finance.inventory.create',
  'finance.inventory.read',
  'finance.inventory.update',
  'finance.inventory.delete',
  'finance.budget.create',
  'finance.budget.read',
  'finance.budget.update',
  'finance.budget.delete',
  'finance.recurring.create',
  'finance.recurring.read',
  'finance.recurring.update',
  'finance.recurring.delete',
  'finance.summary.read',
  'finance.bank.manage',
  'finance.onboarding.manage'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='finance')
WHERE r.name = 'finance_manager'
ON CONFLICT DO NOTHING;

-- finance_admin - full finance permissions plus tenant/member administration
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r
JOIN permission p ON p."appScopeId" = (SELECT id FROM app_scope WHERE name='finance')
WHERE r.name = 'finance_admin'
ON CONFLICT DO NOTHING;

-- digital_standard_user - basic digital homestead permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r 
CROSS JOIN permission p 
WHERE r."appScopeId" = (SELECT id FROM app_scope WHERE name='digital-homestead')
  AND p."appScopeId" = r."appScopeId"
  AND p."targetId" IS NULL
  AND (
    (r.name = 'digital_standard_user' AND p.name IN ('profile.read','profile.update'))
    OR (r.name IN ('digital_standard_user','digital_follower','digital_homesteader','digital_grange_moderator')
        AND p.name IN ('forum.post.create','forum.thread.create'))
    OR (r.name = 'digital_grange_moderator' AND p.name IN ('forum.topic.create','forum.moderate'))
  )
ON CONFLICT DO NOTHING;

-- christopherrutherford_standard_user - basic permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r 
CROSS JOIN permission p 
WHERE r.name = 'christopherrutherford_standard_user'
  AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='christopherrutherford-net')
ON CONFLICT DO NOTHING;

-- christopherrutherford_owner_user - full permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r 
CROSS JOIN permission p 
WHERE r.name = 'christopherrutherford_owner_user'
  AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='christopherrutherford-net')
ON CONFLICT DO NOTHING;

-- local_hub_member - full classifieds, community, and social permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'classified.create',
  'classified.read',
  'classified.update',
  'classified.delete',
  'community.join',
  'community.leave',
  'community.read',
  'community.create',
  'asset.create',
  'election.vote',
  'election.nominate',
  'social.follow',
  'social.post.create',
  'social.post.read',
  'social.post.update',
  'social.post.delete',
  'social.comment.create',
  'social.vote.create',
  'social.reaction.create',
  'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='local-hub')
WHERE r.name = 'local_hub_member'
ON CONFLICT DO NOTHING;

-- local_hub_community_poster - community posting via local-hub social permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name = 'social.post.create' AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='local-hub')
WHERE r.name = 'local_hub_community_poster'
ON CONFLICT DO NOTHING;

-- local_hub_standard_user - basic read permissions + social read permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'classified.read',
  'community.read',
  'social.post.read',
  'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='local-hub')
WHERE r.name = 'local_hub_standard_user'
ON CONFLICT DO NOTHING;

-- business_site_owner - manage business site configuration
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'app-config.read',
  'app-config.update',
  'business-site.catalog.update',
  'store.product.view',
  'store.product.create',
  'store.product.update',
  'store.product.delete',
  'blog.post.read',
  'blog.post.create',
  'blog.post.update',
  'blog.post.delete',
  'blog.post.publish'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='business-site')
WHERE r.name = 'business_site_owner'
ON CONFLICT DO NOTHING;

-- configurable_client_owner - manage configurable-client app configuration
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'app-config.create',
  'app-config.read',
  'app-config.update',
  'app-config.delete',
  'blog.post.read',
  'blog.post.create',
  'blog.post.update',
  'blog.post.delete',
  'blog.post.publish'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='configurable-client')
WHERE r.name = 'configurable_client_owner'
ON CONFLICT DO NOTHING;

-- business_site_client - read business site configuration
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name = 'app-config.read' AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='business-site')
WHERE r.name = 'business_site_client'
ON CONFLICT DO NOTHING;

COMMIT;
SQL

echo "App scopes seeded."

# Seed video-client permissions
psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;
INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('videos.channel.create', 'Create a video channel community', 'videos.channel', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.channel.update', 'Update a video channel community', 'videos.channel', 'update', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.channel.delete', 'Delete a video channel community', 'videos.channel', 'delete', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.video.create', 'Create a video entry', 'videos.video', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.video.update', 'Update a video entry', 'videos.video', 'update', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.video.delete', 'Delete a video entry', 'videos.video', 'delete', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.schedule.create', 'Create a scheduled feed block', 'videos.schedule', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.schedule.update', 'Update a scheduled feed block', 'videos.schedule', 'update', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.schedule.delete', 'Delete a scheduled feed block', 'videos.schedule', 'delete', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.live.start', 'Start a live on-air session', 'videos.live', 'start', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('videos.live.stop', 'Stop a live on-air session', 'videos.live', 'stop', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('community.join', 'Join a video channel community', 'community', 'join', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('community.leave', 'Leave a video channel community', 'community', 'leave', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('community.read', 'Read a video channel community', 'community', 'read', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('social.post.create', 'Create a channel community post', 'post', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('social.post.read', 'Read a channel community post', 'post', 'read', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('social.comment.create', 'Create a channel community comment', 'comment', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('social.vote.create', 'Vote in a channel community', 'vote', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('social.reaction.create', 'Create a channel community reaction', 'reaction', 'create', NULL, (SELECT id FROM app_scope WHERE name='video-client')),
  ('social.reaction.read', 'Read a channel community reaction', 'reaction', 'read', NULL, (SELECT id FROM app_scope WHERE name='video-client'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- video_client_member - community participation permissions for channel communities
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'community.join',
  'community.leave',
  'community.read',
  'social.post.create',
  'social.post.read',
  'social.comment.create',
  'social.vote.create',
  'social.reaction.create',
  'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='video-client')
WHERE r.name = 'video_client_member'
ON CONFLICT DO NOTHING;

-- video_channel_creator - creator permissions for channel, video, schedule, live, and community participation
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r JOIN permission p ON p.name IN (
  'videos.channel.create',
  'videos.channel.update',
  'videos.channel.delete',
  'videos.video.create',
  'videos.video.update',
  'videos.video.delete',
  'videos.schedule.create',
  'videos.schedule.update',
  'videos.schedule.delete',
  'videos.live.start',
  'videos.live.stop',
  'community.join',
  'community.leave',
  'community.read',
  'social.post.create',
  'social.post.read',
  'social.comment.create',
  'social.vote.create',
  'social.reaction.create',
  'social.reaction.read'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='video-client')
WHERE r.name = 'video_channel_creator'
ON CONFLICT DO NOTHING;

COMMIT;
SQL

echo "Video-client permissions seeded."

if [ "$SKIP_PERMISSION_USER_ASSIGNMENTS" = "true" ]; then
  echo "Skipping user-based role assignments in seed-permissions.sh."
else
  # Seed role assignments for video-client users whose scoped profiles exist.
  for email in alice@example.com bob@example.com charlie@example.com; do
    seed_role_assignment "$email" 'video_channel_creator' 'video-client'
  done

  echo "Video-client role assignments seeded."

  # Seed role assignments for business-site users from their scoped profiles.
  seed_role_assignment 'owner@localbusiness.test' 'business_site_owner' 'business-site'
  seed_role_assignment 'client@localbusiness.test' 'business_site_client' 'business-site'

  echo "Business-site role assignments seeded."
fi
