FROM mirror.gcr.io/library/node:24-alpine

WORKDIR /app
COPY e2e/model-stub/server.mjs ./server.mjs

EXPOSE 3040
CMD ["node", "server.mjs"]
