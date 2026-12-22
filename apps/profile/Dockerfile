# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
FROM mirror.gcr.io/library/node:24-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /usr/src/app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs/ ./libs/
COPY apps/profile/ ./apps/profile/
RUN pnpm exec nx build profile --configuration=development

FROM mirror.gcr.io/library/node:24-alpine AS runner
WORKDIR /usr/src/app
RUN apk add --no-cache dumb-init
ENV NODE_ENV=production
ENV PORT=3002
COPY --from=builder /usr/src/app/package.json ./
COPY --from=builder /usr/src/app/pnpm-lock.yaml ./
COPY --from=builder /usr/src/app/pnpm-workspace.yaml ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --no-frozen-lockfile
COPY --from=builder /usr/src/app/dist/apps/profile/ ./
USER node
EXPOSE 3002
CMD ["dumb-init", "node", "main.js"]
