# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
FROM mirror.gcr.io/library/node:24-alpine as builder

WORKDIR /usr/src/app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs ./libs
COPY apps/business-site ./apps/business-site
ARG GIT_SHA=unknown
RUN pnpm exec nx build business-site --configuration=production

FROM mirror.gcr.io/library/node:24-alpine
RUN apk add --no-cache dumb-init

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV RUN_BUSINESS_SITE_SEED_ON_STARTUP=false

COPY --from=builder /usr/src/app/package.json ./
COPY --from=builder /usr/src/app/pnpm-lock.yaml ./
COPY --from=builder /usr/src/app/pnpm-workspace.yaml ./

RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --frozen-lockfile

ARG GIT_SHA=unknown
ENV GIT_SHA=${GIT_SHA}

COPY --from=builder /usr/src/app/dist/apps/business-site ./dist/apps/business-site
COPY --from=builder /usr/src/app/apps/business-site/src/seed-business.mjs /app/seed-business.mjs
COPY --from=builder /usr/src/app/apps/business-site/src/seed-trainer.mjs /app/seed-trainer.mjs

COPY --from=builder /usr/src/app/apps/business-site/src/seed-trainer.mjs /app/apps/business-site/src/seed-trainer.mjs
COPY --from=builder /usr/src/app/apps/business-site/src/seed-business.mjs /app/apps/business-site/src/seed-business.mjs
COPY --from=builder /usr/src/app/apps/business-site/src/sample-tenants.mjs /app/sample-tenants.mjs
COPY --from=builder /usr/src/app/apps/business-site/src/sample-tenants.mjs /app/apps/business-site/src/sample-tenants.mjs

RUN echo '#!/bin/sh' > /docker-entrypoint.sh && \
    echo 'if [ "$NODE_ENV" = "development" ]; then' >> /docker-entrypoint.sh && \
    echo '  STARTUP_TIME=$(date -u +"%Y-%m-%dT%H:%M:%SZ")' >> /docker-entrypoint.sh && \
    echo '  for f in $(find /app/dist/apps/business-site/browser -name "index.html"); do' >> /docker-entrypoint.sh && \
    echo '    sed -i "s|<head>|<head><script>window.__env__ = { GIT_SHA: \"$GIT_SHA\", STARTUP_TIME: \"$STARTUP_TIME\", NODE_ENV: \"$NODE_ENV\" };</script>|g" "$f"' >> /docker-entrypoint.sh && \
    echo '  done' >> /docker-entrypoint.sh && \
    echo 'fi' >> /docker-entrypoint.sh && \
    echo 'if [ "$RUN_BUSINESS_SITE_SEED_ON_STARTUP" = "true" ]; then' >> /docker-entrypoint.sh && \
    echo '  node /app/apps/business-site/src/seed-trainer.mjs' >> /docker-entrypoint.sh && \
    echo 'fi' >> /docker-entrypoint.sh && \
    echo 'exec "$@"' >> /docker-entrypoint.sh && \
    chmod +x /docker-entrypoint.sh

RUN chown -R node:node /app/dist/apps/business-site/browser

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:4000/', (res) => process.exit(res.statusCode && res.statusCode < 400 ? 0 : 1)).on('error', () => process.exit(1))"

ENTRYPOINT ["/docker-entrypoint.sh"]

CMD ["node", "/app/dist/apps/business-site/server/server.mjs"]
