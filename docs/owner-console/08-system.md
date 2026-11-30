# System

The System group is where you check that the platform is running, release a new version, watch public traffic and application speed, and look after the video queue. Most of it is for reading. The two places that change things are Deployments & OAuth and Video processing; Release health sits beside Deployments & OAuth and only reads. None of these pages needs a town.

## Service health

![The operations page with domain status](images/system--operations.jpg)

The page title is "Operations": platform status, the work queue, deployment health and the tools for stepping in. The page is read-only. Everything on it links elsewhere, and a panel that fails shows a **Retry** button.

**What you see.**

- "Domain status": a card for each area, such as identity and governance, experience delivery, commerce operations, the CRM pipeline and the community network. Each is marked Healthy or otherwise, with a line saying what that means.
- "Where to step in": shortcuts to common jobs, such as reviewing role assignments, publishing or revising app configuration, resolving order or booking exceptions, governing the business-site catalog source, stabilising the community rollout and monitoring video processing.
- "Operator queue": cross-domain work with filters for domain and severity (High, Medium, Low), and "N items".
- "Business-site catalog linkage": whether the public business site uses manual offers or the store catalog.
- "Deployment health": whether config is "Current" or has "Pending changes", the state of infrastructure, database and secrets, and "Last deployed".

**What you can do.** Read it, then follow the cards to the page that fixes the problem.

This is a different view from the **Service health** strip on Home. The Home strip probes each service directly (Up, Degraded or Down, with the time taken). The Deployment health panel here comes from the deployment status record.

## Deployments & OAuth

![The production rollout page](images/system--deployments.jpg)

The page title is "Production rollout": preview and deploy a tagged release, and check the sign-in providers.

**What you see.**

- "Production preset": the deployment name, the namespace, the provider and the default tag.
- "Rollout preview": the strategy and how many services are in the staged plan, listed as Wave 1, Wave 2 and so on.
- "Latest rollout": its status for the target tag and how many services it tracked.
- "Rollout history": earlier rollouts with their status, tag, number of services and start time.
- "Sign-in providers": for each provider, its status, whether the client id and secret are present or missing, its redirect address, and any validation errors.

**What you can do.**

1. Enter the "Target tag" of the release.
2. Choose **Preview plan** to see the waves without changing anything.
3. Choose **Deploy to production**.
4. Type the target tag to confirm, then choose **Deploy**.

Each panel has its own **Retry** if it could not load.

**Safeguards.** Deploying needs you to type the target tag. Preview first, and check the sign-in providers panel for any provider with a missing secret before you release.

## Release health

![Release health](images/system--release-health.jpg)

The page title is "Release health": whether the running deployment is healthy, and which service images have a newer tag. It replaces the after-deploy checks that used to live in the setup console. It is read-only; to release a new version, use Deployments & OAuth.

**What you see.**

- "Deployment health": tiles for configuration, infrastructure, databases, secrets and the last deploy. A tile with a problem has a red edge.
- "Service images": each service, the tag it runs, the newest tag, and "Update available" or "Up to date". The heading counts how many have an update.

**What you can do.** Search by service or image name, tick "Only services with an update", or choose **Check for updates** to ask the image registry again. Choose **Go to Deployments** to roll out. Each panel has its own **Retry**.

## Security

![Public edge activity](images/system--security.jpg)

The page title is "Security". It updates every five seconds and keeps raw events for seven days. It is read-only and has no actions.

**What you see.**

- Counters: "Unsupported URLs", "Denied requests" and "Blocked requests", with request and server-error totals for the last hour.
- A time-range drop-down (for example "Last hour").
- "Request activity", a chart of requests, denied traffic and server errors over time.
- Panels for top paths and active hosts, and "Recent security events" with time, host, request, status, class and client. With none it says "No recent edge events."

**What you can do.** Change the time range and read. Use it to see whether a burst of denied or blocked traffic lines up with a problem you were told about.

## Performance

![Application performance](images/system--performance.jpg)

The page title is "Performance": aggregated browser and route telemetry across the Angular portfolio. It refreshes every 30 seconds.

**What you see.**

- Counters: "Apps reporting", "Routes reporting", "Active alerts" and "Critical alerts".
- "Route measurements", with the message "No performance samples have arrived yet." until data comes in.
- "Runtime resources" (memory, garbage-collection pauses), with "No OTEL runtime observations have arrived yet." until data comes in.
- "Alerts", each with its state, or "No alerts recorded."

**What you can do.** Choose **Acknowledge** on an active alert. There is no confirmation.

The picture shows the page before any data had arrived, so the counters read zero and the tables are empty.

## Video processing

![The video processing queue](images/system--video-processing.jpg)

The page title is "Video processing": monitor transcoding progress and recover failed video jobs without overwhelming the worker queue. It updates every ten seconds.

**What you see.** Counters for Pending, Processing, Ready and Failed, and "Recent jobs" with the video, status, last update, failure detail and an action. With none it says "No processing jobs were found."

**What you can do.**

- **Refresh** reloads the page.
- **Retry all failed** queues every failed job again. It is unavailable when no job has failed. The console asks for a plain confirmation first ("Retry all failed").
- Retry a single job from its row. The button is disabled while a retry is running and for jobs that are already ready.

---

[Back to the manual](README.md) · Previous: [Apps and sites](07-apps-and-sites.md) · Next: [Troubleshooting](09-troubleshooting.md)
