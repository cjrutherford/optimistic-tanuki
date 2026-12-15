import { computed } from '@angular/core';
import {
  GeneratedPicture,
  requestPicture,
  withPicture,
} from '../services/campaign-image';
import type { MaterialSurface } from '../types';
import {
  palettes,
  colorFields,
  validColor,
} from '../services/campaign-palette';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { actionUrl } from '../services/export-content';
import {
  TextInputComponent,
  TextAreaComponent,
  CheckboxComponent,
  SelectComponent,
} from '@optimistic-tanuki/form-ui';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AUDIENCE_PERSONAS, OFFERING_PRESETS } from '../data/presets';
import { MATERIAL_FORMAT_PRESETS } from '../data/material-format-presets';
import { MarketingEnrichmentApiService } from '../services/marketing-enrichment-api.service';
import { MarketingGeneratorService } from '../services/marketing-generator.service';
import { MarketingInsightsService } from '../services/marketing-insights.service';
import {
  MarketingStateService,
  DEFAULT_REQUEST,
} from '../services/marketing-state.service';
import {
  DeliveryModel,
  GenerationRequest,
  ChannelType,
  MarketingMaterialType,
  MaterialDeliverableRequest,
  OfferingPreset,
  PricingModel,
} from '../types';

function cloneRequest(request: GenerationRequest): GenerationRequest {
  return JSON.parse(JSON.stringify(request)) as GenerationRequest;
}

