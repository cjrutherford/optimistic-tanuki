# Tanuki Central security telemetry

The separate Compose project in `~/ot-loki` runs Loki 3.7.11 with local filesystem storage, a persistent volume and seven-day retention. Loki, the ingestion receiver and the gateway share the internal `ot-telemetry` network. Loki has no published port. Keep the network private because [Loki delegates authentication to the surrounding infrastructure](https://grafana.com/docs/loki/latest/operations/authentication/). Monitor disk consumption independently. [Retention](https://grafana.com/docs/loki/latest/operations/storage/retention/) operates asynchronously and does not impose a size quota.

## Restore or upgrade

1. Preserve the existing volume and back it up before upgrades. Put `compose.yaml` and `loki.yaml` in `~/ot-loki`. Retain the Compose project name and volume identity.
2. From there, run `docker compose config --quiet`, then `docker compose run --rm --no-deps -T loki -config.file=/etc/loki/central.yaml -verify-config=true` and `docker compose up -d`. Start this project before recreating the platform gateway, which depends on the external network.
3. Merge `gateway.override.yaml` into the platform's host-local `docker-compose.override.yaml`. Preserve the original default network. The normal release script discovers this override. If supplying explicit Compose files, include the override too. Confirm the effective gateway has both networks. The gateway already defaults to `http://loki:3100`.
4. If the current gateway lacks the network, use `docker network connect ot-telemetry ot_gateway`. No application restart is needed. Confirm network membership with `docker network inspect ot-telemetry --format '{{range .Containers}}{{.Name}} {{end}}'`.
5. From the gateway, run `docker exec ot_gateway node -e "fetch('http://loki:3100/ready').then(r=>console.log(r.status))"`. Allow for ingester startup. Require 200 and check the public console's Security events and metrics over the same time window.

## Continuous collection

SWAG logs only the configured virtual hosts for Forge of Will, Optimistic Tanuki, Towne Square and Owner Console. The dedicated stream uses fixed route categories and omits query strings, client addresses, user agents and identifiers. The original nginx access log remains separate. The console aggregates at most 5,000 events per query. No historical access logs were imported.

### Tanuki Central

Copy `ingest.compose.yaml` and `ingest.mjs` alongside the two Loki files. Supply a shared 32-byte random hex key in `~/ot-loki/edge-token` with mode 0600, owned by UID 1000. Transfer the same value privately to the proxy's root-only `/etc/ot-edge/token`. Never commit either file. The receiver publishes only the tailnet address on TCP 13100. It accepts authenticated POSTs to `/events`, validates the allowlists and writes a fixed stream with service_name=public-edge and source=swag. Keep its allowlists synchronized with the nginx maps.

From `~/ot-loki`, manage the combined project with the following commands.

```sh
docker compose -f compose.yaml -f ingest.compose.yaml config --quiet
docker compose -f compose.yaml -f ingest.compose.yaml up -d
docker compose -f compose.yaml -f ingest.compose.yaml ps
```

For key rotation stop the forwarder, replace both files, force-recreate only edge-ingest with the combined project and restart the forwarder. Verify delivery again. Keep Loki private.

### Public proxy

1. Install `public-edge-format.conf` as `/opt/swag/config/nginx/ot-edge.inc`. Ensure `/opt/swag/config/log/ot-edge` exists and the service can read the sanitized file. In the http context of `/opt/swag/config/nginx/nginx.conf`, add `include /config/nginx/ot-edge.inc;` alongside the existing access log. The original file was backed up under `/etc/ot-edge/nginx.conf.before`.
2. Validate with `docker exec swag nginx -t` before `docker exec swag nginx -s reload`. Install `ot-edge.logrotate` as `/etc/logrotate.d/ot-edge`. It rotates daily with two previous files and asks nginx to reopen them.
3. Install `forward.py` in `/usr/local/lib/ot-edge/` and `ot-edge.service` under `/etc/systemd/system/`. Run `systemctl daemon-reload` and `systemctl enable --now ot-edge`. The dynamic service user receives the key through systemd credentials. The sender advances its offset after a successful response. It retries failed batches with backoff and can resume the immediately previous file. An outage spanning multiple rotations can lose data. An interrupted acknowledgement can cause duplicate delivery.
4. Verify a fresh public request and an anonymous session check in Owner Console. Compare status, route group and classification with the request. Check `journalctl -u ot-edge` for retries and compare the inode and byte offset in `/var/lib/ot-edge/offset` to the active log. An empty result alone cannot establish coverage.

### Rollback

Remove only the added include, validate and reload nginx, then disable and stop ot-edge. Stop edge-ingest with the combined Compose files. Leave the original log and Loki volume intact. To retire Loki too, remove only the telemetry entries in the platform override, disconnect the gateway from ot-telemetry and stop the Loki service. Security reads then require another store.
