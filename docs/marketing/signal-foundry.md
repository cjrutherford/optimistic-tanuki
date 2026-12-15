# Signal Foundry

![category](https://img.shields.io/badge/category-marketing-a855f7?style=flat-square)
![personality](https://img.shields.io/badge/personality-electric-f59e0b?style=flat-square)
![project](https://img.shields.io/badge/project-marketing--generator-6c7ce0?style=flat-square)
![maturity](https://img.shields.io/badge/maturity-active-3b82f6?style=flat-square)

Signal Foundry is the public-facing positioning for `marketing-generator`: a campaign workbench that turns product context into repeatable marketing output.

## Visual Identity

| Attribute           | Value                                                                               |
| ------------------- | ----------------------------------------------------------------------------------- |
| Default personality | `electric` — vibrant, kinetic, warm, conversational                                 |
| Why                 | A marketing workbench should feel as energetic as the campaigns it produces.        |
| Typography          | DM Serif Display headings, Work Sans body                                           |
| Borders & shadows   | Medium (2px) borders, neon glow shadows                                             |
| Animation           | Pulsing, normal speed                                                               |
| Catalog reference   | [`docs/design-system/personalities.md`](../design-system/personalities.md#electric) |

## Audience

- operators packaging a product or service for market
- platform or product teams that need consistent launch materials
- marketers who want a reusable workbench instead of one-off prompt sessions
- founders or agencies turning technical product context into buyer-ready materials

## Promise

Turn a structured brief into strategy directions, coordinated channel drafts, material assets, and export-ready campaign output that can be refined over time.

## Workflow

1. Capture the offer, audience, strategy, outputs, brand, and review needs in a structured brief.
2. Generate multiple campaign directions and compare the strongest concepts.
3. Refine the winning direction across web, email, social, and material formats.
4. Export the campaign package and preserve history for future iteration.

## Generation Modes

The wizard builds six editable directions. On enabled hosts, users can ask Ollama to write the lead direction’s headline, front-facing material copy, and selected web, email and social copy. The remaining five alternatives use local templates. The call to action stays as supplied. If the model fails, the user can retry or choose templates.

Design and Review both include an editable picture description and a separate generation action. On configured hosts, Fooocus or ComfyUI can supply the first picture for each design in the lead direction. The results editor also supports local illustrations, uploads and individual picture replacement.

## Proof

- five-step brief covering the offer, audience, formats, design and review
- concept gallery with shortlist, compare, and winner-selection workflow
- coordinated bundles across web, email, and social channels
- editable flyer, brochure, business-card, and web-ad materials with export support
- workspace history, restore points, and local-first refinement telemetry
- a ZIP containing printable PDFs, page PNGs, HTML, plain text and an unsent email draft when email is selected
- opt-in copywriting and image generation with separate controls

## Deployment Posture

Signal Foundry runs as the `marketing-generator` app in the same Nx workspace, SSR delivery model, shared gateway posture, and container workflow used elsewhere in the portfolio.

## Proof Of Platform Case Study

Signal Foundry is also the clearest proof-of-platform story in the repo: it is a full marketing campaign workbench built on the same stack being offered to developers and operators.

That matters because it shows the platform can already carry:

- a structured, multi-step operator workflow
- export-heavy frontend behavior with editable outputs
- shared gateway and service integration patterns
- real product delivery in the same Nx monorepo and deployment workflow used elsewhere in the portfolio

For external conversations, frame Signal Foundry as evidence that the platform is already supporting a real, opinionated application instead of a speculative developer platform pitch.

## Call To Action

Bring one launch brief into Signal Foundry, choose a direction from the generated concept set, refine the winning campaign, and export the package your team can actually ship.