@Component({
  selector: 'app-create-page',
  imports: [
    CommonModule,
    FormsModule,
    TextInputComponent,
    ButtonComponent,
    StateMessageComponent,
    SelectComponent,
    TextAreaComponent,
    CheckboxComponent,
  ],
  template: `
    <section class="studio-shell">
      <article class="wizard-panel">
        <div class="panel-head">
          <h1>Create a campaign</h1>
          <p>
            Start with your business. You can edit every draft before sharing.
          </p>
        </div>

        <div class="steps">
          <button
            *ngFor="let label of stepLabels; let idx = index"
            type="button"
            [class.active]="step() === idx"
            [disabled]="
              drawing() ||
              generating() ||
              (idx > 0 && !canAdvance()) ||
              (idx > 1 && invalidLink()) ||
              (idx === 4 && invalidColors())
            "
            (click)="visit(idx)"
            [attr.aria-current]="step() === idx ? 'step' : null"
          >
            {{ idx + 1 }}. {{ label }}
          </button>
        </div>

        <form
          (ngSubmit)="step() === 4 ? generate() : next()"
          class="wizard-form"
        >
          @if(step()===3 || step()===4){
          <section class="generation-options" aria-label="Campaign generation">
            <div>
              <h2>Campaign copy</h2>
              @if(aiEnabled()&&availability()?.writer===false&&!useLocalWriter){
              <otui-state-message
                tone="warning"
                headline="The primary Ollama model is unavailable. Check the connection or use templates."
              />
              <otui-button
                tone="neutral"
                [disabled]="checkingProviders()"
                (action)="enrichmentApi.checkProviders()"
              >
                {{
                  checkingProviders()
                    ? 'Checking…'
                    : 'Recheck Ollama connection'
                }}
              </otui-button>
              } @if(hasLocalWriter()){
              <lib-checkbox
                name="localWriter"
                [(ngModel)]="useLocalWriter"
                [disabled]="generating()"
                label="Use Ollama on this app server instead of the primary server"
              />
              }
              <lib-checkbox
                name="includeAiPolish"
                [(ngModel)]="request.includeAiPolish"
                [disabled]="!aiEnabled() || generating()"
                (ngModelChange)="copyError.set('')"
                [label]="
                  aiEnabled()
                    ? 'Write campaign copy with Ollama'
                    : 'Ollama is unavailable on this host'
                "
              />
              <p>
                {{
                  request.includeAiPolish
                    ? 'Create drafts sends your brief and template drafts to the server. Ollama writes the first direction’s headline, front-facing material copy and selected channels. Your exact call to action stays in place. Five alternatives use local templates.'
                    : 'Copy will use local templates. No text model request will be sent.'
                }}
              </p>
            </div>
            <div>
              <h2>Campaign picture</h2>
              @if(renderer()==='Fooocus'&&availability()?.fooocus===false){
              <otui-state-message
                tone="warning"
                headline="Fooocus did not respond. Choose another generator or use a local illustration."
              />
              <otui-button
                tone="neutral"
                [disabled]="checkingProviders()"
                (action)="enrichmentApi.checkProviders()"
              >
                {{
                  checkingProviders()
                    ? 'Checking…'
                    : 'Recheck Fooocus connection'
                }}
              </otui-button>
              } @if(imageProviders().length){
              <lib-select
                label="Image generator"
                name="wizardProvider"
                [options]="providerOptions()"
                [ngModel]="renderer()"
                (ngModelChange)="chosenProvider.set($event)"
                [disabled]="drawing() || generating()"
              />
              <lib-text-area
                name="imagePrompt"
                label="Image description"
                [(ngModel)]="imagePrompt"
                [rows]="3"
                [maxlength]="600"
                [disabled]="drawing() || generating()"
              />
              <p>
                Only this description goes to {{ renderer() }} when you generate
                a picture. It may be retained. The first direction will use it
                on each design’s front.
              </p>
              <otui-button
                [disabled]="drawing() || generating() || !imagePrompt.trim()"
                (action)="generatePicture()"
                >{{
                  drawing()
                    ? 'Generating picture…'
                    : 'Generate image with ' + renderer()
                }}</otui-button
              >
              @if(picture();as art){
              <p role="status">
                {{ art.provider }} picture ready. Check the preview before
                creating drafts.
              </p>
              <otui-button
                tone="neutral"
                [disabled]="drawing() || generating()"
                (action)="picture.set(null); refreshPreview()"
                >Use local illustration instead</otui-button
              >
              } @if(pictureError()){<otui-state-message
                tone="warning"
                [headline]="pictureError()"
              />} }@else{
              <p>
                Image generation is unavailable on this host. Your campaign will
                use local illustrations.
              </p>
              }
            </div>
          </section>
          }
          <ng-container [ngSwitch]="step()">
            <section *ngSwitchCase="0" class="block">
              @if(previousBrief(); as prior){
              <otui-button tone="neutral" (action)="reuseBusiness(prior)"
                >Reuse details for {{ prior.customApp.name }}</otui-button
              >
              }
              <details>
                <summary>
                  Use a sample product or switch back to your business
                </summary>
                <div class="selection-grid">
                  <button
                    *ngFor="let offering of offerings"
                    type="button"
                    class="selection-card"
                    [class.selected]="
                      request.selectedOfferingId === offering.id &&
                      request.offeringKind !== 'custom-app'
                    "
                    (click)="selectPreset(offering)"
                  >
                    <span class="badge">{{ offeringBadge(offering) }}</span>
                    <strong>{{ offering.name }}</strong>
                    <small>{{ offering.summary }}</small>
                  </button>

                  <button
                    type="button"
                    class="selection-card custom-card"
                    [class.selected]="request.offeringKind === 'custom-app'"
                    (click)="selectCustomApp()"
                  >
                    <span class="badge">Custom</span>
                    <strong>Your business</strong>
                    <small>Write your own brief.</small>
                  </button>
                </div>
              </details>
              <div
                *ngIf="request.offeringKind === 'custom-app'"
                class="brief-form"
              >
                <h3>Your business</h3>
                <label>
                  <span>Business name</span>
                  <input [(ngModel)]="request.customApp.name" name="name" />
                </label>
                <label>
                  <span>Type of business</span>
                  <input
                    [(ngModel)]="request.customApp.category"
                    name="category"
                  />
                </label>
                <label>
                  <span>What are you promoting?</span>
                  <textarea
                    [(ngModel)]="request.customApp.summary"
                    name="summary"
                  ></textarea>
                </label>
                <label>
                  <span>What’s included?</span>
                  <textarea
                    [(ngModel)]="request.customApp.features"
                    name="features"
                    placeholder="Flat tire repairs and brake adjustments"
                  ></textarea>
                </label>
                <label>
                  <span>What makes it special?</span>
                  <textarea
                    [(ngModel)]="request.customApp.differentiators"
                    name="differentiators"
                    placeholder="Walk-ins welcome until 5 pm"
                  ></textarea>
                </label>
                <label>
                  <span>What should customers do? Use the exact wording.</span>
                  <input
                    [(ngModel)]="request.customApp.primaryGoal"
                    placeholder="Call 555-0142 to book a repair"
                    name="primaryGoal"
                  />
                </label>
              </div>

              <p
                class="validation-copy"
                *ngIf="request.offeringKind === 'custom-app' && !canAdvance()"
              >
                Fill in each business detail to continue.
              </p>
            </section>

            <section *ngSwitchCase="1" class="block">
              <h2>Who do you want to reach?</h2>
              <lib-text-input
                label="Who is this for? (optional)"
                name="customers"
                placeholder="People who cycle to work"
                [(ngModel)]="request.customers"
              />
              <lib-text-input
                label="Location (optional)"
                name="location"
                placeholder="Tifton, Georgia"
                [(ngModel)]="request.location"
              />
              <lib-text-input
                label="Link for your call to action (optional)"
                name="destination"
                placeholder="https://, tel: or mailto:"
                [hasError]="invalidLink()"
                [errorMessage]="
                  invalidLink()
                    ? 'Enter a full https://, tel: or mailto: link.'
                    : ''
                "
                [(ngModel)]="request.destination"
              />
              <details>
                <summary>Choose an audience example</summary>
                <div class="persona-grid">
                  <button
                    *ngFor="let persona of personas"
                    type="button"
                    class="persona-card"
                    [class.selected]="request.audienceId === persona.id"
                    (click)="
                      request.audienceId = persona.id;
                      request.customers = persona.label
                    "
                  >
                    <strong>{{ persona.label }}</strong>
                    <p>{{ persona.profile }}</p>
                    <small>{{ persona.desiredOutcome }}</small>
                  </button>
                </div>
              </details>
            </section>

            <section *ngSwitchCase="2" class="block matrix">
              <h2>What do you want to make?</h2>
              <lib-text-input
                label="Campaign focus (optional)"
                name="promotion"
                placeholder="Spring sale, opening day or a new service"
                [(ngModel)]="request.promotion"
              />
              <label>
                <span>Campaign goal</span>
                <select
                  [(ngModel)]="request.campaignIntent"
                  name="campaignIntent"
                >
                  <option value="awareness">Introduce my business</option>
                  <option value="conversion">Encourage a response</option>
                  <option value="launch">Announce a launch</option>
                </select>
              </label>
              <label>
                <span>Main format</span>
                <select [(ngModel)]="request.channel" name="channel">
                  <option value="web">Web</option>
                  <option value="email">Email</option>
                  <option value="social">Social</option>
                </select>
              </label>
              <div class="channel-bundle-block">
                <span>Also create</span>
                <div class="channel-toggle-grid">
                  <label
                    class="checkbox"
                    *ngFor="let channelOption of channelOptions"
                  >
                    <input
                      type="checkbox"
                      [checked]="isSecondaryChannelSelected(channelOption)"
                      (change)="toggleSecondaryChannel(channelOption)"
                      [disabled]="request.channel === channelOption"
                    />
                    <span>{{ channelOption | titlecase }}</span>
                  </label>
                </div>
              </div>
              <label>
                <span>Tone</span>
                <select [(ngModel)]="request.tone" name="tone">
                  <option value="editorial">Editorial</option>
                  <option value="direct">Direct</option>
                  <option value="technical">Technical</option>
                  <option value="warm">Warm</option>
                </select>
              </label>
              <p>
                Choose your PDF and PNG designs. If you leave them all
                unchecked, we’ll include a letter flyer.
              </p>
              <div class="deliverable-grid">
                <button
                  *ngFor="let option of deliverableOptions"
                  type="button"
                  class="deliverable-card"
                  [attr.aria-pressed]="
                    isDeliverableSelected(option.type, option.formatId)
                  "
                  [class.selected]="
                    isDeliverableSelected(option.type, option.formatId)
                  "
                  (click)="toggleDeliverable(option.type, option.formatId)"
                >
                  <strong>{{ option.label }}</strong>
                  <small>{{ option.meta }}</small>
                </button>
              </div>
            </section>

            <section *ngSwitchCase="3" class="block brand-block">
              <h2>Design your campaign</h2>
              <p>
                Choose a palette, then tap any color to adjust it. The preview
                updates as you work.
              </p>
              <div
                class="palette-grid"
                role="group"
                aria-label="Color palettes"
              >
                @for(palette of palettes;track palette.label){
                <otui-button
                  tone="neutral"
                  [emphasis]="
                    paletteName() === palette.label ? 'solid' : 'outline'
                  "
                  [ariaLabel]="
                    palette.label +
                    (paletteName() === palette.label ? ' selected' : '')
                  "
                  (action)="applyPalette(palette.label)"
                >
                  <span class="palette-choice">
                    <span class="palette-strip" aria-hidden="true">
                      @for(field of colorFields;track field.key){<span
                        [style.background-color]="palette[field.key]"
                      ></span
                      >}
                    </span>
                    <span>{{ palette.label }}</span>
                  </span>
                </otui-button>
                }
              </div>
              <div class="design-workspace">
                <div class="design-controls">
                  <strong aria-live="polite">{{ paletteName() }}</strong>
                  @for(field of colorFields;track field.key){
                  <lib-text-input
                    [colorPicker]="true"
                    [label]="field.label + ' color'"
                    [name]="field.key"
                    [ngModel]="request.brand[field.key]"
                    (ngModelChange)="
                      request.brand[field.key] = $event; refreshPreview()
                    "
                    [hasError]="!validColor(request.brand[field.key])"
                    [errorMessage]="
                      validColor(request.brand[field.key])
                        ? ''
                        : 'Enter a six-digit hex color such as #28645F.'
                    "
                  />
                  }
                  <lib-select
                    label="Design style"
                    name="treatment"
                    [options]="treatments"
                    [ngModel]="request.brand.treatment || 'studio'"
                    (ngModelChange)="
                      request.brand.treatment = $event; refreshPreview()
                    "
                  />
                  <p>{{ styleDescription() }}</p>
                </div>
                <figure class="proof">
                  <lib-select
                    label="Preview format"
                    name="previewFormat"
                    [options]="previewOptions"
                    [ngModel]="previewFormat"
                    (ngModelChange)="previewFormat = $event; refreshPreview()"
                  />
                  @if(previewError()){<otui-state-message
                    tone="warning"
                    [headline]="previewError()"
                  />} @else if(preview()){<img
                    [src]="preview()"
                    [alt]="summaryOffering() + ' design preview'"
                  />}
                  <figcaption>
                    First direction preview. AI copy is written when you create
                    drafts.
                  </figcaption>
                </figure>
              </div>
              <details>
                <summary>Artwork notes and designer handoff</summary>
                <div class="brand-grid">
                  <lib-text-input
                    label="Visual style for the image"
                    name="visualStyle"
                    [(ngModel)]="request.brand.visualStyle"
                    placeholder="Hand-drawn, soft afternoon light"
                  />
                  <lib-text-area
                    label="Image direction"
                    name="visualDirection"
                    [(ngModel)]="request.visualDirection"
                    [rows]="3"
                    (ngModelChange)="refreshPreview()"
                  />
                  <p class="full-width">
                    Use these notes to prepare an image description after
                    drafting. The following brand notes stay in your brief and
                    are not automatically placed on designs.
                  </p>
                  <lib-text-input
                    label="Brand name"
                    name="businessName"
                    [(ngModel)]="request.brand.businessName"
                  />
                  <lib-text-input
                    label="Tagline"
                    name="tagline"
                    [(ngModel)]="request.brand.tagline"
                  />
                  <lib-text-input
                    label="Logo URL"
                    name="logoUrl"
                    [(ngModel)]="request.brand.logoUrl"
                  />
                  <lib-checkbox
                    label="Prepare extra image descriptions for a designer"
                    name="generateImages"
                    [(ngModel)]="request.generateImages"
                  />
                </div>
              </details>
            </section>
            <section *ngSwitchCase="4" class="block">
              <h2>Review</h2>
              <p>
                Check claims and links before publishing. Generate to create a
                local project. Changes to this form are temporary until then.
              </p>
              <div class="review-card">
                <p><strong>Offer:</strong> {{ summaryOffering() }}</p>
                <p *ngIf="request.offeringKind === 'custom-app'">
                  {{ request.customApp.summary }} ·
                  {{ request.customApp.primaryGoal }}
                </p>
                <p>
                  {{ request.location }} {{ request.promotion }}
                  {{ request.destination }}
                </p>
                <p><strong>Audience:</strong> {{ summaryAudience() }}</p>
                <p>
                  <strong>Plan:</strong> {{ request.campaignIntent }} /
                  {{ request.channel }} / {{ request.tone }}
                </p>
                <p>
                  <strong>Formats:</strong>
                  {{ bundledChannelSummary() }}
                  · {{ selectedDeliverableSummary() }}
                </p>
                <p>
                  <strong>Design</strong> · {{ paletteName() }} ·
                  {{ request.brand.treatment || 'studio' | titlecase }}
                </p>
                <span
                  class="palette-strip"
                  role="img"
                  [attr.aria-label]="
                    'Selected colors ' +
                    request.brand.primaryColor +
                    ', ' +
                    request.brand.secondaryColor +
                    ', ' +
                    request.brand.accentColor
                  "
                >
                  @for(field of colorFields;track field.key){<span
                    [style.background-color]="request.brand[field.key]"
                    [title]="field.label + ' ' + request.brand[field.key]"
                  ></span
                  >}
                </span>
                @if(previewError()){<otui-state-message
                  tone="warning"
                  [headline]="previewError()"
                />} @else if(preview()){<img
                  class="review-proof"
                  [src]="preview()"
                  alt="First draft preview"
                />}
                <p>
                  <otui-button tone="neutral" (action)="visit(3)"
                    >Adjust design</otui-button
                  >
                </p>
              </div>
            </section>
          </ng-container>

          @if(copyError()){<otui-state-message
            tone="warning"
            [headline]="copyError()"
          />} @if(generating() && request.includeAiPolish){
          <p role="status">
            Ollama is writing your campaign. Allow up to two minutes.
          </p>
          }
          <div class="actions">
            <button
              type="button"
              class="ghost"
              (click)="back()"
              [disabled]="step() === 0 || drawing() || generating()"
            >
              Back
            </button>
            <button
              type="button"
              class="ghost"
              (click)="next()"
              *ngIf="step() < stepLabels.length - 1"
              [disabled]="
                (step() === 0 && !canAdvance()) ||
                (step() === 1 && invalidLink()) ||
                (step() === 3 && (drawing() || invalidColors()))
              "
            >
              Next
            </button>
            <button
              type="submit"
              [disabled]="
                drawing() ||
                generating() ||
                invalidLink() ||
                invalidColors() ||
                !canAdvance()
              "
              class="primary"
              *ngIf="step() === stepLabels.length - 1"
            >
              {{
                generating()
                  ? 'Preparing campaign…'
                  : copyError()
                  ? 'Retry AI copy'
                  : 'Create drafts'
              }}
            </button>
          </div>
        </form>
      </article>

      <aside class="summary-panel" *ngIf="selectedOffering()">
        <span class="eyebrow">Live brief</span>
        <h2>{{ summaryOffering() }}</h2>
        <p>{{ summaryAudience() }}</p>
        <div class="positioning-card">
          <span class="eyebrow">Message context</span>
          <p>
            {{
              request.visualDirection.trim() ||
                'Add the offer promise, proof, and objections you want the bundle to carry.'
            }}
          </p>
        </div>
        <div class="positioning-card" *ngIf="selectedOffering() as offering">
          <span class="eyebrow">Positioning snapshot</span>
          <p>
            <strong>{{ offering.name }}</strong> {{ offering.positioning }}
          </p>
          <p>{{ offering.valueProposition }}</p>
          <div class="summary-list-block" *ngIf="offering.objectives?.length">
            <strong>Objectives</strong>
            <ul>
              <li *ngFor="let objective of offering.objectives">
                {{ objective }}
              </li>
            </ul>
          </div>
          <div class="summary-list-block" *ngIf="offering.proofPoints?.length">
            <strong>Proof points</strong>
            <ul>
              <li *ngFor="let proofPoint of offering.proofPoints">
                {{ proofPoint }}
              </li>
            </ul>
          </div>
          <div
            class="summary-list-block"
            *ngIf="
              offering.deliveryModel ||
              offering.pricingModel ||
              offering.selfHostedNote
            "
          >
            <strong>Commercial posture</strong>
            <ul>
              <li *ngIf="offering.deliveryModel">
                Delivery model:
                {{ describeDeliveryModel(offering.deliveryModel) }}
              </li>
              <li *ngIf="offering.pricingModel">
                Pricing model: {{ describePricingModel(offering.pricingModel) }}
              </li>
              <li *ngIf="offering.selfHostedNote">
                Self-hosted: {{ offering.selfHostedNote }}
              </li>
            </ul>
          </div>
        </div>
        <dl>
          <div>
            <dt>Objective</dt>
            <dd>{{ request.campaignIntent }}</dd>
          </div>
          <div>
            <dt>Channel</dt>
            <dd>{{ request.channel }}</dd>
          </div>
          <div>
            <dt>Bundled channels</dt>
            <dd>{{ bundledChannelSummary() }}</dd>
          </div>
          <div>
            <dt>Bundle scope</dt>
            <dd>{{ request.deliverables.length }} material selections</dd>
          </div>
          <div>
            <dt>Brand</dt>
            <dd>{{ request.brand.businessName || 'Not set' }}</dd>
          </div>
        </dl>
      </aside>
    </section>
  `,
  styles: [
    `
      .studio-shell {
        display: grid;
        grid-template-columns: minmax(0, 1.18fr) minmax(290px, 0.82fr);
        gap: 1rem;
      }

      .wizard-panel,
      .summary-panel,
      .selection-card,
      .persona-card,
      .review-card,
      .deliverable-card,
      .channel-banner {
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        border-radius: var(--border-radius-lg, 20px);
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 90%,
          transparent
        );
        box-shadow: var(--shadow-lg, 0 18px 60px rgba(0, 0, 0, 0.25));
      }

      .wizard-panel,
      .summary-panel {
        padding: 1.4rem;
      }

      .panel-head h1,
      .summary-panel h2,
      .block h2 {
        margin: 0.35rem 0 0.8rem;
        font-family: var(--font-heading, 'Instrument Serif', serif);
        font-weight: 500;
        line-height: 0.96;
        text-wrap: balance;
      }

      .panel-head h1 {
        font-size: clamp(2.5rem, 5vw, 4.7rem);
        max-width: 26ch;
      }

      .panel-head p,
      .summary-panel p,
      .section-copy {
        color: var(--muted, rgba(255, 255, 255, 0.72));
        line-height: 1.6;
      }

      .steps {
        display: flex;
        gap: 0.65rem;
        flex-wrap: wrap;
        margin: 1rem 0 1.2rem;
      }

      .steps button,
      .actions button,
      .selection-card,
      .persona-card,
      .deliverable-card {
        transition: transform var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease),
          background var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease),
          border-color var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease),
          box-shadow var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease);
      }

      .steps button,
      .actions button {
        padding: 0.75rem 1rem;
        border-radius: 999px;
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        color: var(--muted, rgba(255, 255, 255, 0.72));
        background: transparent;
      }

      .steps button.active {
        color: var(--background, #081018);
        background: var(
          --primary-gradient,
          linear-gradient(135deg, #f59e0b, #0ea5e9)
        );
        border-color: transparent;
      }

      .selection-grid,
      .persona-grid,
      .deliverable-grid,
      .brand-grid {
        display: grid;
        gap: 0.9rem;
      }

      .selection-grid,
      .persona-grid,
      .deliverable-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .selection-card,
      .persona-card,
      .deliverable-card {
        text-align: left;
        padding: 1rem;
        cursor: pointer;
      }

      .selection-card.selected,
      .persona-card.selected,
      .deliverable-card.selected {
        border-color: var(--primary, #f59e0b);
        transform: translateY(-2px);
        background: color-mix(
          in srgb,
          var(--primary, #f59e0b) 14%,
          var(--surface, #10151c)
        );
      }

      .selection-card strong,
      .persona-card strong,
      .deliverable-card strong {
        display: block;
        margin: 0.45rem 0;
      }

      .selection-card small,
      .persona-card small,
      .persona-card p,
      .deliverable-card small {
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .badge {
        display: inline-flex;
        padding: 0.3rem 0.55rem;
        border-radius: 999px;
        background: var(--surface, #10151c);
        color: var(--foreground, #fff);
      }

      .brief-form,
      .matrix,
      .review-card,
      .outputs-block,
      .brand-block {
        margin-top: 1rem;
      }

      .channel-banner {
        display: grid;
        gap: 0.35rem;
        padding: 1rem;
        margin: 1rem 0;
      }

      .validation-copy {
        margin-top: 1rem;
        color: var(--warning, #f59e0b);
      }

      .brief-form,
      .brand-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .brief-form h3,
      .full-width {
        grid-column: 1 / -1;
      }

      label {
        display: grid;
        gap: 0.45rem;
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      input,
      select,
      textarea {
        width: 100%;
        border-radius: var(--border-radius-md, 14px);
        border: 1px solid
          color-mix(
            in srgb,
            var(--border, rgba(255, 255, 255, 0.12)) 90%,
            transparent
          );
        padding: 0.85rem 0.95rem;
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 86%,
          transparent
        );
        color: var(--foreground, #f7f1e6);
      }

      textarea {
        min-height: 6rem;
        resize: vertical;
      }

      .matrix {
        display: grid;
        gap: 0.85rem;
      }

      .channel-bundle-block {
        display: grid;
        gap: 0.65rem;
      }

      .channel-toggle-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.75rem;
      }

      .checkbox {
        grid-template-columns: auto 1fr;
        align-items: center;
      }

      .actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.8rem;
        margin-top: 1.2rem;
      }

      .actions button[disabled] {
        opacity: 0.45;
        cursor: not-allowed;
      }

      .ghost {
        color: var(--foreground, #f7f1e6);
      }

      .primary {
        color: var(--background, #081018);
        background: var(
          --primary-gradient,
          linear-gradient(135deg, #f59e0b, #0ea5e9)
        );
        border-color: transparent;
      }

      .summary-panel dl {
        display: grid;
        gap: 0.8rem;
      }

      .positioning-card {
        display: grid;
        gap: 0.75rem;
        margin: 1rem 0 1.2rem;
        padding: 1rem;
        border-radius: var(--border-radius-md, 14px);
        border: 1px solid
          color-mix(
            in srgb,
            var(--border, rgba(255, 255, 255, 0.12)) 90%,
            transparent
          );
        background: color-mix(
          in srgb,
          var(--primary, #f59e0b) 8%,
          var(--surface, #10151c)
        );
      }

      .summary-list-block {
        display: grid;
        gap: 0.4rem;
      }

      .summary-list-block ul {
        margin: 0;
        padding-left: 1.1rem;
      }

      .summary-list-block li {
        color: var(--muted, rgba(255, 255, 255, 0.72));
        line-height: 1.5;
      }

      .summary-panel dt {
        color: var(--muted, rgba(255, 255, 255, 0.72));
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 0.12em;
      }

      .summary-panel dd {
        margin: 0.3rem 0 0;
        font-size: 1.05rem;
      }

      button:focus-visible,
      input:focus-visible,
      select:focus-visible,
      textarea:focus-visible {
        outline: 2px solid var(--primary, #f59e0b);
        outline-offset: 2px;
      }

      @media (max-width: 980px) {
        .studio-shell,
        .selection-grid,
        .persona-grid,
        .deliverable-grid,
        .brief-form,
        .brand-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
    `
      .generation-options {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
        gap: 1.5rem;
        padding: 1rem 0;
        border-bottom: 1px solid var(--border);
      }
      .generation-options > div {
        min-width: 0;
        display: grid;
        gap: 0.75rem;
        align-content: start;
      }
      .generation-options p,
      .generation-options h2 {
        margin: 0;
      }
      .generation-options p {
        font-size: 0.92rem;
        line-height: 1.5;
      }
      .palette-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
        gap: 0.6rem;
        margin: 1rem 0 1.5rem;
        --personality-control-height: 4.75rem;
        --personality-button-padding: 0.55rem 0.45rem;
      }
      .palette-choice {
        display: grid;
        gap: 0.4rem;
        width: 100%;
        font-size: 0.8rem;
      }
      .palette-strip {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        overflow: hidden;
        border-radius: 0.4rem;
        height: 1.65rem;
        box-shadow: 0 0 0 1px var(--border);
      }
      .review-card .palette-strip {
        max-width: 16rem;
        margin-bottom: 1rem;
      }
      .design-workspace {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
        gap: 1.75rem;
        align-items: start;
      }
      .design-controls,
      .proof {
        display: grid;
        gap: 0.85rem;
        min-width: 0;
        margin: 0;
      }
      .proof {
        position: sticky;
        top: 1rem;
      }
      .proof img,
      .review-proof {
        display: block;
        max-width: 100%;
        max-height: 26rem;
        object-fit: contain;
        margin: auto;
        box-shadow: var(--shadow-lg);
      }
      .proof figcaption,
      .design-controls p,
      .model-choice p {
        font-size: 0.92rem;
        line-height: 1.45;
        margin: 0;
      }
      .model-choice,
      .brand-block details {
        padding-block: 1rem;
        border-top: 1px solid var(--border);
        margin-top: 1rem;
      }
      .model-choice p {
        margin-top: 0.45rem;
      }
      @media (max-width: 700px) {
        .design-workspace {
          grid-template-columns: minmax(0, 1fr);
          gap: 1rem;
        }
        .proof {
          grid-row: 1;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          align-items: center;
          top: 0;
          z-index: 2;
          background: var(--surface, #10151c);
          padding: 0.6rem;
          gap: 0.5rem;
        }
        .proof img {
          max-height: 9rem;
          grid-column: 2;
          grid-row: 1/3;
        }
        .proof figcaption {
          font-size: 0.8rem;
          grid-column: 1;
        }
        .design-controls > * {
          scroll-margin-top: 15rem;
        }
        .wizard-panel {
          padding: 1rem;
        }
      }
      @media (max-height: 600px) {
        .proof {
          position: static;
        }
      }
      .steps button.active,
      .actions button.primary {
        background: var(--foreground);
        color: var(--background);
      }
      .studio-shell {
        grid-template-columns: minmax(0, 1fr);
        max-width: 860px;
        margin: auto;
      }
      .panel-head h1 {
        font-size: clamp(1.65rem, 4vw, 2.4rem);
      }
      summary {
        cursor: pointer;
        padding: 0.75rem 0;
      }
      .steps button {
        padding: 0.55rem;
      }
      .brief-form {
        gap: 0.7rem;
      }
      textarea {
        min-height: 4rem;
      }
    `,
  ],
})
export class CreatePageComponent {
  protected readonly stepLabels = [
    'Business',
    'Audience',
    'Formats',
    'Design',
    'Review',
  ];
  protected readonly offerings = OFFERING_PRESETS;
  protected readonly personas = AUDIENCE_PERSONAS;
  protected readonly channelOptions: ChannelType[] = ['web', 'email', 'social'];
  protected readonly step = signal(0);
  protected readonly request = cloneRequest({
    ...inject(MarketingStateService).request(),
    brand: DEFAULT_REQUEST.brand,
    offeringKind: 'custom-app',
    selectedOfferingId: null,
    customers: '',
    location: '',
    promotion: '',
    destination: '',
    customApp: {
      name: '',
      category: '',
      summary: '',
      features: '',
      differentiators: '',
      primaryGoal: '',
    },
    visualDirection: '',
    includeAiPolish: false,
  });
  protected readonly deliverableOptions = this.buildDeliverableOptions();
  private readonly lifetime = inject(DestroyRef);
  protected readonly generating = signal(false);
  protected readonly summaryOffering = () =>
    this.request.offeringKind === 'custom-app'
      ? this.request.customApp.name || 'Custom app'
      : this.offerings.find(
          (offering) => offering.id === this.request.selectedOfferingId
        )?.name || 'Select an offering';
  protected readonly summaryAudience = () =>
    this.request.customers?.trim() || 'General public';
  protected readonly customBriefMissingFields = () => {
    if (this.request.offeringKind !== 'custom-app') {
      return [];
    }

    return [
      this.request.customApp.name,
      this.request.customApp.category,
      this.request.customApp.summary,
      this.request.customApp.features,
      this.request.customApp.differentiators,
      this.request.customApp.primaryGoal,
    ].filter((value) => !value.trim());
  };
  protected readonly invalidLink = () =>
    !!this.request.destination?.trim() && !actionUrl(this.request.destination);
  protected readonly canAdvance = () =>
    this.request.offeringKind !== 'custom-app' ||
    this.customBriefMissingFields().length === 0;
  protected readonly selectedOffering = () =>
    this.request.offeringKind === 'custom-app'
      ? undefined
      : this.withMarketingDefaults(
          this.offerings.find(
            (offering) => offering.id === this.request.selectedOfferingId
          )
        );

  private readonly router = inject(Router);
  private readonly state = inject(MarketingStateService);
  protected readonly previousBrief = () => {
    const prior = this.state.request();
    return prior.offeringKind === 'custom-app' && prior.customApp.name.trim()
      ? prior
      : null;
  };
  protected reuseBusiness(prior: GenerationRequest) {
    this.selectCustomApp();
    this.request.customApp = { ...prior.customApp };
    this.request.customers = prior.customers;
    this.request.location = prior.location;
    this.request.destination = prior.destination;
    this.request.audienceId = prior.audienceId;
    this.request.brand = { ...prior.brand };
    this.request.visualDirection = prior.visualDirection;
  }
  private readonly generator = inject(MarketingGeneratorService);
  protected readonly enrichmentApi = inject(MarketingEnrichmentApiService);
  protected readonly aiEnabled = this.enrichmentApi.enabled ?? signal(false);
  protected readonly checkingProviders =
    this.enrichmentApi.checkingProviders ?? signal(false);
  protected readonly availability =
    this.enrichmentApi.availability ?? signal(null);
  protected readonly hasLocalWriter =
    this.enrichmentApi.localWriter ?? signal(false);
  protected useLocalWriter = false;
  protected readonly imageProviders =
    this.enrichmentApi.imageProviders ?? signal<string[]>([]);
  protected readonly chosenProvider = signal('');
  protected readonly providerOptions = computed(() =>
    this.imageProviders().map((value) => ({ value, label: value }))
  );
  protected readonly renderer = computed(() =>
    this.imageProviders().includes(this.chosenProvider())
      ? this.chosenProvider()
      : this.imageProviders()[0]
  );
  protected readonly drawing = signal(false);
  protected readonly picture = signal<GeneratedPicture | null>(null);
  protected readonly pictureError = signal('');
  protected readonly copyError = signal('');
  protected imagePrompt = '';
  private previousPrompt = '';
  private preparePrompt() {
    if (this.imagePrompt && this.imagePrompt !== this.previousPrompt) return;
    const r = this.request;
    this.imagePrompt = [
      r.offeringKind === 'custom-app'
        ? r.customApp.category
        : this.summaryOffering(),
      r.offeringKind === 'custom-app' ? r.customApp.summary : '',
      r.promotion,
      r.brand.visualStyle,
      r.visualDirection,
      'Wide editorial photograph, clear central subject, natural light, no text or logos.',
    ]
      .filter(Boolean)
      .join('. ')
      .slice(0, 600);
    this.previousPrompt = this.imagePrompt;
  }
  protected async generatePicture() {
    if (this.drawing() || this.generating() || !this.imagePrompt.trim()) return;
    this.drawing.set(true);
    this.pictureError.set('');
    try {
      const picture = await requestPicture(
        this.imagePrompt.trim(),
        this.renderer()
      );
      if (this.lifetime.destroyed) return;
      this.picture.set(picture);
      this.refreshPreview();
    } catch (error) {
      this.enrichmentApi.checkProviders?.();
      this.pictureError.set(
        error instanceof Error
          ? error.message
          : 'Image generation failed. Please retry.'
      );
    } finally {
      this.drawing.set(false);
    }
  }
  private attachPicture(surface: MaterialSurface) {
    const art = this.picture();
    return art
      ? withPicture(
          surface,
          art.src,
          art.provider,
          art.description,
          this.summaryOffering()
        )
      : surface;
  }
  private readonly insights = inject(MarketingInsightsService);

  private withMarketingDefaults(
    offering: OfferingPreset | undefined
  ): OfferingPreset | undefined {
    if (!offering) {
      return undefined;
    }

    return {
      ...offering,
      positioning:
        offering.positioning ||
        `${
          offering.name
        } is positioned around ${offering.differentiators[0].toLowerCase()}.`,
      valueProposition:
        offering.valueProposition ||
        `${offering.name} helps teams act on ${offering.summary.toLowerCase()}`,
      objectives: offering.objectives?.length
        ? offering.objectives
        : [
            `Increase clarity around ${offering.name}`,
            `Turn interest into a stronger first response`,
          ],
      proofPoints: offering.proofPoints?.length
        ? offering.proofPoints
        : [
            `${offering.features[0]} keeps the offer concrete`,
            `${offering.differentiators[0]} differentiates the product`,
          ],
    };
  }

  selectPreset(offering: OfferingPreset): void {
    this.request.customers = offering.audienceHint;
    this.request.offeringKind = offering.kind;
    this.request.selectedOfferingId = offering.id;
  }

  selectCustomApp(): void {
    this.request.customers = '';
    this.request.offeringKind = 'custom-app';
    this.request.selectedOfferingId = null;
  }

  offeringBadge(offering: OfferingPreset): string {
    switch (offering.kind) {
      case 'service':
        return 'Service';
      case 'library':
        return 'Package';
      default:
        return 'App';
    }
  }

  protected readonly colorFields = colorFields;
  protected readonly validColor = validColor;
  protected readonly palettes = palettes;
  protected readonly treatments = [
    { value: 'studio', label: 'Studio' },
    { value: 'editorial', label: 'Editorial' },
    { value: 'bold', label: 'Bold' },
  ];
  protected styleDescription() {
    return this.request.brand.treatment === 'editorial'
      ? 'Serif headlines and labels for a magazine feel.'
      : this.request.brand.treatment === 'bold'
      ? 'Primary color backgrounds, strong sans serif type and accented actions.'
      : 'A mix of serif and sans serif type tailored to each format.';
  }
  protected paletteName() {
    return (
      palettes.find((p) =>
        colorFields.every(
          ({ key }) => p[key] === this.request.brand[key].toLowerCase()
        )
      )?.label ?? 'Custom colors'
    );
  }
  protected applyPalette(label: string) {
    const palette = palettes.find((p) => p.label === label);
    if (!palette) return;
    for (const { key } of colorFields) this.request.brand[key] = palette[key];
    this.refreshPreview();
  }
  protected invalidColors() {
    return colorFields.some(({ key }) => !validColor(this.request.brand[key]));
  }
  protected previewFormat = '';
  protected previewOptions: { label: string; value: string }[] = [];
  protected readonly preview = signal('');
  protected readonly previewError = signal('');
  private previewRevision = 0;
  protected visit(index: number) {
    this.preview.set('');
    this.step.set(index);
    if (typeof document !== 'undefined') {
      const steps = document.querySelector('.wizard-panel .steps');
      if (steps && steps.getBoundingClientRect().top < 0)
        steps.scrollIntoView?.({ block: 'start' });
    }
    if (index === 3 || index === 4) {
      this.preparePrompt();
      this.enrichmentApi.checkProviders?.();
      this.previewOptions = this.deliverableOptions
        .filter((o) => this.isDeliverableSelected(o.type, o.formatId))
        .map((o) => ({ label: o.label, value: o.formatId }));
      if (!this.previewOptions.length)
        this.previewOptions = [
          { label: 'Letter Flyer', value: 'flyer-letter' },
        ];
      if (!this.previewOptions.some((o) => o.value === this.previewFormat))
        this.previewFormat = this.previewOptions[0].value;
      this.refreshPreview();
    }
  }
  protected refreshPreview() {
    const revision = ++this.previewRevision;
    this.previewError.set('');
    if (this.invalidColors()) {
      this.preview.set('');
      this.previewError.set(
        'Correct the highlighted colors to update the preview.'
      );
      return;
    }
    setTimeout(async () => {
      if (
        this.lifetime.destroyed ||
        revision !== this.previewRevision ||
        this.step() < 3
      )
        return;
      try {
        const request = this.normalizedRequest();
        request.includeAiPolish = false;
        const [{ artwork, compose, paint }, concepts] = await Promise.all([
          import('../services/campaign-document'),
          this.generator.generateConcepts(request),
        ]);
        if (this.lifetime.destroyed || revision !== this.previewRevision)
          return;
        const asset =
          concepts[0].materialOutputs.find(
            (a) => a.formatId === this.previewFormat
          ) ?? concepts[0].materialOutputs[0];
        const surface = this.attachPicture(asset.surfaces[0]);
        const page = paint(
          compose(asset, surface, request, await artwork(request, surface))
        );
        if (revision !== this.previewRevision) return;
        this.preview.set(page.toDataURL('image/jpeg', 0.88));
      } catch (e) {
        this.preview.set('');
        this.previewError.set(
          e instanceof Error
            ? e.message
            : 'Could not preview the selected format.'
        );
      }
    }, 100);
  }
  next(): void {
    if (
      this.drawing() ||
      !this.canAdvance() ||
      (this.step() === 1 && this.invalidLink()) ||
      (this.step() === 3 && this.invalidColors())
    ) {
      return;
    }

    this.visit(Math.min(this.step() + 1, this.stepLabels.length - 1));
  }

  back(): void {
    this.visit(Math.max(this.step() - 1, 0));
  }

  isDeliverableSelected(
    type: MarketingMaterialType,
    formatId: string
  ): boolean {
    return this.request.deliverables.some(
      (item) => item.type === type && item.formatId === formatId
    );
  }

  toggleDeliverable(type: MarketingMaterialType, formatId: string): void {
    if (this.isDeliverableSelected(type, formatId)) {
      this.request.deliverables = this.request.deliverables.filter(
        (item) => !(item.type === type && item.formatId === formatId)
      );
      return;
    }

    this.request.deliverables = [
      ...this.request.deliverables,
      { type, formatId, quantity: 1 },
    ];
  }

  currentChannelOutputLabel(): string {
    switch (this.request.channel) {
      case 'web':
        return 'Landing page draft with proof and CTA blocks.';
      case 'email':
        return 'Email sequence draft with subject, preview, and body copy.';
      case 'social':
        return 'Social campaign draft with hook, caption, and proof lines.';
    }
  }

  isSecondaryChannelSelected(channel: ChannelType): boolean {
    return this.request.secondaryChannels.includes(channel);
  }

  toggleSecondaryChannel(channel: ChannelType): void {
    if (channel === this.request.channel) {
      return;
    }

    this.request.secondaryChannels = this.isSecondaryChannelSelected(channel)
      ? this.request.secondaryChannels.filter((item) => item !== channel)
      : [...this.request.secondaryChannels, channel];
  }

  bundledChannelSummary(): string {
    return [
      this.request.channel,
      ...this.request.secondaryChannels.filter(
        (channel) => channel !== this.request.channel
      ),
    ]
      .map((channel) => channel[0].toUpperCase() + channel.slice(1))
      .join(', ');
  }

  describeDeliveryModel(deliveryModel: DeliveryModel): string {
    switch (deliveryModel) {
      case 'hosted':
        return 'Hosted';
      case 'self-hosted':
        return 'Self-hosted';
      case 'hybrid':
        return 'Hybrid hosted and self-hosted';
      case 'npm-package':
        return 'npm package';
    }
  }

  describePricingModel(pricingModel: PricingModel): string {
    switch (pricingModel) {
      case 'metered':
        return 'Metered usage';
      case 'block-usage':
        return 'Block usage';
      case 'subscription-unlimited':
        return 'Subscription unlimited';
      case 'free':
        return 'Free';
    }
  }

  selectedDeliverableSummary(): string {
    if (!this.request.deliverables.length) {
      return 'Letter Flyer (default)';
    }

    return this.request.deliverables
      .map(
        (item) =>
          this.deliverableOptions.find(
            (option) =>
              option.type === item.type && option.formatId === item.formatId
          )?.label || item.type
      )
      .join(', ');
  }

  async generate(): Promise<void> {
    if (
      this.drawing() ||
      this.generating() ||
      this.invalidLink() ||
      this.invalidColors() ||
      !this.canAdvance()
    ) {
      return;
    }

    const normalizedRequest = this.normalizedRequest();
    const workspaceName = this.summaryOffering();
    this.copyError.set('');
    this.generating.set(true);
    try {
      const baseConcepts = await this.generator.generateConcepts(
        normalizedRequest
      );
      const generationResult = normalizedRequest.includeAiPolish
        ? await this.enrichmentApi.generateConcepts(
            normalizedRequest,
            baseConcepts,
            true,
            this.useLocalWriter
          )
        : null;
      const concepts = generationResult
        ? this.applyProvenance(
            generationResult.concepts,
            true,
            generationResult.generationApplied
          )
        : this.applyProvenance(baseConcepts, false, false);
      if (this.lifetime.destroyed) return;
      if (generationResult && !generationResult.generationApplied) {
        this.enrichmentApi.checkProviders?.();
        this.copyError.set(
          'Ollama did not return usable campaign copy. Your brief and picture are still here. Retry or turn off AI copy to use templates.'
        );
        return;
      }
      if (this.picture() && concepts[0]) {
        for (const design of concepts[0].materialOutputs) {
          if (design.surfaces.length)
            design.surfaces[0] = this.attachPicture(design.surfaces[0]);
        }
      }
      this.state.createWorkspace(workspaceName, normalizedRequest, concepts);
      this.insights.logEvent({
        type: 'generation_requested',
        workspaceId: this.state.currentWorkspace()?.id || undefined,
        metadata: {
          channel: normalizedRequest.channel,
          bundledChannels: normalizedRequest.secondaryChannels.join(','),
          ...(generationResult?.usage
            ? {
                promptTokens: generationResult.usage.promptTokens,
                completionTokens: generationResult.usage.completionTokens,
                model: generationResult.usage.model,
              }
            : {}),
        },
      });
      await this.router.navigate([
        '/offers',
        this.state.currentWorkspace()?.id,
      ]);
    } finally {
      this.generating.set(false);
    }
  }

  private normalizedRequest(): GenerationRequest {
    return {
      ...cloneRequest(this.request),
      customApp:
        this.request.offeringKind === 'custom-app'
          ? { ...this.request.customApp }
          : {
              name: '',
              category: '',
              summary: '',
              features: '',
              differentiators: '',
              primaryGoal: '',
            },
      secondaryChannels: this.request.secondaryChannels.filter(
        (channel) => channel !== this.request.channel
      ),
    };
  }

  private applyProvenance(
    concepts: Awaited<
      ReturnType<MarketingGeneratorService['generateConcepts']>
    >,
    includeAiPolish: boolean,
    generationApplied: boolean
  ): Awaited<ReturnType<MarketingGeneratorService['generateConcepts']>> {
    return concepts.map((concept) => ({
      ...concept,
      generationProvenance: !includeAiPolish
        ? ('template-only' as const)
        : generationApplied && concept.generationMode === 'llm'
        ? ('ai-generated' as const)
        : generationApplied && concept.generationMode === 'hybrid'
        ? ('ai-enriched' as const)
        : generationApplied
        ? ('template-only' as const)
        : ('ai-fallback' as const),
    }));
  }

  private buildDeliverableOptions(): Array<{
    type: MarketingMaterialType;
    formatId: string;
    label: string;
    meta: string;
  }> {
    return (
      Object.entries(MATERIAL_FORMAT_PRESETS) as [
        MarketingMaterialType,
        Array<{
          id: string;
          label: string;
          surfaces: string[];
          width: number;
          height: number;
        }>
      ][]
    ).flatMap(([type, presets]) =>
      presets.map((preset) => ({
        type,
        formatId: preset.id,
        label: preset.label,
        meta: `${preset.width}×${preset.height} · ${
          preset.surfaces.length
        } surface${preset.surfaces.length > 1 ? 's' : ''}`,
      }))
    );
  }
}
