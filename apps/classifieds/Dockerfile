# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
FROM mirror.gcr.io/library/node:24-alpine AS base

FROM base AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs/ ./libs/
COPY apps/classifieds/ ./apps/classifieds/
RUN pnpm exec nx build classifieds --configuration=production

FROM base AS runner
WORKDIR /app
RUN apk add --no-cache dumb-init
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs
COPY --from=builder /app/dist/apps/classifieds/package.json ./package.json
COPY --from=builder /app/dist/apps/classifieds/pnpm-lock.yaml ./pnpm-lock.yaml
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && CI=true pnpm install --prod --frozen-lockfile --ignore-scripts
COPY --from=builder /app/dist/apps/classifieds ./classifieds
COPY --from=builder /app/apps/classifieds/src/assets ./assets
USER nestjs
EXPOSE 3017
CMD ["node", "classifieds/main.js"]
