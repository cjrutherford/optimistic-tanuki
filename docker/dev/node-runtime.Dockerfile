FROM mirror.gcr.io/library/node:24-alpine
RUN apk add --no-cache dumb-init libc6-compat su-exec

ARG APP_ROOT=/usr/src/app

WORKDIR ${APP_ROOT}

ENV NODE_ENV=development

LABEL com.optimistic-tanuki.runtime=development

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --frozen-lockfile
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm add -w nodemon

USER node

CMD ["node", "--version"]
