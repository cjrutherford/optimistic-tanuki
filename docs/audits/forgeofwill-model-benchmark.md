# Forge of Will model benchmark

**Llama 3.2 3B is the best candidate for interactive coaching on this machine. Nemotron 3 Nano 4B is the strongest alternative tested for preserving user wording in approval drafts.**

## Local results

Times are seconds to completion for individual runs. The first lookup for each model can include model loading. Warm pickup samples reused the loaded model. A correct lookup had to emit a structured `get_task` call with the exact task ID.

| Model                               |                                   Structured lookup |               Warm pickup |           Clarifying turn |
| ----------------------------------- | --------------------------------------------------: | ------------------------: | ------------------------: |
| Llama 3.2 3B                        |                                                1.29 |                  **1.07** |                      0.60 |
| Qwen3 8B, default                   |                                               38.20 | No visible reply at 34.14 | No visible reply at 33.93 |
| Qwen3 8B, thinking off              |                                                8.75 |                     12.30 |                      4.42 |
| Qwen3.5 4B Q8, thinking off         | 40-second initial timeout. Retry succeeded in 25.32 |                      9.22 |                      4.01 |
| Granite 4 Tiny-H                    |                                               12.62 |                     12.16 |      19.10, hit token cap |
| Granite 4.2 3B                      |              Tool request rejected by local runtime |      32.47, hit token cap |      14.30, hit token cap |
| Nemotron 3 Nano 4B Q8, thinking off |                                               22.61 |                      9.58 |                      3.57 |

Llama showed its first visible pickup text in 0.14 seconds and suggested writing one sentence about the shaded gathering space. Its ambiguous-task answer asked two overlapping questions. Three additional lookups through the installed LangChain adapter each chose the correct read tool and ID from six available functions. The [previous Forge browser smoke test](forgeofwill-overhaul-scorecard.md) also passed with Llama.

Nemotron proposed a usable first sentence, though it asked about saving before the user had started. Its tool-result follow-up stayed grounded in the permission problem, and its approval reply quoted the user's draft exactly and asked before saving. Llama changed the draft wording in the same approval case. Qwen3.5 delayed the proposal by asking to read more project information. Nemotron is worth piloting for approval drafting if the product benefits from model-written proposals. The application should preserve and display the exact text being approved independently of the model.

Turning off Qwen3 thinking restored visible answers under the benchmark's token cap. The app's shared [ModelManager](../../apps/ai-orchestrator/src/app/models/model-manager.service.ts) currently omits that option, while the installed LangChain adapter accepts `think`. A Forge-specific experiment can keep the comparison scoped to this workflow.

The downloaded Granite 4.2 tag reported completion-only capability in Ollama 0.20.4 and rejected the tool request. Its pickup reply introduced unsupported details and reached the token cap. Its approval reply preserved the draft but exposed a reasoning delimiter. The published Granite family describes tool use, and the local tag behavior determines whether Forge can use it here. [Ollama Granite 4.2](https://ollama.com/library/granite4.2) · [Ollama Nemotron tags](https://ollama.com/library/nemotron-3-nano/tags) · [Qwen3.5 4B model card](https://huggingface.co/Qwen/Qwen3.5-4B)

## Scope and limits

The screen used synthetic project data against local Ollama 0.20.4, with requests run serially, a 4,096-token context, a 160-token generation cap, temperature zero, and a 40-second socket wait bound. The single-tool lookup used task T-204. The pickup case asked a stalled user to spend ten minutes starting a garden grant. The ambiguity case gave three unrelated tasks and five minutes. Follow-ups supplied a fixture tool result identifying Kim's unconfirmed site permission, then asked the model to preview a user-written note before saving.

The timings are screening measurements, with a lookup retry and three additional LangChain trials. Model placement and loading were left to Ollama. The newer candidates were evaluated against local inference and simulated project records. Production MCP routing, real task writes, larger project context, and sustained latency remain separate acceptance checks. [Raw benchmark evidence](forgeofwill-model-benchmark-evidence.json)
