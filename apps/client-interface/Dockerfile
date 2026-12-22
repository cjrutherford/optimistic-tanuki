# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
# Stage 1: Build the Angular SSR application
FROM mirror.gcr.io/library/node:24-alpine as builder

# Set working directory
WORKDIR /usr/src/app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs ./libs
COPY apps/client-interface ./apps/client-interface
COPY scripts/rr12-deployment-manifest.mjs ./scripts/rr12-deployment-manifest.mjs
ARG GIT_SHA=unknown
ARG GITHUB_RUN_ID=
ARG GITHUB_RUN_ATTEMPT=

# Build the client-interface application for production with SSR
# This will output to dist/apps/client-interface and include server/main.js
RUN pnpm exec nx build client-interface --configuration=production
RUN if [ -n "$GITHUB_RUN_ID" ] && [ -n "$GITHUB_RUN_ATTEMPT" ]; then \
      node scripts/rr12-deployment-manifest.mjs \
        --app client-interface \
        --browser-dir dist/apps/client-interface/browser \
        --source-revision "$GIT_SHA" \
        --run-id "$GITHUB_RUN_ID" \
        --run-attempt "$GITHUB_RUN_ATTEMPT"; \
    else \
      node scripts/rr12-deployment-manifest.mjs \
        --app client-interface \
        --browser-dir dist/apps/client-interface/browser \
        --source-revision "$GIT_SHA"; \
    fi

# Stage 2: Create the runtime image from a slim Node.js base
FROM mirror.gcr.io/library/node:24-alpine
RUN apk add --no-cache dumb-init

WORKDIR /app

# Set NODE_ENV to production for the runtime environment
ENV NODE_ENV=production

# Copy package.json and pnpm-lock.yaml again to install only production dependencies
COPY --from=builder /usr/src/app/package.json ./
COPY --from=builder /usr/src/app/pnpm-lock.yaml ./
COPY --from=builder /usr/src/app/pnpm-workspace.yaml ./

# Install only production dependencies.
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --frozen-lockfile

ARG GIT_SHA=unknown
ENV GIT_SHA=${GIT_SHA}

# Copy the built application (server and browser bundles) from the builder stage
# The structure should be dist/apps/client-interface/server/main.js and dist/apps/client-interface/browser/...
COPY --from=builder /usr/src/app/dist/apps/client-interface ./dist/apps/client-interface

# Create startup script to inject dev env vars
RUN echo '#!/bin/sh' > /docker-entrypoint.sh && \
    echo 'if [ "$NODE_ENV" = "development" ]; then' >> /docker-entrypoint.sh && \
    echo '  STARTUP_TIME=$(date -u +"%Y-%m-%dT%H:%M:%SZ")' >> /docker-entrypoint.sh && \
    echo '  for f in $(find /app/dist/apps/client-interface/browser -name "index.html"); do' >> /docker-entrypoint.sh && \
    echo '    sed -i "s|<head>|<head><script>window.__env__ = { GIT_SHA: \"$GIT_SHA\", STARTUP_TIME: \"$STARTUP_TIME\", NODE_ENV: \"$NODE_ENV\" };</script>|g" "$f"' >> /docker-entrypoint.sh && \
    echo '  done' >> /docker-entrypoint.sh && \
    echo 'fi' >> /docker-entrypoint.sh && \
    echo 'exec "$@"' >> /docker-entrypoint.sh && \
    chmod +x /docker-entrypoint.sh

EXPOSE 4000

ENTRYPOINT ["/docker-entrypoint.sh"]

# Command to run the SSR server.
# The entry point is typically dist/apps/client-interface/server/main.js.
CMD ["node", "/app/dist/apps/client-interface/server/server.mjs"]
