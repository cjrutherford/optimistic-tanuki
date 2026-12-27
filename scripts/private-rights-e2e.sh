#!/usr/bin/env bash
# Each spec checks its own project label, database ID, and fixed loopback ports.
set -euo pipefail
umask 077
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false HOST=127.0.0.1
case "$1" in
  n01) project=ot-df007-n01-background; suite=background-work
       export PORT=14901 E2E_DB_PORT=15561 PRIVATE_PROFILE_PORT=14902
       export PRIVATE_DBS=ot_authentication,ot_profile,ot_assets,ot_social
       services=(profile authentication) ;;
  n02) project=ot-df007-n02-session-cache; suite=session-cache
       export PORT=15001 E2E_DB_PORT=15562 PRIVATE_PROFILE_PORT=15002
       export PRIVATE_DBS=ot_authentication,ot_profile,ot_permissions
       services=(redis profile permissions authentication) ;;
  n03) project=ot-df007-n03-search-stores; suite=search-stores
       export PORT=15563 E2E_DB_PORT=15563 PRIVATE_PROFILE_PORT=15102
       export PRIVATE_DBS=ot_authentication,ot_profile,ot_permissions,ot_social,ot_forum,ot_assets,ot_videos,ot_workspace,ot_app_configurator,ot_chat_collector,ot_classifieds
       services=() ;;
  *) exit 2 ;;
esac
root="$PWD/.runtime-artifacts/account-rights/finish-sequence/$suite/runtime"
mkdir -p "$root"
out=$(mktemp -d "$root/ci-XXXXXXXX")
compose=(docker compose -p "$project" -f e2e/docker-compose.e2e-stack.yaml -f e2e/docker-compose.private-rights.yaml)
if [[ -n ${E2E_COMPOSE_PROJECT:-} ]]; then
  docker tag "$E2E_COMPOSE_PROJECT-db-setup" "$project-db-setup"
fi
for resource in container network volume; do
  flags=(-q)
  if [[ $resource == container ]]; then flags+=(-a); fi
  existing=$(docker "$resource" ls "${flags[@]}" --filter "label=com.docker.compose.project=$project")
  if [[ -n $existing ]]; then echo "Refusing to reuse $project"; exit 1; fi
done
trap '"${compose[@]}" down -v' EXIT
"${compose[@]}" up -d --wait db
"${compose[@]}" run --rm --no-deps db-setup >"$out/setup.log" 2>&1
if (( ${#services[@]} )); then
  "${compose[@]}" up -d --no-deps --no-build --wait "${services[@]}"
fi
export "${1^^}_DB_CONTAINER_ID=$("${compose[@]}" ps -q db)"
export "${1^^}_PRIVATE_MARKER=private-$1-otts-v1" "${1^^}_REPORT_PATH=$out/result.json"
if [[ $1 == n01 ]]; then
  mkdir -p "$root/storage"
  export N01_STORAGE_ROOT=$(mktemp -d "$root/storage/ci-XXXXXXXX")
elif [[ $1 == n02 ]]; then
  export REDIS_HOST=127.0.0.1 REDIS_PORT=16382 REDIS_DB=0 REDIS_PASSWORD=
  export N02_JWT_SECRET=$("${compose[@]}" config --format json | jq -er '.services.authentication.environment.JWT_SECRET')
fi
pnpm exec nx run authentication-e2e:e2e --testFile="$suite.spec.ts$" --runInBand --skip-nx-cache --excludeTaskDependencies >"$out/test.log" 2>&1
jq -e '.result == "PASS"' "$out/result.json" >/dev/null
echo "$suite passed"
