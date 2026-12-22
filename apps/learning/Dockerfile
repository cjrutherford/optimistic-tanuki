# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
FROM mirror.gcr.io/library/node:24-alpine AS builder

WORKDIR /usr/src/app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs ./libs
COPY apps/learning ./apps/learning
# The post-build service worker fix below lives here, so the build needs it.
COPY scripts/prune-ngsw-phantoms.mjs ./scripts/prune-ngsw-phantoms.mjs
ARG GIT_SHA=unknown
RUN pnpm exec nx build learning --configuration=production
# The service worker manifest can pick up a CSS file emitted for the server
# bundle, which the browser can never fetch. Left in, the prefetch hash check
# fails, the worker never finishes starting, and every request it handles hangs.
# See scripts/prune-ngsw-phantoms.mjs.
# Run directly rather than through nx: nx reports a failing run-commands as a
# warning and still exits zero, so a broken fix here would sail past the build.
RUN node scripts/prune-ngsw-phantoms.mjs dist/apps/learning/browser

FROM mirror.gcr.io/library/node:24-alpine

RUN apk add --no-cache dumb-init

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /usr/src/app/package.json ./
COPY --from=builder /usr/src/app/pnpm-lock.yaml ./
COPY --from=builder /usr/src/app/pnpm-workspace.yaml ./

# No nodemon: the entrypoint runs node directly. Installing it also used -w,
# which mutates the workspace package graph inside the image build.
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --frozen-lockfile

ARG GIT_SHA=unknown
ENV GIT_SHA=${GIT_SHA}

COPY --from=builder /usr/src/app/dist/apps/learning ./dist/apps/learning

RUN echo '#!/bin/sh' > /docker-entrypoint.sh && \
    echo 'if [ "$NODE_ENV" = "development" ]; then' >> /docker-entrypoint.sh && \
    echo '  STARTUP_TIME=$(date -u +"%Y-%m-%dT%H:%M:%SZ")' >> /docker-entrypoint.sh && \
    echo '  for f in $(find /app/dist/apps/learning/browser -name "index.html"); do' >> /docker-entrypoint.sh && \
    echo '    sed -i "s|<head>|<head><script>window.__env__ = { GIT_SHA: \"$GIT_SHA\", STARTUP_TIME: \"$STARTUP_TIME\", NODE_ENV: \"$NODE_ENV\" };</script>|g" "$f"' >> /docker-entrypoint.sh && \
    echo '  done' >> /docker-entrypoint.sh && \
    echo 'fi' >> /docker-entrypoint.sh && \
    echo 'exec "$@"' >> /docker-entrypoint.sh && \
    chmod +x /docker-entrypoint.sh

EXPOSE 4000

ENTRYPOINT ["/docker-entrypoint.sh"]

CMD ["dumb-init", "node", "/app/dist/apps/learning/server/server.mjs"]
