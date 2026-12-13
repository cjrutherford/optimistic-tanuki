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

- a five-step brief covering business, audience, formats, design and review
- six strategy directions per generation run
- coordinated multi-channel output bundles across web, email, and social
- editable material assets for flyer, brochure, business card, and web ad formats
- rich-text editing for web, email, social, and material asset copy inside the results workbench
- named workspaces with duplication, version snapshots, and restore
- concept compare, shortlist, and winner selection workflow
- editable imagery prompts, alt text, and optional rendered image URLs for material surfaces
- export/download for markdown bundles, JSON bundles, manifests, and standalone HTML drafts for channel and material outputs
- local-first telemetry for selections, exports, edits, regenerations, and workspace activity
- concept feedback capture and per-block regeneration on channel and material copy
- local illustrations, uploaded photography and optional Fooocus or ComfyUI rendering

## Create a campaign

1. Select **Create a campaign**. Enter the business, what you are promoting, what is included, the distinguishing detail and the exact action you want people to take. The sample catalog is optional. You can reuse details from the current custom campaign.
2. Under **Audience**, enter the people you want to reach and their location. These details can appear in public copy. Use a customer-facing description and omit private notes. Add a destination beginning with `https://`, `tel:` or `mailto:` to make the action clickable. Without a destination, it appears as plain text.
3. Under **Formats**, choose the main draft, any additional channels and any print materials. **Design** shows a local preview of the first direction. Select a format to see its first side, then choose a palette and style or adjust individual swatches. Use the optional artwork notes for image descriptions. Headline suggestions require a separate opt-in on an enabled host.
4. Check **Review** and select **Create drafts**. Edit and download a draft on the results page. Expand the comparison section to switch concepts, manage versions or download a bundle.

Individual HTML files are for review outside the application. Check the actual contact details, links, images and printed layout. A missing image is omitted. JSON, backups and combined strategy documents can contain internal notes and should be kept private.

Run `node tools/marketing/check-campaigns.cjs` after the production build to exercise the three sample businesses in Chrome. See the [product assessment](../../docs/audits/2026-12-13-signal-foundry-product-fit.md) for the first-use trial.

## Artwork and document downloads

The campaign design appears above the channel drafts. Select a material and side, choose a built-in illustration or upload a photo, then edit the material text. The local drawing engine uses a few predefined subjects and a geometric fallback. It does not contact the model. Selecting **New illustration** replaces the current picture.

- **Download PDF** produces a Letter flyer, two-sided card, two landscape Letter sheets for a tri-fold, or an ad at its CSS print size. The brochure combines four editable panels with two art panels. Print at actual size and check folds and margins before a print run.
- **Download PNG** saves the selected panel at its preset pixel dimensions. **Artwork only** exports the picture. These downloads are separate from HTML and JSON.
- The graphic layout uses its own typography and strips rich text markup. Standard Latin PDF text is selectable. If the PDF font cannot encode a page, that page is rasterized. Remote photos need HTTPS and cross-origin access. Photos and AI pictures are compressed in browser storage, which has limited capacity.

### Design choices

A new campaign starts with Foundry (amber, navy and mint). Choosing **Reuse details** also copies the saved brand. Channel and format preferences carry over independently. The site theme is separate from campaign colors. Choose Coastal, Orchard, Plum or Monochrome, or use the color picker and six-digit hex fields. Invalid entries must be corrected before review.

Studio varies the typography by format. Editorial favors serif headings and uses a centered, picture-first flyer. Bold swaps the primary and secondary color roles, with sans serif headlines and accented actions. Text on colored panels switches between black and white for contrast. Photography and generated images retain their original colors.

The preview uses local template copy and an illustration. An accepted AI headline, an uploaded image or a different concept can change the final design. Brand name, logo URL and tagline in the handoff notes are reference information. The business name from the first step supplies the printed name.

### How the formats differ

The flyer uses a masthead and serif headline. The square ad frames the picture above a centered message, while the wide banner separates the picture, copy and action into columns. The card uses a dark front and a light contact side. The brochure has a cover, back and two interior sections. Text fits each area independently. If copy is too long, shorten the indicated passage before downloading.

Web, email and social HTML use a responsive landing page, a narrow message and a centered post respectively. The material HTML files are responsive review copies. Use the PDF or PNG for the designed print or advertising layout.

### Campaign package

Choose **Download campaign ZIP** below the artwork to export the current direction. Extract the folder before opening the HTML. Each design has a PDF and a PNG for every printed page, including both imposed brochure sheets. The copy folder contains plain text and HTML for each channel and an unsent .eml file for email. Mail clients vary in how they open drafts. Review the destination and add recipients yourself. The app never sends mail.

Select **Use the current picture across this download** to include artwork.png, reuse the picture in all designs and HTML previews, and embed it in the email. On the brochure interior, matching contact lines, subheadings and calls to action move to the center fold above one panoramic picture. If those details differ, the two panels keep their own wording and layout. Leave the option unchecked to keep the pictures on individual designs. The ZIP contains public-facing text and artwork. Keep the separate project backup private.

### Optional image renderers

Set `SIGNAL_FOUNDRY_FOOOCUS_URL` to a private server origin that accepts POST /v1/images/generations and returns a base64 PNG in data[0].b64_json. The app asks for one 1344 × 768 image. The interactive Fooocus web interface is a separate endpoint. Fooocus is selected first when configured. Choose ComfyUI explicitly to use it. Failed requests leave the current picture in place and never retry with a different provider.

**Use my brief for the description** prepares editable text locally. Review it before generating, especially location or unpublished offer information. The current image label records which provider supplied a picture. It does not attest to accuracy or rights.

Set both `SIGNAL_FOUNDRY_COMFY_URL` (operator-controlled internal server origin) and `SIGNAL_FOUNDRY_COMFY_CHECKPOINT` (installed SD 1.5 filename) on the app server. Leave all three image settings unset to disable AI pictures. The browser never needs direct access to ComfyUI. Keep the renderer private. Use a trusted checkpoint and disable custom nodes. The fixed workflow requests one 640 × 384 image, using 16 Euler steps and a fresh seed. A process admits one request at a time with a three-minute deadline. A timeout does not cancel a queued renderer job.

**Generate AI image** sends the description to the configured renderer. Either provider may retain prompts, images and history. Do not include private data. Check generated images before publishing. Restrict access at the upstream proxy before enabling this on a shared host. The local text model is configured independently.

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

- unattended image rendering or automatic publishing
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
