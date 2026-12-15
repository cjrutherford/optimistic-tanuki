# Signal Foundry product fit · 6.9/10 provisional · Hold public release

Baseline assessment of the local production build at bdc15374a, December 13, 2026. No other products enter the score. The [product description](../../apps/marketing-generator/README.md) promises coordinated, editable marketing assets for products and services. Success means a small business can turn a real offer into accurate copy with a consistent action, make light edits and share the result.

## Baseline scoring · 3.7/10

Each dimension uses 0 for unusable, 5 for a task requiring substantial help and 10 for reliable independent completion with light review. Weights favor the customer outcome. These are reviewer judgments, not measured customer success rates.

| Dimension                              | Weight | Score / 10 | Evidence                                                                                                                                                                         |
| -------------------------------------- | -----: | ---------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer-facing copy and goal accuracy |    35% |          2 | Preserves some facts but substitutes a different call to action and exposes strategy labels.                                                                                     |
| First use and audience fit             |    25% |          3 | New Offer is visible. Custom entry follows the catalog. Six preset audiences omit local cyclists.                                                                                |
| Export usefulness                      |    15% |          3 | Files open. Draft annotations, prompts and unlinked calls to action require manual rebuilding for publication.                                                                   |
| Editing, recovery and control          |    15% |          8 | Version restore, keyboard edits, local backups and clean import worked in the [prior checks](evidence/2026-12-12-signal-foundry/README.md). Browser storage needs active backup. |
| Layout and accessibility               |    10% |          6 | Prior automated scans passed. Persistent navigation crowds the phone and pushes editing far down the page.                                                                       |

## Reproduction and evidence

In clean Chrome profiles at 390 × 844 and 1440 × 900, follow Build a workbench, select the custom app and enter Pine Street Bikes, Bike repair, Same-day bike repairs in Tifton, Flat tire repairs, brake adjustments, Walk-ins welcome until 5 pm, and “Call 555-0142 to book a repair”. Add email and social to web, retain the flyer, review and generate with templates. Download the JSON bundle and read the four HTML files in its files array for the initial direction.

