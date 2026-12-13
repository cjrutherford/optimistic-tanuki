---
title: Marketing Generator
summary: Signal Foundry is a campaign workbench for turning product context into strategy directions, coordinated channel drafts, material assets, and measurable refinement history.
category: apps
section: applications
tags:
  - marketing
  - campaign
  - angular
  - workspace
---

# Marketing Generator

`marketing-generator` is the Signal Foundry application. It turns a structured brief into a reusable campaign workbench for products, services, and custom apps.

## Current Product Surface

The app currently supports:

- a six-step brief for offer, audience, strategy, outputs, brand, and review
- six strategy directions per generation run
- coordinated multi-channel output bundles across web, email, and social
- editable material assets for flyer, brochure, business card, and web ad formats
- rich-text editing for web, email, social, and material asset copy inside the results workbench
- named workspaces with duplication, version snapshots, and restore
- concept compare, shortlist, and winner selection workflow
- editable imagery prompts, alt text, and optional rendered image URLs for material surfaces
- export/download for markdown bundles, JSON bundles, manifests, and production-ready HTML assets for channel and material outputs
- local-first telemetry for selections, exports, edits, regenerations, and workspace activity
- concept feedback capture and per-block regeneration on channel and material copy
- prompt preparation for image generation, without rendered-image fulfillment

## Product Model

Signal Foundry is a guided workbench, not a one-shot prompt toy. The app keeps three layers visible:

1. the brief that defines the campaign request
2. the concept gallery used to compare and choose a direction
3. the editing workspace where channel drafts and material copy are refined, exported, and measured

## Main Workflows

### Create a workbench

Users complete the brief on `/create`, select one primary channel plus optional bundled supporting channels, choose material outputs, then generate a concept set.

### Decide on a direction

Users review the generated concept gallery on `/offers/:offerId`, shortlist directions, compare two concepts side by side, and choose a winner. The winner state and decision summary persist in the active workspace.

### Refine and export

Users can edit channel blocks and material copy directly in a WYSIWYG editor, tune imagery prompts and URLs, regenerate individual blocks, record concept feedback, and export:

- markdown bundles
- JSON bundles
- manifest JSON
- individual draft markdown
- branded material HTML

## Persistence and Insights

The app stores projects in the current browser profile. Anyone using that profile can open them. Generate a campaign before making a backup. Unsubmitted form changes are temporary.

Use **Back up current offer** to save a private JSON file containing the brief, drafts, current choice and version history. **Import a copy** opens the file as a separate project. A campaign JSON export contains the selected direction, brief, manifest and output files. Use the project backup for recovery.

If site storage is blocked, full or unreadable, download a backup before leaving. Open a separate browser profile with working storage and import the file there. Check the selected draft and version list after refreshing. Clearing site data removes local projects.

### Optional model access

The default deployment runs templates. The server requires an explicit opt-in, a model name and an HTTP or HTTPS Ollama endpoint. The wizard and regeneration panel check availability at startup. Each new offer and each regeneration requires a separate user choice. The browser sends the brief and template drafts to the server only when the user enables AI. The generation endpoint sends a reduced brief and direction IDs to the model. The separate enrichment endpoint can send full drafts.

A small local model struggled to rewrite six complete campaigns within the request deadline. The wizard now requests headline suggestions. Accepted headlines appear in the chosen channel and material drafts with hybrid provenance. Other copy comes from the template. Rejecting duplicates, markup and some unsupported claims reduces mistakes, but writers must still check facts. Remote HTTPS images contact their host when displayed.

### Hosting

- For Compose set `SIGNAL_FOUNDRY_AI_ENABLED=true`, `SIGNAL_FOUNDRY_OLLAMA_URL` and `SIGNAL_FOUNDRY_MODEL` together only on a host approved for brief processing. Use a URL reachable from inside the container. Keep the model service on a private network. Compose defaults to temperature zero through `SIGNAL_FOUNDRY_TEMPERATURE`. The live check uses the same value. Treat suggestions as experimental and review every claim.
- In the server environment the corresponding keys are `SIGNAL_FOUNDRY_AI_ENABLED`, `OLLAMA_BASE_URL` and `OLLAMA_MODEL`. Kubernetes ships with AI off. Each server process accepts one model operation at a time and six starts per rolling minute. With multiple replicas, enforce a shared upstream limit before enabling AI against one device. Busy requests return HTTP 429 and clients retain templates.
- Route HTTPS to port 4000 in the container. Check `/healthz` for server availability and `/api/marketing-generator/capabilities` for the configured model switch. This switch reports configuration, not inference health. The model timeout is capped at 25 seconds and the client deadline is 30 seconds.
- Keep request bodies out of proxy and model logs. Verify the deployed retention policy before processing private briefs. Application usage events contain model identity, timing, token counts and success indicators. The HTTP server no longer serves usage counters or the YAML config.
- Run `node tools/marketing/check-workspace.cjs --disabled` after the production build to check default hosting. The same command without flags tests unavailable AI, restoration, exports and automated accessibility. The optional `--live` run uses a synthetic campaign and a local Ollama instance with `granite4.2:3b`.

### Local records

- workspaces, selected concepts, and version history are stored in browser storage
- usage events and feedback are stored locally through `MarketingInsightsService`
- the results page exposes usage signals for generation runs, selections, exports, and block regenerations

## Non-Goals In The Current Implementation

The app does **not** currently provide:

- rendered image generation
- shared multi-user collaboration
- backend analytics aggregation
- downstream publishing or campaign delivery integrations

## Key Files

- `apps/marketing-generator/src/app/pages/landing-page.component.ts`
- `apps/marketing-generator/src/app/pages/create-page.component.ts`
- `apps/marketing-generator/src/app/pages/results-page.component.ts`
- `apps/marketing-generator/src/app/services/marketing-generator.service.ts`
- `apps/marketing-generator/src/app/services/marketing-state.service.ts`
- `apps/marketing-generator/src/app/services/marketing-insights.service.ts`
