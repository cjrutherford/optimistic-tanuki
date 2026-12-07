#!/bin/bash
set -euo pipefail

# Usage: scripts/seed-permissions-statocyst.sh   (or: pnpm run permissions:statocyst:seed)
# Seeds the `statocyst` app scope, its permissions and the `statocyst_user` role
# into the permissions database. Idempotent: safe to run any number of times.
# Expects the permissions schema to exist (run the permissions migrations first).
# Connects with POSTGRES_HOST, POSTGRES_PORT, POSTGRES_USER, POSTGRES_PASSWORD and
# POSTGRES_DB (default ot_permissions). Assigning the role to users is separate:
# create a profile in the `statocyst` scope and add a role_assignment for it.

POSTGRES_HOST=${POSTGRES_HOST:-127.0.0.1}
POSTGRES_PORT=${POSTGRES_PORT:-5432}
POSTGRES_USER=${POSTGRES_USER:-postgres}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-postgres}
POSTGRES_DB=${POSTGRES_DB:-ot_permissions}

if ! command -v psql >/dev/null 2>&1; then
  echo "psql not found in PATH. Please install the Postgres client." >&2
  exit 1
fi

export PGPASSWORD="$POSTGRES_PASSWORD"

echo "Seeding statocyst permissions into database: $POSTGRES_DB on $POSTGRES_HOST:$POSTGRES_PORT"

psql -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
BEGIN;

INSERT INTO "app_scope" ("name", "description", "active") VALUES
('statocyst', 'Statocyst identity and library sync', true)
ON CONFLICT ("name") DO UPDATE SET
  "description" = EXCLUDED."description",
  "active" = EXCLUDED."active";

INSERT INTO "role" (name, description, "appScopeId")
VALUES
  ('statocyst_user', 'Statocyst user: own account session, devices and library sync', (SELECT id FROM app_scope WHERE name = 'statocyst'))
ON CONFLICT ("name") DO NOTHING;

-- Same index scripts/seed-permissions.sh creates; the conflict target below needs it.
CREATE UNIQUE INDEX IF NOT EXISTS permission_name_appscope_targetless_idx
  ON "permission" (name, "appScopeId")
  WHERE "targetId" IS NULL;

INSERT INTO "permission" (name, description, resource, action, "targetId", "appScopeId")
VALUES
  ('statocyst.session.read', 'Read own Statocyst session', 'statocyst.session', 'read', NULL, (SELECT id FROM app_scope WHERE name='statocyst')),
  ('statocyst.device.register', 'Register own Statocyst device', 'statocyst.device', 'register', NULL, (SELECT id FROM app_scope WHERE name='statocyst')),
  ('statocyst.device.read', 'List own Statocyst devices', 'statocyst.device', 'read', NULL, (SELECT id FROM app_scope WHERE name='statocyst')),
  ('statocyst.device.revoke', 'Revoke own Statocyst device', 'statocyst.device', 'revoke', NULL, (SELECT id FROM app_scope WHERE name='statocyst')),
  ('statocyst.library.read', 'Read own synced libraries', 'statocyst.library', 'read', NULL, (SELECT id FROM app_scope WHERE name='statocyst')),
  ('statocyst.library.write', 'Create, update and delete own synced libraries', 'statocyst.library', 'write', NULL, (SELECT id FROM app_scope WHERE name='statocyst'))
ON CONFLICT (name, "appScopeId") WHERE "targetId" IS NULL DO NOTHING;

-- statocyst_user - everything on the caller's own account (the service scopes by account)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN (
  'statocyst.session.read',
  'statocyst.device.register',
  'statocyst.device.read',
  'statocyst.device.revoke',
  'statocyst.library.read',
  'statocyst.library.write'
) AND p."appScopeId" = (SELECT id FROM app_scope WHERE name='statocyst')
WHERE r.name = 'statocyst_user'
ON CONFLICT DO NOTHING;

COMMIT;
SQL

echo "Statocyst permissions seeded."
