---
title: Developer Portal
summary: Read-only gateway reference, OpenAPI download and local onboarding examples.
category: apps
section: applications
tags:
  - developer
  - portal
  - angular
---

# Developer Portal

The first release is a documentation site. Visitors can browse the gateway contract, download it and inspect a billing request locally. No account, SDK installation or paid service is required. This portal has no key management, live usage dashboard or invoice workflow. A documented operation may require credentials or a separately enabled service.

## Run locally

Use the production Node entry point for the documentation routes. Set `GATEWAY_URL` to a trusted gateway origin without an API path. The reference uses its Swagger bundle and stylesheet. The default Compose address is `http://gateway:3000`.

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx build developer-portal
GATEWAY_URL=http://127.0.0.1:3000 PORT=4215 node dist/apps/developer-portal/server/server.mjs
```

Open [the guide](http://127.0.0.1:4215/). The two commands use Bash, curl and Node.js. They download `/api-docs-json` and read a local file. Use an empty directory to avoid overwriting a previous download.

## Verify

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx run developer-portal:verify-docs
```

This target builds the portal, exports the gateway contract and runs Chrome against an isolated Nest Swagger server. It checks navigation, mobile layout, download, example output, a read-only operation, denied routes and recovery from an invalid upstream response. It requires system Chrome. The test creates temporary files and opens loopback ports. It does not perform a billing transaction.

## Deployment checks

Keep `/api-docs`, `/api-docs/`, both Swagger assets, `/reference.js` and `/api-docs-json` on the portal origin. Keep gateway credentials out of the portal. Only the existing browser performance endpoint accepts a POST. Verify that the public reverse proxy preserves these restrictions. Review the full contract for intended public visibility before enabling a public hostname.

A 503 from the download means the gateway failed to serve a usable OpenAPI document. Confirm the configured gateway address and test its JSON endpoint from the portal container. The guide remains available during an outage.
