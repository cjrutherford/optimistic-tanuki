#!/usr/bin/env bash
# Bound registry outages without exposing the token in arguments or output.
set -euo pipefail
set +x
: "${DOCKERHUB_USERNAME:?Docker Hub username is required}"
: "${DOCKERHUB_TOKEN:?Docker Hub token is required}"
for attempt in 1 2 3 4; do
  if printf '%s\n' "$DOCKERHUB_TOKEN" | timeout 60s docker login docker.io --username "$DOCKERHUB_USERNAME" --password-stdin; then
    exit 0
  fi
  if [ "$attempt" -lt 4 ]; then
    echo "Docker Hub login attempt $attempt failed; retrying in $((attempt * 10))s." >&2
    sleep "$((attempt * 10))"
  fi
done
echo 'Docker Hub login failed after four attempts.' >&2
exit 1
