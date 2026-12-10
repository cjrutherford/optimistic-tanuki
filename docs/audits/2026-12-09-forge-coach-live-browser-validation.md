# Forge coach and specialists: live browser validation

Validated at `http://forgeofwill.localhost:8081` through the shared T3 browser with a newly registered synthetic account. No intercepted or canned AI responses were used in this validation.

## Passed

- Selected Patricia P. Project as main coach; her live Qwen3 reply proposed a ten-minute garden action and one follow-up question.
- Coach/specialist switching and conversation clearing were disabled during the live request.
- Selecting Sam Codewell required a reviewed brief before a second request was sent.
- Sam received empty conversation history and the explicit brief, without the earlier private coaching transcript. His live Qwen3 reply recommended a single HTML/JavaScript file and a concrete first coding step.
- Patricia remained the main coach. An edited specialist finding returned to her preserved conversation, without sending another model request.
- Coaching was absent from browser persistence before consent. Opt-in saved it; reload restored the coach, original conversation and returned finding.
- Stopping memory removed the saved profile entry. A fresh browser sign-in showed a fresh coach selection and no previous conversation. The earlier automated browser test separately verifies reload after erasure.

Both live responses identified the correct persona, returned HTTP 201, used no project tools and requested no project changes. No JavaScript error events were observed during those requests.

## Limits and observations

This is a smoke test of two live responses, not a comparative personality benchmark. It does not establish long-term coaching quality, cross-device continuity, or shared-project permission enforcement. The coach reply was somewhat verbose and showed literal Markdown emphasis markers in the chat; those are presentation refinements, not failures of the handoff flow.

Raw test requests/results and screenshot paths: `.runtime-artifacts/forge-coach-live-browser-results.json`. Synthetic credentials are not included. Browser memory was erased at the end; the synthetic test account remains.

## Markdown follow-up

The literal formatting markers observed above are now handled by the shared chat UI's marked-based renderer, including partial assistant responses. Raw HTML is escaped, unsafe links are omitted, external images remain descriptive text, and Angular sanitization stays enabled. Human chat messages retain their existing text behavior.

Verification: 28 renderer/message-list tests and 24 conversation tests passed; Forge development build passed. The updated authenticated coach/specialist browser workflow passed in 5.7 seconds with explicit DOM checks for emphasis, lists, code, links and escaped HTML. That browser formatting response is deterministic, separate from the live-model smoke test documented above.
