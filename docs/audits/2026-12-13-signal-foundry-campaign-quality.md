# Signal Foundry campaign quality review

December 13, 2026 · Local development · Hopeful Aspirations Industries test

## Review scope

The brief offered custom web apps, mobile apps and integrations to small businesses, with a free 30-minute discovery call. The customer problem was entering the same order in three places. Contact details and links are fictional. The original seven exports scored 5/10 in an informal review. This assessment uses the same business facts and a new palette and art direction. It measures creative output, not production readiness.

The second run used the Blueprint preset and optional miniature studio series. The artist received lighting and material direction. Three scenes were regenerated in the studio. A cold writer request timed out and one revision was rate-limited. Retrying preserved the images. The saved AI draft includes the successful retries and suggested revisions. I then edited six pieces in the studio, leaving the business card alone. The edits connected the examples to order entry, qualified a promise about synchronizing data, and gave the email a practical agenda. No exported file was retouched.

## Scores

These are subjective marks out of ten, weighted equally across the five criteria. They measure this example only.

| Criterion                     | AI draft after retries | Edited campaign | Reason                                                                                                                                   |
| ----------------------------- | ---------------------: | --------------: | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Specificity and accuracy      |                      6 |               9 | The writer repeated general claims. The edited copy names the customer task and proposes a discovery conversation.                       |
| Artwork relevance and variety |                      8 |               8 | Seven distinct images. The model-building theme connects the pieces, though some metaphors have little direct connection to software.    |
| Format and readability        |                    8.5 |             8.5 | Poster leads with imagery, flyer leads with type, and the brochure has a three-part narrative. Small print still needs a physical proof. |
| Brand consistency             |                    8.5 |             8.5 | Repeated colors, typography and graphic motifs. The sample has no approved logo or corporate identity.                                   |
| Next step                     |                    8.5 |               9 | Readable links and scannable codes. The edited email explains what to bring to the call. The sample URLs are placeholders.               |
| **Mean**                      |                **7.9** |         **8.6** | No buyer research, conversion data or independent panel.                                                                                 |

## Evidence and limitations

- The app exported seven pieces with seven unique Fooocus images. Repeating the browser's JPEG conversion matched each provider image to the corresponding saved piece and archived image.
- All 20 size and orientation choices rendered in a local canvas check using the sample. The default seven exports were inspected. The 320 × 50 ad needed a wider name row. An individual campaign can still exceed the layout limits.
- The flyer and poster PDF links and decoded QR codes pointed to the booking path. The business card code pointed to the homepage. Checked the social caption, HTML email action and opt-out targets, and ZIP integrity. No email was sent. No purchase, live booking, physical fold or printed QR test was performed.
- The copy review showed seven suggestions across the AI draft and none after editing. A clear checklist cannot establish accuracy. Review unsupported product claims, crops and image artifacts manually.
- Marketing-generator build, lint and 191 unit tests passed. Browser exercises covered the asset set, editing, interrupted generation, retry, refresh, approval and reset. This exercise used the development server and a separate test profile.

## Follow-up on copy failures and brochure coverage

The earlier development log recorded three rejected responses in nine writer calls. All three reported 273 input tokens and 25 output tokens. The log did not record the format or rejection reason, so those counts cannot identify a specific piece or prove these were three different failures.

Studio copy now carries field limits in the model schema. Invalid output gets one correction within the original deadline. A static field and reason can appear in the studio and operator log without including rejected copy. Transport errors leave the draft in place. In a new run with the same fictional brief, all seven Qwen responses passed on the first attempt. The validation pass measures usable structure and selected guardrails. It does not certify the truth of the copy. The original brochure draft promised an outcome using “ensure” and the email repeated its subject in different words.

The previous miniature prompts used a fixed scene per format. Adding the offer while retaining long descriptions of materials still yielded lamps and decorative objects. The revised series compresses the styling cues and uses the offer, customer problem and panel purpose. The brochure now requests separate artwork for the cover, flap and three inside panels. The contact panel stays text-only by default. An existing brochure can request the missing images from Asset setup.

Chrome recovery check with simulated provider responses passed. The first request received a busy response with a one-second delay. The studio retried it, continued through a center-panel failure, saved four images and retried only the center after reload. The development run also required resuming after interruptions. It does not establish unattended completion time or production availability.

The edited proof uses manually revised wording and selected rerenders. The center image originally showed delivery trucks when prompted with a parcel. Switching the subject to connected software screens yielded a dashboard. Only the center image hash changed in this final pass. The dashboard illustrates software, but the text still explains the integration. The other ten images remained intact. All eleven archived JPEGs matched distinct Fooocus responses after the same browser conversion. ZIP integrity, booking links, email action and opt-out targets, social link and three printed QR codes were checked.

Build and lint passed. All 196 unit tests passed after the last prompt change. A simulated writer response exercised the extra correction for unsupported assurances added after the live copy run. The raw sample predates that guard. Review claims, incidental screen text and crops before publication.

## Background generation and creative review

The studio now generates a concept, messaging direction and visual narrative when AI writing is enabled. The writer receives that direction separately from the source facts. The editor compares the selected pieces, requests a bounded revision and leaves review notes. Explicit image subjects remain under the user's control. Optional vision review examines generated images and tries one replacement for a weak image. A second rejection preserves the original for human review.

On the development server a synthetic Hopeful Aspirations Industries flyer was submitted, the originating page closed, and a new page reconnected. Qwen produced a plan. The writer supplied a number absent from the brief and the studio kept that task pending. Fooocus produced artwork. The vision model flagged the original and the replacement, so the original remained in the project with review notes. This took several minutes on the shared GPU. A direct copy retry after restricting numeric output completed but added an unsupported risk-free offer. That case now has an explicit guard and regression test.

Independent checks covered the following behavior.

- The file-backed queue resumed a five-image job across two server instances with a simulated renderer. The first completed image was not repeated. A different browser key could not read the job.
- A separate Chrome exercise used simulated responses for seven drafts and eleven images. Stopping collection, closing the tab and reopening it resulted in a single submission. The saved project contained the plan, artwork and copy. The studio requested removal of server results after saving.
- The direct workflow, seven-format package export, mobile restoration, keyboard controls and failed panel retry passed browser checks. Adaptive layout tests measured line wrapping, fixed outer margins, text allocation and photo limits.
- Compose configuration validated. No production deployment, multi-worker coordination test or public load test was performed. The queue assumes a single process, a trusted network and persistent private storage. A crash may repeat an in-progress step. AI judgment remains fallible and requires human review.

A subsequent live HAI copy-only run submitted a flyer and social post, closed the originating page and reconnected. The editor requested revisions for both. Both drafts saved, no tasks remained pending and the server acknowledged deletion. The copy shared “Enter an order once, sync everywhere.” A final local review now flags repeated multiword sentences across formats while allowing the same CTA. The seven-piece background test used controlled provider responses. A complete seven-piece run with live vision review was not performed.
