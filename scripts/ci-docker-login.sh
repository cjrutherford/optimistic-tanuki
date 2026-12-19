#!/usr/bin/env bash
# Bound registry outages without exposing the token in arguments or output.
#
# Logs in to REGISTRY_HOST (GHCR unless told otherwise). In CI the credentials
# are `github.actor` and the job's GITHUB_TOKEN, which needs `packages: write`
# to push. The token travels over stdin only.
set -euo pipefail
set +x
REGISTRY_HOST="${REGISTRY_HOST:-ghcr.io}"
: "${REGISTRY_USERNAME:?Registry username is required}"
: "${REGISTRY_TOKEN:?Registry token is required}"
for attempt in 1 2 3 4; do
  if printf '%s\n' "$REGISTRY_TOKEN" | timeout 60s docker login "$REGISTRY_HOST" --username "$REGISTRY_USERNAME" --password-stdin; then
    exit 0
  fi
  if [ "$attempt" -lt 4 ]; then
    echo "Login to $REGISTRY_HOST attempt $attempt failed; retrying in $((attempt * 10))s." >&2
    sleep "$((attempt * 10))"
  fi
done
echo "Login to $REGISTRY_HOST failed after four attempts." >&2
exit 1
