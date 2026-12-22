# syntax=mirror.gcr.io/docker/dockerfile:1.20@sha256:26147acbda4f14c5add9946e2fd2ed543fc402884fd75146bd342a7f6271dc1d
FROM mirror.gcr.io/library/node:24-alpine AS builder

WORKDIR /usr/src/app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --parents libs/*/package.json libs/*/*/package.json ./
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
COPY tsconfig*.json nx.json ./
COPY libs ./libs
COPY apps/business-configurator ./apps/business-configurator
ARG BUILD_CONFIGURATION=production
RUN pnpm exec nx build business-configurator --configuration=${BUILD_CONFIGURATION}

FROM mirror.gcr.io/library/node:24-alpine

RUN apk add --no-cache dumb-init

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /usr/src/app/package.json ./
COPY --from=builder /usr/src/app/pnpm-lock.yaml ./
COPY --from=builder /usr/src/app/pnpm-workspace.yaml ./

RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --frozen-lockfile && pnpm add -w nodemon

COPY --from=builder /usr/src/app/dist/apps/business-configurator ./dist/apps/business-configurator

EXPOSE 4000

CMD ["dumb-init", "node", "/app/dist/apps/business-configurator/server/server.mjs"]
