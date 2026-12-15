#!/usr/bin/env bash
set -euo pipefail
export S01_CONTAINER="ot-s01-$(node -p "require('node:crypto').randomBytes(8).toString('hex')")"
docker run --rm -d --name "$S01_CONTAINER" -p 127.0.0.1::5432 \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine >/dev/null
trap 'docker stop "$S01_CONTAINER" >/dev/null' EXIT
timeout 30 bash -c 'until docker exec "$S01_CONTAINER" pg_isready -h 127.0.0.1 -U postgres >/dev/null; do sleep 1; done'
TS_NODE_PROJECT=apps/app-configurator/tsconfig.app.json \
  node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/configurable-client/workspaces.ts
