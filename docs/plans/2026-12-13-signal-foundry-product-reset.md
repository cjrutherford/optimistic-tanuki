# Signal Foundry product reset

Proposed direction for review. Hold implementation until the workflow is agreed.

## The job

A person with an offer should be able to leave with a finished piece they would put in front of a customer. They should also be able to return next week, change the offer, and make matching pieces without rebuilding the project.

Start with an independent business owner or event organizer who has no design training. Preserve the [campaign promise](../marketing/signal-foundry.md) by letting a successful first piece grow into a campaign. This audience and the flyer-first sequence are proposals.

## Why the current product feels fragmented

- The [brief](../../apps/marketing-generator/src/app/pages/create-page.component.ts) asks about the business and audience before the person chooses what they came to make. Generation controls appear on both Design and Review. A person has to understand separate copy, image, and draft actions.
- An image is attached to the first direction's front surfaces. The [results screen](../../apps/marketing-generator/src/app/pages/results-page.component.ts) offers another choice about sharing a picture at download. The customer cannot rely on one simple rule for what gets printed.
- Some complexity is already collapsed. The advanced section still combines usage signals, workspace administration, comparison, strategy, and regeneration. Moving more features into the same drawer won't resolve the underlying choices.
- The [previous assessment](../audits/2026-12-13-signal-foundry-product-fit.md) and successful generation tests establish useful engineering progress. They do not establish that a first-time user can produce something worth distributing.

## A complete first visit

1. **Choose the piece.** Show actual examples labeled Flyer, Social post, and other supported formats, alongside recent work. Start with a blank business by default. No platform product selected. Show only working formats.
2. **Describe the offer.** Accept ordinary language, a pasted announcement, or existing copy. Ask for missing essentials such as the business name, what is happening, and how someone should respond. Show the facts the app will use. Let the customer correct them. Ask for a date only when relevant. Never invent a price, testimonial, deadline, or guarantee.
3. **Make the flyer.** Show what will be sent for generation and get consent. Offer generated art, an uploaded photo, or a design without a photo. A single action writes and lays out the copy, then creates and places the image when requested. Show progress on the actual page. Allow cancellation and preserve partial work. Keep server selection and diagnostics out of this path.
4. **Edit the piece.** On desktop show a large page with contextual controls. On phones show the page and a focused editing panel. Select the headline to change it, shorten it, or request alternatives. Select a picture to replace, crop, or reposition it. Preview changes before accepting. Keep approved text, brand colors, and photos locked during unrelated edits. Support undo and automatic saving with a visible save location.
5. **Download.** Show the exact page, dimensions, and file type. Check for clipped text, missing images, incorrect contact details, and placeholders. Explain any problem beside the affected element. Download the current flyer as a PDF or PNG. No concept choice, archive, or further picture selection required.
6. **Make a matching piece.** Offer this after the first design is usable. A square post gets a new crop, shorter headline, and caption. An email gets a subject and working action link. A brochure needs a deliberate panel sequence. Preserve the original and show which changes affect other pieces.

## What leaves the main workflow

| Existing capability                                                    | Proposed treatment                                                                                        |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Internal product catalog, preset app profiles                          | Optional saved businesses or examples, outside the blank brief                                            |
| Provider names, model selectors, connection probes, prompt tuning      | Diagnostics and optional settings. Explain outages in terms of what the customer can still do             |
| Strategy comparisons, scoring, usage signals                           | Remove from the everyday editor. Retain only proven customer-facing decisions in a separate planning view |
| Version management, workspace actions, imports, JSON, handoff metadata | Project menu, history, or backup tools. Keep existing projects readable                                   |
| Palette, logo, fonts, voice, contact information                       | Reusable brand settings with visible previews and per-piece overrides                                     |
| Campaign ZIP                                                           | Optional multi-piece download containing only selected, reviewed files                                    |

## Delivery order and acceptance gates

### 1. Test the proposed experience before rebuilding

Make a clickable prototype covering start, brief, generation, editing, recovery, and final download. Use realistic finished artwork and copy. Mark simulated steps clearly. Compare it with the current workflow using the same task. Get feedback on the actual flyer as well as the interface. Stop here for design review.

### 2. Build one real flyer end to end

Reuse the working generation, storage, and rendering code where it meets the contract. Give every piece one saved design containing its text, image, crop, layout, and brand choices. Preview and export must read that same design. Route old project links safely and test an existing saved project before changing storage.

Pass when a fresh custom brief produces a usable flyer with either generated or supplied artwork. Edit one line, replace a photo, undo, reload, open the PDF and PNG outside the app, and compare with the approved page. Print a letter-size sample at actual size. Verify margins, type, resolution, and legibility. Do not claim commercial print readiness without separate prepress validation.

### 3. Make repeat use and failure recovery dependable

Save the brief before starting work. Track copy and image results separately. If either service fails, retain the successful part, identify the missing part, and retry only that step. Never silently send content to another provider. Test interruptions, double clicks, refresh, storage exhaustion, slow connections, and a second campaign using the same brand. Make browser-only storage and backups clear.

### 4. Expand into coordinated campaigns

Start with a square post and email from the approved flyer. Review each piece independently and as a set. Change a date across selected pieces without overwriting unrelated edits. Add remaining formats only after checking their own layout, content, and download requirements. Preserve access to existing formats during the transition.

### 5. Decide whether to release

Run uncoached sessions with five first-time users. Proposed target is at least four completing the task in ten minutes without help. Record generation time separately, wrong turns, and every prompt for assistance. Ask each person whether they would distribute the result and what would stop them. Treat factual errors, lost edits, broken downloads, inaccessible controls, or mismatched previews as blockers regardless of completion rate.

Use three cases throughout. A bike shop needs a repair flyer with a phone number. A volunteer organizer needs a dated event announcement with a location. A software launch needs a working signup link and no invented claims. Include a long business name, no logo, a portrait photo, keyboard-only use, and a small phone. Record actual observations separately from automated checks.

## First prototype task

“Pine Street Bikes in Tifton fixes flat tires and adjusts brakes the same day. Walk-ins welcome until 5 pm. Call 555-0142. Make a flyer I can put in the window. Use a photo of an orange bicycle. Then change the closing time to 4 pm and give me a PDF.”

A reviewer should see the offer first, read the revised time, find the correct number, and recognize the shop. The owner should be able to explain what was saved, where the file went, and how to make a matching post tomorrow.
