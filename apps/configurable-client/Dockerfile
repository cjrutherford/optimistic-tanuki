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
COPY apps/configurable-client ./apps/configurable-client

# Build the configurable-client application for production with SSR
RUN pnpm exec nx build configurable-client --configuration=production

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
RUN corepack enable && corepack prepare pnpm@11.0.9 --activate && pnpm install --prod --frozen-lockfile && pnpm add -w nodemon

# Copy the built application (server and browser bundles) from the builder stage
COPY --from=builder /usr/src/app/dist/apps/configurable-client ./dist/apps/configurable-client

# Expose the port the SSR server will listen on.
EXPOSE 4000

# Command to run the SSR server.
CMD ["node", "/app/dist/apps/configurable-client/server/server.mjs"]
