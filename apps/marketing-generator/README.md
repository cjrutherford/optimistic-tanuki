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

## Start in the studio

At `/`, select any combination of flyer, poster, business card, tri-fold brochure, social post, digital ad and email. Choose **Continue**. Enter the offer, business name and next action once. Review any local suggestions before accepting them. Supply the details for the selected pieces, such as contact information, brochure panel copy and email links. Use **Brand kit** for colors and a logo. Optional writing and image generation send content to the configured services.

Choose **Create campaign** for several pieces or **Create my design** for one. Use the overview to inspect each piece. Check both sides of cards and brochures, verify the fold order, and review the wording and crop at each size. Editing a queued piece preserves manual work. If a provider fails, retry the affected piece or explicitly keep the current version. Use **Download** for individual files or **Select ready pieces** and **Download selected pieces** for a ZIP. Review the printed result before a print run. Optional bleed adds a paper-colored margin, without extending the image.

### Background campaigns

When AI writing is selected, the writer first proposes a campaign concept, message and visual narrative. The studio uses these to guide the drafts and nonliteral artwork. An editorial pass checks the drafts together for repeated openings, unsupported claims and vague benefits. It requests one revision for affected pieces. Review the results in **Campaign direction and review**. This is generation history and does not track later manual changes.

**Review generated images** sends each generated image and its prompt to the configured Ollama vision model. This check is optional. It assesses relevance, visible defects and style. A flagged image gets one replacement attempt. Only a replacement that passes a second inspection supersedes the original. Review any flagged images or unavailable checks before downloading. Handpicked uploads are excluded.

New campaign jobs run on the server when available. Wait for a server progress message before leaving. Reopen the saved project in the same browser to collect results. **Stop waiting** pauses collection. **Reconnect to campaign** resumes it. Canceling discards results still on the server. Individual suggestions and manual retries still run directly. An already submitted provider request may finish after cancellation.

### Server configuration

The queue runs in one Node process and writes the submitted brief, prompts, drafts and images to a private directory. Set `SIGNAL_FOUNDRY_JOB_DIR` to a writable persistent directory for restart recovery. It defaults to `~/.signal-foundry/jobs`. Set `SIGNAL_FOUNDRY_QUEUE=false` for the direct workflow. Use `SIGNAL_FOUNDRY_VISION_MODEL` to select an installed Ollama vision model. The default is `qwen3.5:4b-q8_0`. An empty value disables the option. Monitor memory when the renderer and reviewer share a GPU.

Collection uses a random bearer key stored with the browser project. Use HTTPS and keep that key out of logs. After a successful browser save the studio requests deletion. Uncollected jobs expire after 24 hours with periodic cleanup. Loss of the profile also loses access. A restart can repeat an interrupted step. Do not point multiple processes at the same directory. This queue is for a trusted single-server installation. Public hosting still needs access control and operator resource quotas.

### Direct a coordinated campaign

For software or digital services, open **Shared look and colors** and choose **Blueprint**. The preset uses midnight blue and mint. You can change the colors. To vary generated artwork, select **Generate a custom picture with AI** and turn on **Miniature studio series for software and digital products**. The series uses the offer, customer problem and format to frame a scene. Use the image description for lighting and materials. Leave the series off to describe your own subject. Open **Picture** to inspect the prompt and the current image source, or to generate and review an alternative.

For a generated brochure, the studio requests five pictures, one for the cover, one for the fold-in flap and one for each inside panel. The back is reserved for contact details. Panel requests include the relevant copy, so review sensitive information before using AI. On a saved brochure choose **Asset setup** and **Generate missing panel images** to fill empty slots. This preserves existing pictures and explicit text-only layouts. After an interruption, **Retry unfinished work** requests only the remaining tasks.

If the writer returns invalid copy, the studio asks for one correction within the original time limit. After a second rejection, check the indicated field and retry or keep your draft. Operator logs include the format and validation category without the rejected text.

Supply a real customer problem. The brochure’s customer need and next step help guide copy across the campaign. In **Creative brief**, edit the problem and use **Suggest copy for this piece** to review a replacement. On a brochure the problem also appears on the inside left panel. Applying a whole-piece suggestion can replace the inside center. **Download** shows advisory copy checks for repeated headlines, promises, vague wording and missing contact details. Review every claim and check each crop yourself.

Use **Asset setup** for flyer and poster QR codes. A print code uses the action link first, then the website. The business card prioritizes the website. Check both before printing. A shortened display label still needs to be readable in the final size.

Refresh reopens the active campaign on the same browser and origin. Format selections, AI choices, the editing tool and export selections use local storage. IndexedDB holds the designs, brief, photos and brand kits. Wait for **Saved in this browser** before leaving. Undo and redo cover the current session. Interrupted requests stay pending. Use **Retry unfinished work** or **Keep current version** after reopening.

