# Signal Foundry studio review

December 13, 2026 · Local implementation · Hold public release

The [product reset](../plans/2026-12-13-signal-foundry-product-reset.md) defines the SF sequence below. Earlier numbers in the [wizard assessment](2026-12-13-signal-foundry-product-fit.md) refer to that separate workflow. Its provisional score does not measure the studio.

| Slice | Implemented                                                                                                                                             | Evidence and limits                                                                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SF1   | The working studio served as the interactive prototype. The main path starts with a format and ends with a download.                                    | Design review with the owner remains open. No separate mockup approval is implied.                                                                                                                |
| SF2   | Six examples, a custom brief, local suggestions for some business names, calls to action and links, and recent projects.                                | Suggestions require an explicit click. This is a short form with pattern matching. It cannot interpret arbitrary prose or conduct an interview.                                                   |
| SF3   | Optional copy and artwork run sequentially with progress, independent failure handling and no automatic provider change on failure.                     | A real browser request returned applied copy from Qwen and artwork from Fooocus. The offer, not an uploaded image, goes to the writer.                                                            |
| SF4   | Select a region or use the named controls, edit in place, zoom, undo and redo.                                                                          | Fixed regions, no freehand positioning. The email uses a reading view.                                                                                                                            |
| SF5   | Ten design families with layout, type, color and art direction.                                                                                         | Layout variety is most extensive for flyers. Narrow formats reuse geometry. Review the crop and actual print before distribution.                                                                 |
| SF6   | Reusable browser-local brand kits, color pickers, logo and photo upload.                                                                                | Reused a saved kit in a second project. No device sync or editable studio backup.                                                                                                                 |
| SF7   | Field suggestions, image replacement, crop controls, automatic IndexedDB saves, pending tasks and recovery.                                             | Forced both calls to fail, changed the headline, and retried only artwork. Stop waiting discards late responses. In-flight server work can still finish. Undo history lasts for this session.     |
| SF8   | Independent matching pieces, selected text replacement and selected-file ZIP.                                                                           | A flyer, square graphic, caption and email were opened or inspected outside the app. Check adapted copy and contact details on each piece.                                                        |
| SF9   | Missing fields, placeholder, link, contrast, fit and image softness checks. Letter PDF, two-sided brochure, business card, PNG, email and text exports. | The Letter PDF contained a 2550 × 3300 raster. Comparing the extracted raster to the exported PNG found zero different pixels. No physical proof, bleed, CMYK or PDF accessibility certification. |
| SF10  | Automated desktop and phone-width browser exercises, synthetic provider failures, live generation, and legacy regression checks.                        | No first-time users observed. No physical printer configured. No public deployment or release rating.                                                                                             |

## Repeat the checks

See the [app guide](../../apps/marketing-generator/README.md) for the studio command. Run the Nx production build before the legacy checks in `tools/marketing/check-workspace.cjs` and `tools/marketing/check-campaigns.cjs`. The studio check uses Chrome at 390 and 1440 pixels and axe on home, brief and editor. Viewport emulation does not cover physical touch devices. The live mode uses synthetic data and writes temporary files under /tmp. No production customer content was used.

## Uncoached acceptance session

Recruit five people who have never used Signal Foundry. Give each a fresh browser profile and only the following task. Observe silently. Do not point to a control, suggest AI settings or name a workflow.

> You run Pine Street Bikes in Tifton. You fix flat tires and adjust brakes the same day. Walk-ins are welcome until 5 pm. Your phone number is 555-0142. Make a window flyer with an orange bicycle. Before printing, change the closing time to 4 pm. Save the PDF, then make a matching social post.

Record time to a correct PDF and generation wait separately. Record help requests, wrong turns, factual errors, and whether the person would display the flyer as delivered. Ask them to find the saved design after reopening. Ask what they expected a button to do wherever they hesitated.

| Participant | PDF time | AI wait | Needed help | Accurate after change | Would distribute | Reopened | Notes |
| ----------- | -------- | ------- | ----------- | --------------------- | ---------------- | -------- | ----- |
| 1           | Pending  |         |             |                       |                  |          |       |
| 2           | Pending  |         |             |                       |                  |          |       |
| 3           | Pending  |         |             |                       |                  |          |       |
| 4           | Pending  |         |             |                       |                  |          |       |
| 5           | Pending  |         |             |                       |                  |          |       |

Require at least four independent completions in ten minutes. Investigate every incorrect fact, lost edit, inaccessible action or broken export before release. Print the flyer at actual size and the brochure on both sides, fold the sample, and check orientation, margins, legibility, image quality and panel order. Repeat on a real phone and with keyboard-only navigation. Keep the release on hold while these checks are open.