- The [default audience](../../apps/marketing-generator/src/app/services/marketing-state.service.ts#L45) produced “Pine Street Bikes for creators”. The Towne Square preset also retained Creators in the earlier screenshot walkthrough.
- Repeat on desktop with Shoppers and Conversion. The exported subject became “Pine Street Bikes: conversion message for Shoppers”. Web, email and social repeated the repair goal yet all ended with “Book a planning call”. The web support text included “Built for understand the offer quickly and buy with confidence.” The [generator](../../apps/marketing-generator/src/app/services/marketing-generator.service.ts#L447) selects the action by intent and [inserts internal labels](../../apps/marketing-generator/src/app/services/marketing-generator.service.ts#L607) into copy.
- None of the four HTML files in either case had a link destination. The flyer included “No image included”, prompt status and production instructions. These are working drafts. Image rendering is outside the documented scope.
- On mobile the [app bar and second navigation](../../apps/marketing-generator/src/app/app.component.ts#L41) occupied 333 of 844 pixels. The landing action began at document y=1900, custom entry at 3883 on the next page and first editable field at 10477 on the results page. Desktop positions were 1666, 2197 and 5258. These positions describe layout, not mandatory scroll distances. A New Offer shortcut is visible.

This sampled the initial concept, two configurations and one custom business. No customer panel, physical device trial, hosted test or new model evaluation was conducted. The previous [technical pass](evidence/2026-12-12-signal-foundry/README.md) stands. It did not establish copy quality.

## Release priorities and retest

1. Capture the intended audience and exact action plus optional destination in plain language. Preserve them across outputs. Test a repair shop, community event and software launch for contradictory actions, invented claims, grammar and internal labels.
2. Start with a custom offer and one requested output. Move catalog presets, strategy choices and version management behind optional controls. Use one compact header with shared navigation. Put the editable result and download action together.
3. Separate internal notes from public exports. Open every asset outside the app and check links, missing media and final copy. Label incomplete drafts clearly.
4. Observe five first-time business users on phone and desktop. Proposed release gate: at least four independently export usable copy within five minutes, with no incorrect action or internal instructions in any final output.

## After SF1–SF4 · Provisional reviewer score 6.9/10

December 13, 2026. The 3.7 score above describes the original build. Using the same weights, the local redesign earns 6 for copy, 7 for first use, 7 for exports, 8 for recovery and 8 for responsive access. This is an engineering assessment with no participant data. Public release remains on hold.

- **SF1** opens the business form immediately. A user can reuse the current business, enter a specific audience and location, and supply the exact action and an optional link. Sample products remain available.
- **SF2** uses the brief across web, email, social and print. Six concepts retain the exact custom action through block regeneration. A sample result was “Pine Street Bikes — Same-day bicycle repairs” with “Call 555-0142 to book a repair”. The drafts share much of their wording. Review tone and repetition, particularly when selecting a feature as the headline.
- **SF3** replaces the double header with one navigation row. On the 390 × 844 trial, header height fell from 333 to 55 CSS pixels. The start action appeared at y=301, first business input at 496, HTML download at 635 and first editable field at 1197 on their respective pages. The editor still requires scrolling. At 1440 × 900 the header was 63 pixels high and the first editable field began at 891.
- **SF4** places the preview and downloads together, hides comparisons and history under an expandable section, and removes internal labels and image prompts from public HTML. Missing images are omitted. An optional validated destination makes the action a link. The sample files are standalone documents. Physical print sizing and inbox rendering have not been certified.
- **SF5 automated checks** used [three briefs](../../tools/marketing/check-campaigns.cjs) in fresh Chrome profiles at both sizes. Pine Street Bikes used a telephone link, Friends of Cedar Park used email and Field Notes used HTTPS. All 24 initial HTML outputs retained the supplied action, link, offer, audience, location where supplied and distinguishing detail. The test opened each file separately and checked for leaked instructions. It did not contact destinations. Final presentation changes were followed by the [workspace walkthrough](../../tools/marketing/check-workspace.cjs) at 390 and 1280 pixels. All eight automated accessibility scans passed, along with keyboard edits, recovery, versioning, import, downloads, storage failures and offline model fallback.

The production build passed with a 798.89 kB initial bundle and component stylesheet budget warnings. Application tests passed 157/157 and theme-model tests passed 69/69. Nx Cloud declined cache uploads. Verification was local. The optional live model, alternate themes, manual screen reader use and the target host were outside this run.

### SF5 first-use trial · 0 of 5 completed

Recruit five people who have never used the product, including at least two phone users. Start each in a clean profile. Give them one sample business and its desired action, without navigation instructions. Ask them to prepare a customer-facing draft, change one sentence and download the result. Start timing at the home page. Stop when the file opens outside the app. Do not send or publish anything.

For each session record a participant code, device, scenario, elapsed time, any help or hesitation, whether the person can explain where the campaign is saved, and whether they would use the copy with light edits. Independently check the file for invented claims, misplaced notes and the correct destination. Keep participant identities and personal business details out of the report.

Pass when at least four of five independently finish within five minutes and every final output has the correct action and no internal instructions. Record failures before revising the score. No invitations have been sent.

## Artwork and print follow-up · December 13

The HTML-only assessment above predates the design renderer. The provisional score and human trial remain open pending a new review. Use **Campaign artwork** to compare a built-in illustration, an uploaded image and an optional custom image before exporting. Ask each tester to open the downloaded document outside the application.

- The local development server rendered two pictures through ComfyUI with the existing Stable Diffusion 1.5 checkpoint on CPU. One request took 69 seconds and the other took 71 seconds. The second full browser run generated a bicycle picture, downloaded the PDF and artwork, reloaded the project and downloaded the same image again with matching SHA-256 hashes. A request missing consent returned HTTP 400. ComfyUI was bound to loopback. Ollama continued to handle text separately.
- The [Chrome campaign check](../../tools/marketing/check-campaigns.cjs) tested the three synthetic businesses at 390 and 1440 pixels, including PDF dimensions and annotations, poster PNG dimensions and changing illustrations. The workspace walk passed recovery and eight automated accessibility scans with image AI disabled. The production build and 163 application tests passed. The existing stylesheet budget warnings remain.
- A separate mobile check exported all nine material surfaces. PDF inspection confirmed a Letter flyer, a two-page landscape Letter brochure and a two-sided 3.5 × 2 inch business card. The flyer text was extracted and the AI flyer and revised brochure were rendered for visual inspection. No physical printing, human usability sessions or production rollout took place.
- The app uses a fixed illustration library or a configured image renderer. Image quality and consistency require review. Check for malformed details, unintended cropping, contrast and accurate contact information. PDF generation uses a raster background with selectable text when encoding allows. Browser storage can fill quickly with embedded photos. Keep private project backups.

## SF7 · Coordinated campaign download and Fooocus

The development app generated two bicycle pictures through the private Fooocus adapter. Both HTTP requests succeeded in about 16 seconds. The browser showed Fooocus as the source, saved the image and returned identical artwork bytes after reload. ComfyUI remains a manual alternative. The temporary private tunnel and adapter are development dependencies.

For repeatable visual review, the five-format run replayed the saved second picture through the browser test. The ZIP contained 20 files. The five PDFs opened with seven pages total, including both sides of the card and both brochure sheets. The seven page PNGs, shared picture, three HTML files, three text files and unsent email were present. A MIME parser recovered the subject, text, HTML and inline JPEG without defects. The square ad now uses the picture aspect ratio within a bounded area. The card frames wide photos with brand colors.

The production build, Compose configuration and all 166 unit tests passed. The campaign check exercised all three sample briefs at 390 and 1440 pixels with and without shared pictures. The workspace check passed offline fallback, local recovery, edits, exports and automated accessibility scans. Nx Cloud remote caching was unavailable. Shared style budget warnings remain.

Keep public release on hold. The wizard still relies on templates for most copy. A first-use trial, review of each channel by a marketer, physical print and fold checks, and email client compatibility checks remain open. The sample uses invented contact information. No email was sent and no campaign was published.

## Custom campaign generation · December 13

Earlier artwork tests used the results editor. A custom brief could skip Design, the wizard did not offer picture generation and the model contract requested only headlines. One previous headline call took 24.6 seconds against a 25-second deadline. A separate failed request cannot be attributed to a particular user.

Design and Review now expose separate image and text actions. Ollama writes selected channels and the lead direction’s headline and front-facing material copy. Existing proof blocks, the call to action and five template alternatives are retained. Failed writing stays in the wizard for retry. The browser adds picture data after the text request.

A fresh synthetic bicycle shop campaign skipped the catalog and went directly from Formats to Review on the development server. The Fooocus call returned HTTP 502 after the remote host stopped responding. The private tunnel dropped. SSH and primary Ollama were also unreachable. The cause on the remote host is unknown.

A separate run explicitly selected ComfyUI and the local Qwen 2.5 7B Ollama model. Rendering took 76.6 seconds and writing took 27.4 seconds. The response contained distinct web, email, social and print text. The flyer and square ad were in the ZIP, archive integrity passed, and the artwork hash matched after reload. This verifies the local path only. The production build, 171 unit tests and workspace checks passed. Keep the public release on hold pending remote provider recovery, copy quality review and the earlier print, email and first-use checks.