On phones, use **Current piece** to change assets and **Editing tool** to switch tasks. **Download** keeps the project active. When every piece is ready, choose **Download** and **Approve campaign** to finish. **Reset** clears the active selection after confirmation in a campaign. Both actions leave saved designs in **Recent designs**. Approval is local and does not send, print or publish anything.

Downloaded files are finished output. They do not back up editable studio projects. Clearing site data removes local projects. Individual edits and local downloads remain on this device.

Run these checks with the development server running and Chrome installed. Substitute the server origin if different. Only the last command submits a synthetic bike shop campaign to Ollama and Fooocus.

```sh
export STUDIO_URL=http://127.0.0.1:4213
node tools/marketing/check-studio.cjs
node tools/marketing/check-asset-set.cjs
node tools/marketing/check-studio-recovery.cjs
node tools/marketing/check-studio-resume.cjs
node tools/marketing/check-campaign-queue.cjs
node tools/marketing/check-studio-background.cjs
node tools/marketing/check-asset-set.cjs --live
```

## Advanced campaign tools

Existing workspaces remain at `/offers`. Use **Advanced campaign tools** at `/offers/new` for strategy comparison, multi-channel web copy, version snapshots and legacy project backups. These tools use their original browser storage.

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

## Create an advanced campaign

1. Select **Advanced campaign tools**. Enter the business, what you are promoting, what is included, the distinguishing detail and the exact action you want people to take. The sample catalog is optional. You can reuse details from the current custom campaign.
2. Under **Audience**, enter the people you want to reach and their location. These details can appear in public copy. Use a customer-facing description and omit private notes. Add a destination beginning with `https://`, `tel:` or `mailto:` to make the action clickable. Without a destination, it appears as plain text.
3. Under **Formats**, choose the main draft, any additional channels and any print materials. **Design** shows a local preview of the first direction. Select a format to see its first side, then choose a palette and style or adjust individual swatches. Use the optional artwork notes for image descriptions. On Design or Review, check **Write campaign copy with Ollama** to request written copy when creating drafts. To add artwork, review the description and select **Generate image with Fooocus** or choose another configured renderer. Wait for the picture to appear before continuing. Both actions are optional.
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

The preview uses local template copy and an illustration. AI writing, generated artwork, an uploaded image or a different concept can change the final design. Brand name, logo URL and tagline in the handoff notes are reference information. The business name from the first step supplies the printed name.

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

Templates work without a model. **Write campaign copy with Ollama** sends the brief and template drafts to the application’s generation endpoint. It sends a reduced brief to Ollama via its chat API. The first direction receives the headline, front or single-sided body copy and the requested channel fields. Web gets an introduction, email gets a subject and body, and social gets a hook and caption. The original call to action, proof blocks and five alternative directions stay local in origin. Check facts before publishing. A rejected or unavailable response keeps the wizard open for retry or an explicit switch to templates.

Image generation sends only the edited description and renderer selection with consent. The generated picture appears on each first surface of the lead direction. It is added after the writing request so image bytes are excluded from that request. To include it in HTML and email, check **Use the current picture across this download** in the campaign package section.

### Hosting

- For Compose set `SIGNAL_FOUNDRY_AI_ENABLED=true`, `SIGNAL_FOUNDRY_OLLAMA_URL` and `SIGNAL_FOUNDRY_MODEL` together only on a host approved for brief processing. Use a URL reachable from inside the container. Keep the model service on a private network. Compose defaults to temperature zero through `SIGNAL_FOUNDRY_TEMPERATURE`. The live check uses the same value. Treat suggestions as experimental and review every claim.
- In the server environment the corresponding keys are `SIGNAL_FOUNDRY_AI_ENABLED`, `OLLAMA_BASE_URL` and `OLLAMA_MODEL`. Kubernetes ships with AI off. Each server process accepts one model operation at a time and six starts per rolling minute. With multiple replicas, enforce a shared upstream limit before enabling AI against one device. Busy requests return HTTP 429. The wizard offers retry.
- Route HTTPS to port 4000 in the container. Check `/healthz` for server availability and `/api/marketing-generator/capabilities` for the configured model switch. The wizard also checks `/api/marketing-generator/availability` for primary Ollama and Fooocus adapter reachability. These checks cannot guarantee a render. Campaign writing allows 115 seconds with a 120 second client deadline. Legacy headline calls retain the 25 second limit. Set `SIGNAL_FOUNDRY_LOCAL_WRITER=true` only if the same model is installed on the app server at loopback port 11434. The user must explicitly select this alternative in the wizard.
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
