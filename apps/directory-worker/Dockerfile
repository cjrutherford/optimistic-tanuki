# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
FROM mirror.gcr.io/library/node:24-slim AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json apps/*/package.json mobile/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY . .
RUN NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true pnpm exec nx build directory-worker
FROM mirror.gcr.io/library/node:24-slim
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate
COPY --from=builder /app/dist/apps/directory-worker/package.json /app/dist/apps/directory-worker/pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY --from=builder /app/dist/apps/directory-worker/ ./
USER node
# The automatic Census boundary sweep reads TIGER archives with DuckDB, whose native binding needs glibc, and loads
# the spatial extension at runtime with autoinstall off, so the extension is installed into the image here. The automatic
# Overture acquisition also loads httpfs (range reads through the pinned proxy).
RUN node -e "const {DuckDBInstance}=require('@duckdb/node-api');DuckDBInstance.create(':memory:').then(async d=>{const c=await d.connect();await c.run('INSTALL spatial');await c.run('LOAD spatial');await c.run('INSTALL httpfs');await c.run('LOAD httpfs');console.log('spatial ready')})"
CMD ["node", "main.js"]
