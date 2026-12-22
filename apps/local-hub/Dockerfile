# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
# Stage 1: Build the Angular SSR application
FROM mirror.gcr.io/library/node:24-alpine as builder

WORKDIR /usr/src/app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs ./libs
COPY apps/local-hub ./apps/local-hub
COPY scripts/rr12-deployment-manifest.mjs ./scripts/rr12-deployment-manifest.mjs
ARG GIT_SHA=unknown
ARG GITHUB_RUN_ID=
ARG GITHUB_RUN_ATTEMPT=

RUN pnpm exec nx build local-hub --configuration=production
RUN if [ -n "$GITHUB_RUN_ID" ] && [ -n "$GITHUB_RUN_ATTEMPT" ]; then \
      node scripts/rr12-deployment-manifest.mjs \
        --app local-hub \
        --browser-dir dist/apps/local-hub/browser \
        --source-revision "$GIT_SHA" \
        --run-id "$GITHUB_RUN_ID" \
        --run-attempt "$GITHUB_RUN_ATTEMPT"; \
    else \
      node scripts/rr12-deployment-manifest.mjs \
        --app local-hub \
        --browser-dir dist/apps/local-hub/browser \
        --source-revision "$GIT_SHA"; \
    fi

# Stage 2: Runtime image
FROM mirror.gcr.io/library/node:24-alpine
RUN apk add --no-cache dumb-init

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /usr/src/app/package.json ./
COPY --from=builder /usr/src/app/pnpm-lock.yaml ./
COPY --from=builder /usr/src/app/pnpm-workspace.yaml ./

RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --frozen-lockfile && pnpm add -w nodemon

ARG GIT_SHA=unknown
ENV GIT_SHA=${GIT_SHA}

COPY --from=builder /usr/src/app/dist/apps/local-hub ./dist/apps/local-hub

RUN echo '#!/bin/sh' > /docker-entrypoint.sh && \
    echo 'if [ "$NODE_ENV" = "development" ]; then' >> /docker-entrypoint.sh && \
    echo '  STARTUP_TIME=$(date -u +"%Y-%m-%dT%H:%M:%SZ")' >> /docker-entrypoint.sh && \
    echo '  for f in $(find /app/dist/apps/local-hub/browser -name "index.html"); do' >> /docker-entrypoint.sh && \
    echo '    sed -i "s|<head>|<head><script>window.__env__ = { GIT_SHA: \"$GIT_SHA\", STARTUP_TIME: \"$STARTUP_TIME\", NODE_ENV: \"$NODE_ENV\" };</script>|g" "$f"' >> /docker-entrypoint.sh && \
    echo '  done' >> /docker-entrypoint.sh && \
    echo 'fi' >> /docker-entrypoint.sh && \
    echo 'exec "$@"' >> /docker-entrypoint.sh && \
    chmod +x /docker-entrypoint.sh

EXPOSE 4000

ENTRYPOINT ["/docker-entrypoint.sh"]

CMD ["node", "/app/dist/apps/local-hub/server/server.mjs"]
