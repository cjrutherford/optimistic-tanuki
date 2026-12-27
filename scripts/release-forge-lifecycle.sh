#!/usr/bin/env bash
set -euo pipefail
[[ ${E2E_COMPOSE_PROJECT:-} =~ ^ot-e2e-(ci|local)-[a-z0-9-]+$ ]] || exit 2
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false
export DIRECTORY_ACCOUNT_DELETION_SECRET=$(openssl rand -hex 32)
compose=(docker compose -p "$E2E_COMPOSE_PROJECT" --profile forgeofwill --profile local-hub -f e2e/docker-compose.e2e-stack.yaml -f e2e/docker-compose.release-lifecycle.yaml)
if [[ ${GITHUB_ACTIONS:-} == true ]]; then
  services=$(mktemp)
  trap 'rm -f "$services"' EXIT
  printf "%s\n" assets app-configurator payments classifieds workspace local-hub videos >"$services"
  E2E_FORGE_LIFECYCLE=true bash scripts/pull-e2e-images.sh "$services"
fi
# Do not recreate the original seeded DB. Qualify logging on this disposable DB only.
"${compose[@]}" exec -T db psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
ALTER SYSTEM SET log_min_messages = 'fatal';
ALTER SYSTEM SET log_min_error_statement = 'panic';
SELECT pg_reload_conf();
SQL
pnpm exec nx build directory
"${compose[@]}" up -d --no-deps --wait directory-db
port=$("${compose[@]}" port directory-db 5432)
[[ $port =~ ^127\.0\.0\.1:[0-9]+$ ]] || exit 1
DIRECTORY_DATABASE_URL="postgres://postgres:postgres@$port/ot_directory" DIRECTORY_RECEIPT_CAPACITY=4 pnpm exec nx run directory:typeorm:migration:run
"${compose[@]}" run --rm --no-deps directory-migrate
"${compose[@]}" run --rm --no-deps account-lifecycle-storage-init
"${compose[@]}" up -d --no-deps --no-build --wait social project-planning assets app-configurator payments classifieds workspace local-hub forgeofwill authentication
"${compose[@]}" up -d --no-deps --no-build --wait directory videos browser-boundary-relay gateway
node scripts/release-e2e.mjs forgeofwill-e2e lifecycle
