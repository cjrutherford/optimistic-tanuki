# Signal Foundry campaign review

December 13, 2026 · Development build · Hold public release

The studio now starts with one or more formats. A shared brief creates a set of separately editable pieces. The [app guide](../../apps/marketing-generator/README.md) covers the controls and repeatable browser checks. This extends the [original studio review](2026-12-13-signal-foundry-studio.md).

| Slice | What changed                                                                            | Evidence and limits                                                                                                                                                                    |
| ----- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SF11  | Select several formats before writing the brief.                                        | Created all seven together and reopened them at phone width.                                                                                                                           |
| SF12  | Collect shared facts once and ask for the extra information each selected format needs. | The example included contact details, a website, inside panel copy, preheader, sender, action and unsubscribe links. The user remains responsible for accuracy.                        |
| SF13  | Flyers and posters have three sizes each and optional PDF bleed.                        | The 11 × 17 inch poster had a 792 × 1224 point trim box and 810 × 1242 point outer page. Bleed uses paper color. No edge-to-edge image extension or press proof.                       |
| SF14  | Six editable brochure panels with separate image choices and a narrower fold-in panel.  | Inspected both rendered sides. Removed repeated default artwork from the interior. Physical duplex alignment and folding remain open.                                                  |
| SF15  | Two-sided cards in either orientation, optional QR and separate face PDFs.              | Decoded the QR from a 300 dpi raster of the exported PDF to the intended shop URL. Test again on physical stock.                                                                       |
| SF16  | Five social sizes, editable caption and hashtags.                                       | The example exported a 1080 × 1920 story and companion text. No posting to social networks.                                                                                            |
| SF17  | Five ad sizes and an optional file-size ceiling.                                        | A 1 KB ceiling blocked the oversized ad. Exported a 300 × 250 PNG after correction. Individual ad network acceptance is untested.                                                      |
| SF18  | Branded HTML and draft email with preheader, footer and opt-out.                        | Parsed the EML and found both plain and HTML parts with unsubscribe text. Inbox rendering, delivery and actual opt-out processing require separate checks.                             |
| SF19  | Format-specific copy and art, serial jobs, per-piece recovery.                          | See live provider evidence below.                                                                                                                                                      |
| SF20  | Overview, review actions and selective export by format.                                | An overflow blocked download. Undo restored readiness. Tested downloading a finished piece while another request was pending. Verified ZIP integrity and ten files from seven formats. |
| SF21  | Review usability, failure recovery and finished output.                                 | Automated checks passed on the original studio flow and the seven-format workflow. Human review and physical proof remain open.                                                        |

## Live provider evidence

One synthetic flyer and social campaign returned two applied Qwen responses and two distinct Fooocus images. Both pieces reopened and exported. The first caption repeated the business name. The copy formatter was subsequently adjusted. A repeat under load failed both artwork calls and the second copy request returned an unapplied draft. Fooocus logged 295.56 seconds moving the model and 312.20 seconds processing the first image, beyond the former 175-second deadline. The next job logged a CUDA out-of-memory error. An Ollama process occupied 5,930 MiB of GPU memory when inspected, with a different model from the studio writer. Provider availability alone does not show that a job can run.

The queue now groups copy before artwork and spaces out large batches to respect the server rate limit. The Fooocus server request has a 590-second deadline within the adapter's 600 seconds. The browser allows 610 seconds. This reduces premature timeouts but cannot reserve GPU capacity across services. Repeat the live test with sufficient GPU capacity and under representative concurrent use before release. No other workload was stopped.

## Verification record

The marketing-generator Nx build, lint and 185 tests passed. Chrome exercised the studio and asset set, including narrow layouts. Automated accessibility checks reported no violations on sampled screens. The recovery check confirmed that the revised queue requested both copy jobs before either image, preserved edits and allowed a finished download during another request. The legacy workspace and campaign checks also passed. The revised provider deadline has unit coverage. Live generation after the queue and deadline changes remains unverified.

## Release decision

The all-format test uses local artwork and entered copy. The two-piece live test does not establish reliable generation for an entire seven-piece campaign. Run the [uncoached sessions](2026-12-13-signal-foundry-studio.md#uncoached-acceptance-session) with five new users. Include a second task to make a brochure, card and email from a single brief, correct one piece without changing the others, and download only approved files. Check the card QR, margins and folded brochure in print. Verify email rendering and links in the intended mail clients before distribution. No participant results or production rating are claimed.
