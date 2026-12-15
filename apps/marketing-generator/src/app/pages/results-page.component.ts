import { campaignColors, contrast } from '../services/campaign-palette';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { campaignPackage } from '../services/campaign-package';
import { CheckboxComponent } from '@optimistic-tanuki/form-ui';
import {
  actionUrl,
  imageSource,
  markdownText,
} from '../services/export-content';
import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import DOMPurify from 'isomorphic-dompurify';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MaterialRichTextEditorComponent } from '../components/material-rich-text-editor.component';
import { MaterialTemplatePreviewComponent } from '../components/material-template-preview.component';
import { AUDIENCE_PERSONAS } from '../data/presets';
import { MarketingEnrichmentApiService } from '../services/marketing-enrichment-api.service';
import { MarketingGeneratorService } from '../services/marketing-generator.service';
import { MarketingInsightsService } from '../services/marketing-insights.service';
import { MarketingStateService } from '../services/marketing-state.service';
import {
  CampaignAsset,
  CampaignConcept,
  ChannelOutput,
  ConceptWorkflowStatus,
  DeliveryModel,
  GenerationProvenance,
  GenerationRequest,
  MarketingWorkspace,
  MarketingWorkspaceStatus,
  MaterialSurface,
  PricingModel,
} from '../types';

function cloneRequest<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

type EditorSurfaceType = 'web' | 'email' | 'social' | 'material';

interface PreviewRegion {
  id: string;
  label: string;
  value: string;
  role: string;
  kind: 'channel' | 'material';
  outputId?: string;
  materialId?: string;
  surfaceId?: string;
  blockId: string;
}

interface EditorSurface {
  id: string;
  type: EditorSurfaceType;
  title: string;
  subtitle: string;
  description: string;
  output?: ChannelOutput;
  asset?: CampaignAsset;
  surface?: MaterialSurface;
  regions: PreviewRegion[];
}

@Component({
  selector: 'app-results-page',
  imports: [
    CommonModule,
    FormsModule,
    CheckboxComponent,
    ButtonComponent,
    StateMessageComponent,
    RouterLink,
    MaterialRichTextEditorComponent,
    MaterialTemplatePreviewComponent,
  ],
  template: `
    <section class="results-layout" *ngIf="concepts().length; else emptyState">
      <h1>{{ currentWorkspaceName() }}</h1>
      <p>
        Review the wording and check your links before sharing.
        {{ provenanceLabel(selectedConcept().generationProvenance) }}
      </p>
      @if(selectedMaterialOutput(); as asset){ @if(selectedMaterialSurface(); as
      surface){
      <app-material-template-preview
        id="artwork"
        [asset]="asset"
        [surface]="surface"
        [request]="request"
        [designs]="selectedConcept().materialOutputs"
        [imagesEnabled]="imagesEnabled()"
        [providers]="imageProviders()"
        (choose)="chooseDesign($event)"
        (changeArt)="changeArt($event)"
      />
      } }
      <section aria-label="Campaign package">
        <h2>Download the campaign</h2>
        <p>
          Get all {{ selectedConcept().materialOutputs.length }} designs as PDFs
          and page-by-page PNGs, plus HTML and plain text for each selected
          channel. Email includes an unsent .eml draft for compatible mail apps.
          Unzip the folder before opening the files.
        </p>
        @if(selectedMaterialSurface()){
        <lib-checkbox
          name="sharePicture"
          [(ngModel)]="sharePicture"
          label="Use the current picture across this download"
        />
        <p>
          When selected, the picture also appears in the HTML previews and email
          draft. Your saved designs stay as they are.
        </p>
        }
        <otui-button
          tone="neutral"
          [disabled]="packing()"
          (action)="downloadCampaign()"
          >{{
            packing() ? 'Preparing files…' : 'Download campaign ZIP'
          }}</otui-button
        >
        @if(packageError()){<otui-state-message
          tone="warning"
          [headline]="packageError()"
        />}
      </section>
      <details class="advanced">
        <summary>
          Compare versions, save a copy or change campaign settings
        </summary>
        <article class="gallery-panel">
          <div class="panel-head">
            <h2>Try a different version</h2>
          </div>

          <div class="gallery-grid">
            <article *ngFor="let concept of concepts()" class="concept-option">
              <button
                type="button"
                class="concept-card"
                [attr.aria-pressed]="selectedConcept().id === concept.id"
                [class.selected]="selectedConcept().id === concept.id"
                (click)="selectConcept(concept.id)"
              >
                <span class="meta"
                  >{{ concept.channelLabel }} ·
                  {{ concept.generationMode }}</span
                >
                <span class="workflow-pill">{{
                  workflowLabel(concept.workflowStatus)
                }}</span>
                <strong>{{ concept.headline }}</strong>
                <p>{{ concept.subheadline }}</p>
                <small>{{ concept.angle }}</small>
              </button>
              <div class="concept-actions">
                <button
                  type="button"
                  class="copy-mini"
                  (click)="
                    markConceptSelected(concept.id); $event.stopPropagation()
                  "
                >
                  Pick
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="
                    toggleShortlistConcept(concept.id); $event.stopPropagation()
                  "
                >
                  Shortlist
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="
                    toggleCompareConcept(concept.id); $event.stopPropagation()
                  "
                >
                  Compare
                </button>
              </div>
            </article>
          </div>
        </article>

        <div class="detail-panel">
          <section class="output-stack workspace-stack">
            <span class="eyebrow">Offer workspaces</span>
            <h3>{{ currentWorkspaceName() }}</h3>
            <label>
              <span>Workspace name</span>
              <input
                [ngModel]="workspaceName()"
                (ngModelChange)="workspaceName.set($event)"
                name="workspaceName"
              />
            </label>
            <div class="copy-actions">
              <button type="button" (click)="createWorkspaceFromCurrent()">
                New offer workspace
              </button>
              <button type="button" (click)="renameWorkspace()">Rename</button>
              <button type="button" (click)="duplicateWorkspace()">
                Duplicate
              </button>
              <button type="button" (click)="saveWorkspaceVersion()">
                Save version
              </button>
            </div>
            <div class="workspace-list">
              <button
                *ngFor="let workspace of workspaces()"
                type="button"
                class="channel-card"
                [class.active]="workspace.id === currentWorkspaceId()"
                [routerLink]="['/offers', workspace.id]"
              >
                <strong>{{ workspace.name }}</strong>
                <small>{{ workspace.concepts.length }} concepts</small>
              </button>
            </div>
            <div class="workspace-list" *ngIf="workspaceVersions().length">
              <h4>Version history</h4>
              <button
                *ngFor="let version of workspaceVersions()"
                type="button"
                class="channel-card"
                (click)="restoreWorkspaceVersion(version.id)"
              >
                <strong>{{ version.name }}</strong>
                <small>{{ version.createdAt | date : 'medium' }}</small>
              </button>
            </div>
          </section>

          <section class="output-stack">
            <span class="eyebrow">Workspace activity</span>
            <h3>Usage signals</h3>
            <div class="metric-grid">
              <article class="channel-card">
                <strong>{{ insightsSummary().generationRuns }}</strong>
                <small>generation runs</small>
              </article>
              <article class="channel-card">
                <strong>{{ insightsSummary().conceptSelections }}</strong>
                <small>concept selections</small>
              </article>
              <article class="channel-card">
                <strong>{{ insightsSummary().exports }}</strong>
                <small>downloads</small>
              </article>
              <article class="channel-card">
                <strong>{{ insightsSummary().blockRegenerations }}</strong>
                <small>block regenerations</small>
              </article>
            </div>
          </section>

          <section class="output-stack" *ngIf="comparedConcepts().length === 2">
            <span class="eyebrow">Compare concepts</span>
            <h3>Compare concepts</h3>
            <div class="compare-grid">
              <article
                class="channel-card"
                *ngFor="let concept of comparedConcepts()"
              >
                <span class="workflow-pill">{{
                  workflowLabel(concept.workflowStatus)
                }}</span>
                <strong>{{ concept.headline }}</strong>
                <p>{{ concept.subheadline }}</p>
                <ul class="rubric-list" *ngIf="concept.rubric">
                  <li>Clarity: {{ concept.rubric.clarity }}/10</li>
                  <li>
                    Differentiation: {{ concept.rubric.differentiation }}/10
                  </li>
                  <li>Specificity: {{ concept.rubric.specificity }}/10</li>
                  <li>Actionability: {{ concept.rubric.actionability }}/10</li>
                </ul>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="chooseComparedWinner(concept.id)"
                >
                  Choose as winner
                </button>
              </article>
            </div>
          </section>

          <div class="detail-card">
            <span class="eyebrow">Selected strategy</span>
            <div class="provenance-pill">
              {{ provenanceLabel(selectedConcept().generationProvenance) }}
            </div>
            <div class="workflow-pill">
              {{ workflowLabel(selectedConcept().workflowStatus) }}
            </div>
            <h2>{{ selectedConcept().headline }}</h2>
            <p class="detail-subhead">{{ selectedConcept().subheadline }}</p>
            <p
              role="status"
              class="copy-feedback"
              *ngIf="workspaceDecisionSummary()"
            >
              {{ workspaceDecisionSummary() }}
            </p>
            <div class="alignment-card">
              <span class="eyebrow">Feedback loop</span>
              <div class="feedback-grid">
                <button
                  type="button"
                  class="copy-mini"
                  (click)="submitConceptFeedback('positive', 'useful')"
                >
                  Useful
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="
                    submitConceptFeedback('positive', 'strongest-direction')
                  "
                >
                  Strongest direction
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="submitConceptFeedback('negative', 'too-generic')"
                >
                  Too generic
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="submitConceptFeedback('negative', 'too-long')"
                >
                  Too long
                </button>
              </div>
              <p class="detail-subhead">
                {{ selectedConceptFeedback().positive }} positive ·
                {{ selectedConceptFeedback().negative }} negative
                <span *ngIf="selectedConceptFeedback().topReason">
                  · top reason: {{ selectedConceptFeedback().topReason }}
                </span>
              </p>
            </div>
            <div
              class="alignment-card"
              *ngIf="
                selectedConcept().objectives?.length ||
                selectedConcept().proofPoints?.length
              "
            >
              <span class="eyebrow">Objective alignment</span>
              <p *ngIf="selectedConcept().positioning">
                {{ selectedConcept().positioning }}
              </p>
              <div class="alignment-grid">
                <section *ngIf="selectedConcept().objectives?.length">
                  <h3>Objectives</h3>
                  <ul>
                    <li *ngFor="let objective of selectedConcept().objectives">
                      {{ objective }}
                    </li>
                  </ul>
                </section>
                <section *ngIf="selectedConcept().proofPoints?.length">
                  <h3>Proof points</h3>
                  <ul>
                    <li
                      *ngFor="let proofPoint of selectedConcept().proofPoints"
                    >
                      {{ proofPoint }}
                    </li>
                  </ul>
                </section>
              </div>
            </div>
            <div
              class="alignment-card"
              *ngIf="
                selectedConcept().deliveryModel ||
                selectedConcept().pricingModel ||
                selectedConcept().selfHostedNote
              "
            >
              <span class="eyebrow">Commercial posture</span>
              <div class="alignment-grid">
                <section *ngIf="selectedConcept().deliveryModel">
                  <h3>Delivery model</h3>
                  <p>
                    {{
                      describeDeliveryModel(selectedConcept().deliveryModel!)
                    }}
                  </p>
                </section>
                <section *ngIf="selectedConcept().pricingModel">
                  <h3>Pricing model</h3>
                  <p>
                    {{ describePricingModel(selectedConcept().pricingModel!) }}
                  </p>
                </section>
              </div>
              <p *ngIf="selectedConcept().selfHostedNote">
                <strong>Self-hosted</strong>:
                {{ selectedConcept().selfHostedNote }}
              </p>
            </div>
            <div class="copy-actions">
              <button
                type="button"
                (click)="markConceptSelected(selectedConcept().id)"
              >
                Selected direction
              </button>
              <button type="button" (click)="copyConcept()">
                Copy strategy + outputs
              </button>
              <button type="button" (click)="downloadConceptBundle('markdown')">
                Download markdown
              </button>
              <button type="button" (click)="downloadConceptBundle('json')">
                Download JSON bundle
              </button>
              <button type="button" (click)="downloadConceptBundle('manifest')">
                Download manifest
              </button>
              <button type="button" class="secondary" routerLink="/create">
                Edit offer brief
              </button>
            </div>
            <p role="status" class="copy-feedback" *ngIf="copiedMessage()">
              {{ copiedMessage() }}
            </p>
            <div class="preview-frame">
              <span class="frame-label">{{
                selectedConcept().sectionType
              }}</span>
              <section *ngFor="let section of selectedConcept().sections">
                <h3>{{ section.title }}</h3>
                <p>{{ section.body }}</p>
              </section>
              <button type="button" class="inline-cta">
                {{ selectedConcept().cta }}
              </button>
            </div>
          </div>

          <form class="tuning-card" (ngSubmit)="regenerate()">
            <span class="eyebrow">Tuning</span>
            <h3>Regenerate with brief adjustments</h3>
            <label>
              <span>Audience</span>
              <select [(ngModel)]="request.audienceId" name="audienceId">
                <option *ngFor="let persona of personas" [value]="persona.id">
                  {{ persona.label }}
                </option>
              </select>
            </label>
            <label>
              <span>Intent</span>
              <select
                [(ngModel)]="request.campaignIntent"
                name="campaignIntent"
              >
                <option value="awareness">Awareness</option>
                <option value="conversion">Conversion</option>
                <option value="launch">Launch</option>
              </select>
            </label>
            <label>
              <span>Channel</span>
              <select [(ngModel)]="request.channel" name="channel">
                <option value="web">Web</option>
                <option value="email">Email</option>
                <option value="social">Social</option>
              </select>
            </label>
            <lib-checkbox
              name="useModel"
              [disabled]="!aiEnabled()"
              [(ngModel)]="useModel"
              [label]="
                aiEnabled()
                  ? 'Have Ollama write the first direction’s campaign copy from the brief and drafts'
                  : 'This host uses local templates only'
              "
            />
            <p>
              Regenerating the set saves a version first. Individual block
              changes use local templates. Remote image links can contact the
              image host when previewed or opened.
            </p>
            <button type="submit">Regenerate set</button>
          </form>
        </div>
        <section class="command-deck" *ngIf="concepts().length">
          <article class="deck-card deck-card-primary">
            <span class="eyebrow">Operating status</span>
            <h2>{{ workspaceStatus().currentWorkspaceName }}</h2>
            <p>
              {{ workspaceStatus().storageLabel }} ·
              {{ formatSavedAt(workspaceStatus().lastSavedAt) }}
            </p>
            <div class="deck-metrics">
              <div>
                <strong>{{ workspaceStatus().workspaceCount }}</strong>
                <span>workspaces</span>
              </div>
              <div>
                <strong>{{ workspaceStatus().currentVersionCount }}</strong>
                <span>versions</span>
              </div>
              <div>
                <strong>{{ workspaceStatus().conceptCount }}</strong>
                <span>concepts</span>
              </div>
            </div>
          </article>

          <article class="deck-card">
            <span class="eyebrow">Generation provenance</span>
            <h2>
              {{ provenanceLabel(selectedConcept().generationProvenance) }}
            </h2>
            <p>
              {{
                provenanceDescription(selectedConcept().generationProvenance)
              }}
            </p>
            <ul class="deck-list">
              <li>
                AI polish:
                {{
                  request.includeAiPolish
                    ? 'enabled for this run'
                    : 'disabled for this run'
                }}
              </li>
              <li>Primary channel: {{ request.channel | titlecase }}</li>
              <li>
                Deliverables:
                {{
                  request.deliverables.length
                    ? request.deliverables.length + ' configured'
                    : 'native channel output only'
                }}
              </li>
              <li *ngIf="latestGenerationUsage() as usage">
                Token usage: {{ usage.promptTokens }} prompt /
                {{ usage.completionTokens }} completion{{
                  usage.model ? ' · ' + usage.model : ''
                }}
              </li>
            </ul>
          </article>
        </section>
      </details>
      <div class="detail-panel">
        <section class="output-stack">
          <h3>Choose a draft</h3>
          <div class="channel-grid">
            <button
              *ngFor="let output of selectedConcept().channelOutputs"
              type="button"
              class="channel-card"
              [class.active]="selectedChannelOutput()?.id === output.id"
              (click)="selectChannelOutput(output.id)"
            >
              <div class="output-head">
                <span class="asset-label">{{ output.label }}</span>
                <span class="output-type">{{ output.type }}</span>
              </div>
            </button>
          </div>
        </section>

        <section
          class="editor-stack"
          *ngIf="selectedChannelOutput() as activeChannel"
        >
          <div class="editor-card">
            <div class="output-head">
              <div>
                <span class="eyebrow">Your draft</span>
                <h3>{{ activeChannel.label }}</h3>
              </div>
              <div class="mini-actions">
                <button
                  type="button"
                  class="copy-mini"
                  (click)="copyOutput(activeChannel)"
                >
                  Copy
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="downloadOutputHtml(activeChannel)"
                >
                  Download HTML
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="downloadOutput(activeChannel)"
                >
                  Markdown
                </button>
              </div>
            </div>
            <figure
              class="draft-preview"
              [style.border-top-color]="request.brand.primaryColor"
            >
              <figcaption>Preview · {{ activeChannel.label }}</figcaption>
              @for (block of activeChannel.blocks; track block.id) {
              <p [class.action-line]="block.role === 'cta'">
                {{ plainText(block.value) }}
              </p>
              }
            </figure>
            <div class="editor-grid">
              <label
                *ngFor="let block of activeChannel.blocks; trackBy: trackField"
              >
                <span class="field-row">
                  <span>{{ block.label }}</span>
                  <button
                    type="button"
                    class="copy-mini"
                    (click)="
                      regenerateSelectedChannelBlock(activeChannel.id, block.id)
                    "
                  >
                    Regenerate
                  </button>
                </span>
                <app-material-rich-text-editor
                  [label]="block.label"
                  [content]="block.value"
                  (contentChange)="
                    updateChannelBlock(activeChannel.id, block.id, $event)
                  "
                  (editorBlur)="
                    recordChannelBlockEdit(activeChannel.id, block.id)
                  "
                />
              </label>
            </div>
          </div>
        </section>

        <section class="output-stack">
          <h3>Print and advertising</h3>
          <div class="material-grid">
            <button
              *ngFor="let asset of selectedConcept().materialOutputs"
              type="button"
              class="material-card"
              [class.primary]="asset.isPrimary"
              [class.active]="selectedMaterialOutput()?.id === asset.id"
              (click)="selectMaterialOutput(asset.id, firstSurfaceId(asset))"
            >
              <div class="output-head">
                <span class="asset-label">{{ asset.label }}</span>
                <span class="output-type">{{ asset.layoutVariant }}</span>
              </div>
              <div
                class="surface-preview"
                [style.--asset-primary]="request.brand.primaryColor"
                [style.--asset-accent]="request.brand.accentColor"
              >
                <span class="surface-chip">{{ firstSurfaceLabel(asset) }}</span>
                <strong>{{ assetHeadline(asset) }}</strong>
                <p>{{ assetPreviewText(asset) }}</p>
              </div>
            </button>
          </div>
        </section>

        <section
          class="editor-stack"
          *ngIf="selectedMaterialOutput() as activeMaterial"
        >
          <div class="editor-card">
            <div class="output-head">
              <div>
                <span class="eyebrow">Edit material asset</span>
                <h3>{{ activeMaterial.label }}</h3>
              </div>
              <div class="mini-actions">
                <button
                  type="button"
                  class="copy-mini"
                  (click)="copyMaterial(activeMaterial)"
                >
                  Copy
                </button>
                <button
                  type="button"
                  class="copy-mini"
                  (click)="downloadMaterial(activeMaterial)"
                >
                  Download HTML
                </button>
              </div>
            </div>

            <div
              class="surface-tabs"
              *ngIf="activeMaterial.surfaces.length > 1"
            >
              <button
                *ngFor="let surface of activeMaterial.surfaces"
                type="button"
                [class.active]="selectedMaterialSurface()?.id === surface.id"
                (click)="selectMaterialOutput(activeMaterial.id, surface.id)"
              >
                {{ surface.label }}
              </button>
            </div>

            <div
              id="material-copy"
              class="surface-workbench"
              *ngIf="selectedMaterialSurface() as activeSurface"
              [style.--asset-primary]="request.brand.primaryColor"
              [style.--asset-accent]="request.brand.accentColor"
            >
              <a href="#artwork">See finished artwork and downloads</a>

              <div class="editor-grid">
                <label
                  *ngFor="
                    let block of activeSurface.textBlocks;
                    trackBy: trackField
                  "
                >
                  <span class="field-row">
                    <span>{{ block.label }}</span>
                    <button
                      type="button"
                      class="copy-mini"
                      (click)="
                        regenerateSelectedMaterialBlock(
                          activeMaterial.id,
                          activeSurface.id,
                          block.id
                        )
                      "
                    >
                      Regenerate
                    </button>
                  </span>
                  <app-material-rich-text-editor
                    [label]="block.label"
                    [content]="block.value"
                    (contentChange)="
                      updateMaterialTextBlock(
                        activeMaterial.id,
                        activeSurface.id,
                        block.id,
                        $event
                      )
                    "
                    (editorBlur)="
                      recordMaterialBlockEdit(
                        activeMaterial.id,
                        activeSurface.id,
                        block.id
                      )
                    "
                  />
                </label>
              </div>

              <div
                class="image-editor-stack"
                *ngIf="activeSurface.imageSlots.length"
              >
                <div
                  class="image-editor-card"
                  *ngFor="
                    let slot of activeSurface.imageSlots;
                    trackBy: trackField
                  "
                >
                  <div class="field-row">
                    <span>{{ slot.alt || 'Imagery' }}</span>
                    <span class="image-status">{{ slot.status }}</span>
                  </div>

                  <label>
                    <span>Rendered image URL</span>
                    <input
                      [ngModel]="slot.imageUrl"
                      (ngModelChange)="
                        updateMaterialImageUrl(
                          activeMaterial.id,
                          activeSurface.id,
                          slot.id,
                          $event
                        )
                      "
                      (blur)="
                        recordMaterialImageEdit(activeMaterial.id, slot.id)
                      "
                      [name]="slot.id + '-imageUrl'"
                      placeholder="https://..."
                    />
                  </label>

                  <label>
                    <span>Alt text</span>
                    <input
                      [ngModel]="slot.alt"
                      (ngModelChange)="
                        updateMaterialImageAlt(
                          activeMaterial.id,
                          activeSurface.id,
                          slot.id,
                          $event
                        )
                      "
                      (blur)="
                        recordMaterialImageEdit(activeMaterial.id, slot.id)
                      "
                      [name]="slot.id + '-alt'"
                    />
                  </label>

                  <label>
                    <span>Image prompt</span>
                    <textarea
                      [ngModel]="slot.prompt"
                      (ngModelChange)="
                        updateMaterialImagePrompt(
                          activeMaterial.id,
                          activeSurface.id,
                          slot.id,
                          $event
                        )
                      "
                      (blur)="
                        recordMaterialImageEdit(activeMaterial.id, slot.id)
                      "
                      [name]="slot.id + '-prompt'"
                    ></textarea>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>
        <details>
          <summary>Layout and image settings</summary>
          <section class="editor-workbench">
            <div class="editor-topbar">
              <div>
                <span class="eyebrow">Editor</span>
                <h3>Layout editor</h3>
              </div>
              <div class="surface-switcher">
                <button
                  *ngFor="let surface of editorSurfaces()"
                  type="button"
                  [class.active]="activeEditorSurface()?.id === surface.id"
                  (click)="setActiveEditorSurface(surface.id)"
                >
                  {{ surface.title }}
                </button>
              </div>
            </div>

            <div
              class="editor-main"
              *ngIf="activeEditorSurface() as activeSurface"
            >
              <article class="preview-pane">
                <div class="editor-pane-head">
                  <div>
                    <span class="eyebrow">Preview workspace</span>
                    <h3>{{ activeSurface.title }}</h3>
                    <p>{{ activeSurface.description }}</p>
                  </div>
                  <div class="mini-actions">
                    <button
                      type="button"
                      class="copy-mini"
                      (click)="copyActiveSurface()"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      class="copy-mini"
                      (click)="downloadActiveSurface()"
                    >
                      Download
                    </button>
                  </div>
                </div>

                <div
                  class="preview-canvas"
                  [ngClass]="'preview-' + activeSurface.type"
                >
                  <ng-container [ngSwitch]="activeSurface.type">
                    <ng-container *ngSwitchCase="'web'">
                      <div class="web-page-frame">
                        <div class="web-nav-bar">
                          <span>{{
                            request.brand.businessName || 'Signal Foundry'
                          }}</span>
                          <span>{{ activeSurface.subtitle }}</span>
                        </div>
                        <button
                          *ngFor="let region of activeSurface.regions"
                          type="button"
                          class="preview-region"
                          [class.selected]="
                            selectedPreviewRegion()?.id === region.id
                          "
                          [ngClass]="'region-' + region.role"
                          (click)="selectPreviewRegion(region.id)"
                        >
                          <span class="region-label">{{ region.label }}</span>
                          <span
                            class="region-value"
                            [innerHTML]="previewRegionHtml(region.value)"
                          ></span>
                        </button>
                      </div>
                    </ng-container>

                    <ng-container *ngSwitchCase="'email'">
                      <div class="email-frame">
                        <div class="email-chrome">
                          <span>Inbox preview</span>
                          <span>{{
                            request.brand.businessName || 'Signal Foundry'
                          }}</span>
                        </div>
                        <button
                          *ngFor="let region of activeSurface.regions"
                          type="button"
                          class="preview-region"
                          [class.selected]="
                            selectedPreviewRegion()?.id === region.id
                          "
                          [ngClass]="'region-' + region.role"
                          (click)="selectPreviewRegion(region.id)"
                        >
                          <span class="region-label">{{ region.label }}</span>
                          <span
                            class="region-value"
                            [innerHTML]="previewRegionHtml(region.value)"
                          ></span>
                        </button>
                      </div>
                    </ng-container>

                    <ng-container *ngSwitchCase="'social'">
                      <div class="social-frame">
                        <div class="social-chrome">
                          <strong>{{
                            request.brand.businessName || 'Signal Foundry'
                          }}</strong>
                          <small>Campaign post preview</small>
                        </div>
                        <button
                          *ngFor="let region of activeSurface.regions"
                          type="button"
                          class="preview-region"
                          [class.selected]="
                            selectedPreviewRegion()?.id === region.id
                          "
                          [ngClass]="'region-' + region.role"
                          (click)="selectPreviewRegion(region.id)"
                        >
                          <span class="region-label">{{ region.label }}</span>
                          <span
                            class="region-value"
                            [innerHTML]="previewRegionHtml(region.value)"
                          ></span>
                        </button>
                      </div>
                    </ng-container>

                    <ng-container *ngSwitchDefault>
                      <div class="material-artboard">
                        <div class="material-artboard-meta">
                          <span>{{ activeSurface.title }}</span>
                          <span>{{ activeSurface.subtitle }}</span>
                        </div>
                        <button
                          *ngFor="let region of activeSurface.regions"
                          type="button"
                          class="preview-region"
                          [class.selected]="
                            selectedPreviewRegion()?.id === region.id
                          "
                          [ngClass]="'region-' + region.role"
                          (click)="selectPreviewRegion(region.id)"
                        >
                          <span class="region-label">{{ region.label }}</span>
                          <span
                            class="region-value"
                            [innerHTML]="previewRegionHtml(region.value)"
                          ></span>
                        </button>
                      </div>
                    </ng-container>
                  </ng-container>
                </div>
              </article>

              <aside
                class="inspector-pane"
                *ngIf="selectedPreviewRegion() as region"
              >
                <div class="editor-pane-head">
                  <div>
                    <span class="eyebrow">Inspector</span>
                    <h3>{{ region.label }}</h3>
                    <p>{{ activeSurface.subtitle }}</p>
                  </div>
                  <button
                    type="button"
                    class="copy-mini"
                    (click)="regenerateSelectedPreviewRegion()"
                  >
                    Regenerate
                  </button>
                </div>

                <label class="inspector-field">
                  <span>Selected content</span>
                  <app-material-rich-text-editor
                    [label]="region.label"
                    [content]="region.value"
                    (contentChange)="updateSelectedPreviewRegion($event)"
                    (editorBlur)="recordSelectedPreviewRegionEdit()"
                  />
                </label>

                <div class="inspector-meta">
                  <div>
                    <strong>Region role</strong>
                    <small>{{ region.role }}</small>
                  </div>
                  <div>
                    <strong>Surface type</strong>
                    <small>{{ activeSurface.type }}</small>
                  </div>
                </div>
              </aside>
            </div>
          </section>
        </details>
      </div>
    </section>

    <ng-template #emptyState>
      <section class="empty-state">
        <span class="eyebrow">No drafts yet</span>
        <h1>Choose a campaign.</h1>
        <p>Your drafts will appear here once you create a campaign.</p>
        <a routerLink="/offers/new">Start a new campaign</a>
      </section>
    </ng-template>
  `,
  styles: [
    `
      .command-deck {
        display: grid;
        grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
        gap: 1rem;
        margin-bottom: 1rem;
      }

      .deck-card {
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 90%,
          transparent
        );
        border-radius: var(--border-radius-lg, 20px);
        box-shadow: var(--shadow-lg, 0 18px 60px rgba(0, 0, 0, 0.25));
        padding: 1.3rem 1.4rem;
      }

      .deck-card-primary {
        background: radial-gradient(
            circle at top left,
            color-mix(in srgb, var(--primary, #d97706) 22%, transparent),
            transparent 55%
          ),
          color-mix(in srgb, var(--surface, #10151c) 90%, transparent);
      }

      .deck-card h2 {
        margin: 0.35rem 0 0.6rem;
        font-family: var(--font-heading, 'Instrument Serif', serif);
        font-weight: 500;
        line-height: 0.98;
      }

      .deck-card p,
      .deck-list,
      .deck-list li {
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .deck-metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.75rem;
        margin-top: 1rem;
      }

      .deck-metrics div {
        padding: 0.85rem 0.9rem;
        border-radius: 1rem;
        background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent);
        display: grid;
        gap: 0.18rem;
      }

      .deck-metrics strong {
        font-size: 1.25rem;
      }

      .deck-list {
        margin: 0.9rem 0 0;
        padding-left: 1rem;
        display: grid;
        gap: 0.45rem;
      }

      .results-layout {
        display: grid;
        grid-template-columns: minmax(0, 0.95fr) minmax(380px, 1.05fr);
        gap: 1rem;
      }

      .gallery-panel,
      .detail-card,
      .tuning-card,
      .concept-card,
      .empty-state,
      .output-stack,
      .channel-card,
      .material-card,
      .editor-card {
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 90%,
          transparent
        );
        border-radius: var(--border-radius-lg, 20px);
        box-shadow: var(--shadow-lg, 0 18px 60px rgba(0, 0, 0, 0.25));
      }

      .gallery-panel,
      .detail-card,
      .tuning-card,
      .empty-state,
      .output-stack,
      .editor-card {
        padding: 1.4rem;
      }

      .panel-head h1,
      .detail-card h2,
      .tuning-card h3,
      .empty-state h1,
      .output-stack h3,
      .editor-card h3 {
        margin: 0.35rem 0 0.8rem;
        font-family: var(--font-heading, 'Instrument Serif', serif);
        font-weight: 500;
        line-height: 0.98;
        text-wrap: balance;
      }

      .gallery-grid,
      .channel-grid,
      .material-grid {
        display: grid;
        gap: 0.9rem;
      }

      .gallery-grid,
      .channel-grid,
      .material-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .concept-card,
      .channel-card,
      .material-card {
        text-align: left;
        padding: 1rem;
        cursor: pointer;
        transition: transform var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease),
          border-color var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease),
          background var(--animation-duration-fast, 180ms)
            var(--animation-easing, ease);
      }

      .concept-option {
        min-width: 0;
      }
      .concept-option .concept-card {
        width: 100%;
      }
      .concept-card.selected,
      .channel-card.active,
      .material-card.active {
        border-color: var(--foreground);
        background: color-mix(
          in srgb,
          var(--primary, #f59e0b) 12%,
          var(--surface, #10151c)
        );
      }

      .material-card.primary {
        box-shadow: var(--shadow-lg, 0 18px 60px rgba(0, 0, 0, 0.25)),
          0 0 0 1px color-mix(in srgb, var(--primary, #f59e0b) 38%, transparent);
      }

      .concept-card .meta,
      .detail-subhead,
      .preview-frame p,
      .empty-state p,
      .panel-head p,
      .channel-card p,
      .material-card p,
      .surface-block:not(.headline):not(.cta) {
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .detail-panel {
        display: grid;
        gap: 1rem;
      }

      .copy-actions {
        display: flex;
        gap: 0.75rem;
        flex-wrap: wrap;
        margin: 1rem 0;
      }

      .provenance-pill {
        display: inline-flex;
        padding: 0.3rem 0.6rem;
        border-radius: 999px;
        background: color-mix(
          in srgb,
          var(--primary, #f59e0b) 14%,
          transparent
        );
        color: var(--foreground, #f7f1e6);
      }

      .workflow-pill {
        display: inline-flex;
        padding: 0.3rem 0.6rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--foreground, #fff) 8%, transparent);
        color: var(--foreground, #f7f1e6);
        width: fit-content;
      }

      .copy-feedback {
        color: var(--success, #22c55e);
      }

      .copy-actions button,
      .tuning-card button,
      .empty-state a,
      .copy-mini,
      .inline-cta,
      .surface-tabs button {
        padding: 0.8rem 1rem;
        border-radius: 999px;
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        background: transparent;
        color: var(--foreground, #f7f1e6);
      }

      .copy-actions .secondary,
      .empty-state a {
        text-decoration: none;
      }

      .preview-frame {
        padding: 1rem;
        border-radius: var(--border-radius-md, 14px);
        background: linear-gradient(
            180deg,
            color-mix(in srgb, var(--primary, #f59e0b) 10%, transparent),
            transparent
          ),
          color-mix(in srgb, var(--surface, #10151c) 96%, transparent);
      }

      .alignment-card {
        display: grid;
        gap: 0.8rem;
        margin: 1rem 0;
        padding: 1rem;
        border-radius: var(--border-radius-md, 14px);
        background: color-mix(
          in srgb,
          var(--primary, #f59e0b) 10%,
          var(--surface, #10151c)
        );
      }

      .alignment-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.9rem;
      }

      .alignment-grid ul {
        margin: 0;
        padding-left: 1.1rem;
      }

      .alignment-grid li {
        color: var(--muted, rgba(255, 255, 255, 0.72));
        line-height: 1.5;
      }

      .frame-label,
      .surface-chip,
      .output-type {
        display: inline-flex;
        margin-bottom: 0.7rem;
        padding: 0.3rem 0.6rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--foreground, #fff) 8%, transparent);
        color: var(--foreground, #fff);
      }

      .preview-frame section + section {
        margin-top: 1rem;
      }

      .inline-cta {
        margin-top: 1rem;
        color: var(--background, #081018);
        background: var(
          --primary-gradient,
          linear-gradient(135deg, #f59e0b, #0ea5e9)
        );
        border-color: transparent;
      }

      .tuning-card,
      .editor-grid {
        display: grid;
        gap: 0.75rem;
      }

      .tuning-card label,
      .editor-grid label {
        display: grid;
        gap: 0.4rem;
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .tuning-card select,
      .image-editor-card input,
      .image-editor-card textarea {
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

      .image-editor-card textarea {
        min-height: 5.8rem;
        resize: vertical;
      }

      .output-head {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        align-items: center;
        margin-bottom: 0.65rem;
      }

      .asset-label {
        display: inline-flex;
        color: var(--foreground);
      }

      .concept-actions,
      .workspace-list,
      .compare-grid,
      .metric-grid,
      .feedback-grid {
        display: grid;
        gap: 0.75rem;
      }

      .compare-grid,
      .metric-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .rubric-list {
        margin: 0.75rem 0 0;
        padding-left: 1rem;
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .copy-mini {
        padding: 0.45rem 0.75rem;
      }

      .mini-actions {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
      }

      .field-row {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        align-items: center;
      }

      .editor-workbench {
        display: grid;
        gap: 1rem;
        padding: 1.4rem;
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        border-radius: var(--border-radius-lg, 20px);
        background: radial-gradient(
            circle at top right,
            color-mix(in srgb, var(--asset-accent, #34d399) 18%, transparent),
            transparent 32%
          ),
          color-mix(in srgb, var(--surface, #10151c) 92%, transparent);
        box-shadow: var(--shadow-lg, 0 18px 60px rgba(0, 0, 0, 0.25));
      }

      .editor-topbar,
      .editor-pane-head {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        align-items: flex-start;
      }

      .surface-switcher {
        display: flex;
        flex-wrap: wrap;
        gap: 0.65rem;
      }

      .surface-switcher button {
        padding: 0.65rem 0.9rem;
        border-radius: 999px;
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        background: transparent;
        color: var(--foreground, #f7f1e6);
      }

      .surface-switcher button.active {
        color: var(--background, #081018);
        background: var(
          --primary-gradient,
          linear-gradient(135deg, #f59e0b, #0ea5e9)
        );
        border-color: transparent;
      }

      .editor-main {
        display: grid;
        grid-template-columns: minmax(0, 1.45fr) minmax(320px, 0.8fr);
        gap: 1rem;
      }

      .preview-pane,
      .inspector-pane {
        display: grid;
        gap: 1rem;
        padding: 1.2rem;
        border-radius: calc(var(--border-radius-lg, 20px) - 4px);
        border: 1px solid
          color-mix(
            in srgb,
            var(--border, rgba(255, 255, 255, 0.12)) 90%,
            transparent
          );
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 88%,
          transparent
        );
      }

      .preview-canvas {
        min-height: 42rem;
        padding: 1.1rem;
        border-radius: calc(var(--border-radius-lg, 20px) - 8px);
        background: linear-gradient(
            180deg,
            rgba(255, 255, 255, 0.04),
            transparent
          ),
          rgba(6, 10, 18, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.06);
      }

      .web-page-frame,
      .email-frame,
      .social-frame,
      .material-artboard {
        display: grid;
        gap: 0.9rem;
        min-height: 100%;
      }

      .web-page-frame {
        padding: 1.4rem;
        border-radius: 1.2rem;
        background: radial-gradient(
            circle at top right,
            rgba(14, 165, 233, 0.16),
            transparent 22%
          ),
          linear-gradient(180deg, #faf3e6 0%, #fffdf8 100%);
        color: #111827;
      }

      .web-nav-bar,
      .email-chrome,
      .social-chrome,
      .material-artboard-meta {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        align-items: center;
        font-size: 0.82rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .email-frame {
        padding: 1.2rem;
        border-radius: 1.2rem;
        background: linear-gradient(180deg, #f5f8ff 0%, #ffffff 100%);
        color: #111827;
        box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.08);
      }

      .social-frame {
        padding: 1.2rem;
        border-radius: 1.3rem;
        background: linear-gradient(
            180deg,
            rgba(255, 255, 255, 0.08),
            transparent
          ),
          linear-gradient(155deg, #111827, #1f2937 58%, #0f172a);
      }

      .material-artboard {
        padding: 1.4rem;
        border-radius: 1.2rem;
        background: linear-gradient(
            180deg,
            rgba(52, 211, 153, 0.08),
            transparent 26%
          ),
          linear-gradient(180deg, #fffdf8 0%, #fff7ed 100%);
        color: #111827;
      }

      .preview-region {
        display: grid;
        gap: 0.35rem;
        text-align: left;
        width: 100%;
        padding: 1rem;
        border-radius: 1rem;
        border: 1px solid rgba(15, 23, 42, 0.08);
        background: rgba(255, 255, 255, 0.76);
        color: inherit;
      }

      .social-frame .preview-region {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
      }

      .preview-region.selected {
        outline: 2px solid var(--primary, #f59e0b);
        outline-offset: 2px;
        transform: translateY(-1px);
      }

      .preview-region.region-hero .region-value,
      .preview-region.region-headline .region-value,
      .preview-region.region-subject .region-value,
      .preview-region.region-hook .region-value {
        font-family: var(--font-heading, 'Instrument Serif', serif);
        font-size: clamp(1.4rem, 2vw, 2.25rem);
        line-height: 0.98;
        text-wrap: balance;
      }

      .preview-region.region-cta .region-value {
        display: inline-flex;
        width: fit-content;
        padding: 0.7rem 1rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--primary, #f59e0b) 84%, white);
        color: #081018;
        font-weight: 700;
      }

      .region-label {
        font-size: 0.72rem;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: color-mix(in srgb, currentColor 58%, transparent);
      }

      .region-value {
        line-height: 1.55;
      }

      .region-value :is(p, ul, ol) {
        margin: 0;
      }

      .region-value :is(ul, ol) {
        padding-left: 1.1rem;
      }

      .inspector-field {
        display: grid;
        gap: 0.5rem;
      }

      .inspector-field app-material-rich-text-editor {
        display: block;
      }

      .inspector-meta {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
      }

      .inspector-meta div {
        display: grid;
        gap: 0.25rem;
        padding: 0.85rem;
        border-radius: 1rem;
        background: rgba(255, 255, 255, 0.04);
      }

      .channel-preview,
      .surface-preview,
      .surface-canvas {
        display: grid;
        gap: 0.65rem;
        min-height: 13rem;
        padding: 1rem;
        border-radius: calc(var(--border-radius-lg, 20px) - 4px);
        background: radial-gradient(
            circle at top right,
            color-mix(in srgb, var(--asset-accent, #2563eb) 20%, transparent),
            transparent 32%
          ),
          linear-gradient(
            155deg,
            color-mix(in srgb, var(--asset-primary, #d97706) 26%, #10151c),
            color-mix(in srgb, var(--surface, #10151c) 88%, black)
          );
      }

      .channel-preview strong,
      .surface-canvas .headline {
        font-family: var(--font-heading, 'Instrument Serif', serif);
        font-size: 1.5rem;
        line-height: 1;
        text-wrap: balance;
      }

      .preview-lines {
        display: grid;
        gap: 0.45rem;
      }

      .preview-lines span {
        font-size: 0.9rem;
        color: color-mix(in srgb, var(--foreground, #fff) 82%, transparent);
      }

      .editor-stack {
        display: grid;
      }

      .surface-tabs {
        display: flex;
        gap: 0.65rem;
        flex-wrap: wrap;
        margin: 1rem 0;
      }

      .surface-tabs button.active {
        color: var(--background, #081018);
        background: var(
          --primary-gradient,
          linear-gradient(135deg, #f59e0b, #0ea5e9)
        );
        border-color: transparent;
      }

      #artwork {
        display: block;
      }
      .surface-workbench {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 1rem;
        align-items: start;
      }

      .image-editor-stack {
        display: grid;
        gap: 0.85rem;
        margin-top: 1rem;
      }

      .image-editor-card {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        border-radius: var(--border-radius-md, 14px);
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 84%,
          transparent
        );
      }

      .image-editor-card label {
        display: grid;
        gap: 0.4rem;
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .image-status {
        display: inline-flex;
        align-items: center;
        width: fit-content;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--foreground, #fff) 8%, transparent);
        color: var(--foreground);
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 0.72rem;
      }

      .surface-canvas {
        position: sticky;
        top: 6rem;
      }

      .surface-block {
        font-size: 0.95rem;
        line-height: 1.5;
      }

      .surface-block.cta {
        display: inline-flex;
        width: fit-content;
        margin-top: 0.6rem;
        padding: 0.65rem 0.95rem;
        border-radius: 999px;
        color: var(--background, #081018);
        background: color-mix(in srgb, var(--asset-accent, #2563eb) 75%, white);
      }

      .empty-state {
        text-align: center;
        padding: 4rem 1.5rem;
      }

      button:focus-visible,
      select:focus-visible,
      input:focus-visible,
      a:focus-visible,
      textarea:focus-visible {
        outline: 2px solid var(--primary, #f59e0b);
        outline-offset: 2px;
      }

      @media (max-width: 1180px) {
        :host {
          overflow-wrap: anywhere;
        }
        .detail-panel,
        .editor-stack,
        .editor-workbench,
        .editor-grid,
        .editor-grid label,
        .output-stack,
        .detail-card,
        .deck-card,
        .gallery-panel {
          min-width: 0;
        }
        .command-deck,
        .results-layout,
        .gallery-grid,
        .channel-grid,
        .material-grid,
        .surface-workbench,
        .alignment-grid,
        .editor-main,
        .inspector-meta {
          grid-template-columns: minmax(0, 1fr);
        }

        .surface-canvas {
          position: static;
        }
      }
    `,
    `
      .draft-preview {
        margin: 1rem 0;
        padding: 1.2rem;
        background: white;
        color: #14342e;
        border-top: 6px solid #14755e;
        overflow-wrap: anywhere;
      }
      .draft-preview p:first-of-type {
        font-size: 1.45rem;
        font-weight: 700;
      }
      .draft-preview figcaption {
        font-size: 0.8rem;
      }
      .action-line {
        font-weight: 700;
        text-decoration: underline;
      }
      .results-layout {
        display: block;
        max-width: 1040px;
        margin: auto;
      }
      .results-layout h1 {
        font-size: clamp(1.6rem, 4vw, 2.25rem);
        margin: 0;
      }
      .detail-panel {
        position: static;
        min-width: 0;
      }
      summary {
        padding: 1rem 0;
        cursor: pointer;
        color: var(--foreground);
      }
      .channel-grid {
        display: flex;
        flex-wrap: wrap;
      }
      .channel-card {
        padding: 0.65rem;
        width: auto;
      }
      .channel-card .output-type {
        display: none;
      }
      .editor-stack {
        min-width: 0;
      }
      .editor-card {
        padding: 1rem;
      }
      .editor-grid {
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
      }
    `,
  ],
})
export class ResultsPageComponent {
  private readonly state = inject(MarketingStateService);
  private readonly generator = inject(MarketingGeneratorService);
  private readonly enrichmentApi = inject(MarketingEnrichmentApiService);
  protected readonly aiEnabled = this.enrichmentApi.enabled ?? signal(false);
  private readonly insights = inject(MarketingInsightsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly concepts = this.state.concepts;
  protected readonly workspaces = computed(() =>
    typeof (this.state as { workspaces?: unknown }).workspaces === 'function'
      ? (this.state as { workspaces: () => MarketingWorkspace[] }).workspaces()
      : []
  );
  protected readonly currentWorkspaceId = computed(() =>
    typeof (this.state as { currentWorkspaceId?: unknown })
      .currentWorkspaceId === 'function'
      ? (
          this.state as { currentWorkspaceId: () => string }
        ).currentWorkspaceId()
      : ''
  );
  protected readonly workspaceStatus = computed<MarketingWorkspaceStatus>(() =>
    typeof (this.state as { workspaceStatus?: unknown }).workspaceStatus ===
    'function'
      ? (
          this.state as {
            workspaceStatus: () => MarketingWorkspaceStatus;
          }
        ).workspaceStatus()
      : {
          storageLabel: 'Browser storage only',
          currentWorkspaceName: this.currentWorkspaceName(),
          workspaceCount: this.workspaces().length,
          currentVersionCount: this.workspaceVersions().length,
          conceptCount: this.concepts().length,
          lastSavedAt: '',
        }
  );
  protected readonly request = cloneRequest(this.state.request());
  protected readonly personas = AUDIENCE_PERSONAS;
  protected readonly selectedId = signal('');
  protected readonly selectedChannelOutputId = signal('');
  protected readonly selectedMaterialId = signal('');
  protected readonly selectedSurfaceId = signal('');
  protected readonly activeEditorSurfaceId = signal('');
  protected readonly selectedPreviewRegionId = signal('');
  protected readonly compareConceptIds = signal<string[]>([]);
  protected readonly copiedMessage = signal('');
  protected readonly workspaceName = signal('Current Workspace');
  protected readonly selectedConcept = computed<CampaignConcept>(() => {
    const selected = this.concepts().find(
      (concept) => concept.id === this.selectedId()
    );

    return selected ?? this.concepts()[0];
  });
  protected readonly selectedChannelOutput = computed<
    ChannelOutput | undefined
  >(() => {
    const concept = this.selectedConcept();
    return (
      concept.channelOutputs.find(
        (output) => output.id === this.selectedChannelOutputId()
      ) || concept.channelOutputs[0]
    );
  });
  protected readonly selectedMaterialOutput = computed<
    CampaignAsset | undefined
  >(() => {
    const concept = this.selectedConcept();
    return (
      concept.materialOutputs.find(
        (asset) => asset.id === this.selectedMaterialId()
      ) || concept.materialOutputs[0]
    );
  });
  protected readonly selectedMaterialSurface = computed<
    MaterialSurface | undefined
  >(() => {
    const material = this.selectedMaterialOutput();
    if (!material) {
      return undefined;
    }

    return (
      material.surfaces.find(
        (surface) => surface.id === this.selectedSurfaceId()
      ) || material.surfaces[0]
    );
  });
  protected readonly comparedConcepts = computed(
    () =>
      this.compareConceptIds()
        .map((id) => this.concepts().find((concept) => concept.id === id))
        .filter(Boolean) as CampaignConcept[]
  );
  protected readonly insightsSummary = this.insights.summary;
  protected readonly workspaceVersions = computed(
    () => this.readCurrentWorkspace()?.versions ?? []
  );
  protected readonly workspaceDecisionSummary = computed(
    () => this.readCurrentWorkspace()?.decisionSummary ?? ''
  );
  protected readonly selectedConceptFeedback = computed(() =>
    this.insights.feedbackSummaryForConcept(this.selectedConcept()?.id || '')
  );
  protected readonly latestGenerationUsage = computed<{
    promptTokens: number;
    completionTokens: number;
    model: string;
  } | null>(() => {
    const events = this.insights.events();
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index];
      if (
        event.type !== 'generation_requested' &&
        event.type !== 'generation_regenerated'
      ) {
        continue;
      }

      const metadata = event.metadata;
      if (
        metadata &&
        typeof metadata['promptTokens'] === 'number' &&
        typeof metadata['completionTokens'] === 'number'
      ) {
        return {
          promptTokens: metadata['promptTokens'],
          completionTokens: metadata['completionTokens'],
          model: typeof metadata['model'] === 'string' ? metadata['model'] : '',
        };
      }
    }

    return null;
  });
  protected readonly editorSurfaces = computed<EditorSurface[]>(() => {
    const concept = this.selectedConcept();
    const channelSurfaces = concept.channelOutputs.map((output) =>
      this.buildChannelEditorSurface(output)
    );
    const materialSurfaces = concept.materialOutputs.flatMap((asset) =>
      asset.surfaces.map((surface) =>
        this.buildMaterialEditorSurface(asset, surface)
      )
    );

    return [...channelSurfaces, ...materialSurfaces];
  });
  protected readonly activeEditorSurface = computed<EditorSurface | undefined>(
    () => {
      return (
        this.editorSurfaces().find(
          (surface) => surface.id === this.activeEditorSurfaceId()
        ) || this.editorSurfaces()[0]
      );
    }
  );
  protected readonly selectedPreviewRegion = computed<
    PreviewRegion | undefined
  >(() => {
    const activeSurface = this.activeEditorSurface();
    if (!activeSurface) {
      return undefined;
    }

    return (
      activeSurface.regions.find(
        (region) => region.id === this.selectedPreviewRegionId()
      ) || activeSurface.regions[0]
    );
  });

  constructor() {
    this.route.paramMap.subscribe((params) => {
      const offerId = params.get('offerId');
      if (offerId && offerId !== this.currentWorkspaceId()) {
        this.loadWorkspace(offerId);
      }
    });

    const currentWorkspace = this.readCurrentWorkspace();
    this.selectedId.set(
      currentWorkspace?.selectedConceptId || this.concepts()[0]?.id || ''
    );
    this.workspaceName.set(currentWorkspace?.name || 'Current Workspace');

    effect(() => {
      const concept = this.selectedConcept();
      if (!concept) {
        return;
      }

      if (
        !concept.channelOutputs.some(
          (output) => output.id === this.selectedChannelOutputId()
        )
      ) {
        this.selectedChannelOutputId.set(concept.channelOutputs[0]?.id ?? '');
      }

      if (
        !concept.materialOutputs.some(
          (asset) => asset.id === this.selectedMaterialId()
        )
      ) {
        const firstAsset = concept.materialOutputs[0];
        this.selectedMaterialId.set(firstAsset?.id ?? '');
        this.selectedSurfaceId.set(firstAsset?.surfaces[0]?.id ?? '');
      } else {
        const material = concept.materialOutputs.find(
          (asset) => asset.id === this.selectedMaterialId()
        );
        if (
          material &&
          !material.surfaces.some(
            (surface) => surface.id === this.selectedSurfaceId()
          )
        ) {
          this.selectedSurfaceId.set(material.surfaces[0]?.id ?? '');
        }
      }

      const activeSurface = this.activeEditorSurface();
      if (
        !activeSurface ||
        !this.editorSurfaces().some(
          (surface) => surface.id === this.activeEditorSurfaceId()
        )
      ) {
        this.activeEditorSurfaceId.set(this.editorSurfaces()[0]?.id ?? '');
      }

      const currentSurface = this.activeEditorSurface();
      if (
        currentSurface &&
        !currentSurface.regions.some(
          (region) => region.id === this.selectedPreviewRegionId()
        )
      ) {
        this.selectedPreviewRegionId.set(currentSurface.regions[0]?.id ?? '');
      }
    });
  }

  // Immutable block edits must not replace the focused editor or its selection.
  trackField(_: number, field: { id: string }): string {
    return field.id;
  }

  selectConcept(conceptId: string): void {
    this.selectedId.set(conceptId);
    this.state.setSelectedConceptId(conceptId);
    this.logEvent('concept_selected', { conceptId });
  }

  protected readonly imageProviders =
    this.enrichmentApi.imageProviders ?? signal<string[]>([]);
  protected readonly imagesEnabled =
    this.enrichmentApi.imagesEnabled ?? signal(false);
  chooseDesign(surfaceId: string) {
    const asset = this.selectedConcept().materialOutputs.find((a) =>
      a.surfaces.some((s) => s.id === surfaceId)
    );
    if (asset) this.selectMaterialOutput(asset.id, surfaceId);
  }
  changeArt(surface: MaterialSurface) {
    this.updateConcepts((concept) => ({
      ...concept,
      materialOutputs: concept.materialOutputs.map((a) =>
        a.id !== this.selectedMaterialOutput()?.id
          ? a
          : {
              ...a,
              surfaces: a.surfaces.map((s) =>
                s.id === surface.id ? surface : s
              ),
            }
      ),
    }));
  }

  selectChannelOutput(outputId: string): void {
    this.selectedChannelOutputId.set(outputId);
  }

  selectMaterialOutput(materialId: string, surfaceId: string): void {
    this.selectedMaterialId.set(materialId);
    this.selectedSurfaceId.set(surfaceId);
  }

  setActiveEditorSurface(surfaceId: string): void {
    this.activeEditorSurfaceId.set(surfaceId);
    const surface = this.activeEditorSurface();
    if (surface?.output) {
      this.selectedChannelOutputId.set(surface.output.id);
    }
    if (surface?.asset && surface.surface) {
      this.selectedMaterialId.set(surface.asset.id);
      this.selectedSurfaceId.set(surface.surface.id);
    }
    this.selectedPreviewRegionId.set(surface?.regions[0]?.id ?? '');
  }

  selectPreviewRegion(regionId: string): void {
    this.selectedPreviewRegionId.set(regionId);
  }

  updateChannelBlock(outputId: string, blockId: string, value: string): void {
    this.updateConcepts((concept) => ({
      ...concept,
      channelOutputs: concept.channelOutputs.map((output) =>
        output.id === outputId
          ? {
              ...output,
              blocks: output.blocks.map((block) =>
                block.id === blockId ? { ...block, value } : block
              ),
            }
          : output
      ),
    }));
  }

  updateSelectedPreviewRegion(value: string): void {
    const region = this.selectedPreviewRegion();
    if (!region) {
      return;
    }

    if (region.kind === 'channel' && region.outputId) {
      this.updateChannelBlock(region.outputId, region.blockId, value);
      return;
    }

    if (region.materialId && region.surfaceId) {
      this.updateMaterialTextBlock(
        region.materialId,
        region.surfaceId,
        region.blockId,
        value
      );
    }
  }

  previewRegionHtml(value: string): string {
    return this.sanitizeRichTextHtml(value);
  }

  plainText(value: string): string {
    return value
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  updateMaterialTextBlock(
    materialId: string,
    surfaceId: string,
    blockId: string,
    value: string
  ): void {
    this.updateConcepts((concept) => ({
      ...concept,
      materialOutputs: concept.materialOutputs.map((asset) =>
        asset.id === materialId
          ? {
              ...asset,
              surfaces: asset.surfaces.map((surface) =>
                surface.id === surfaceId
                  ? {
                      ...surface,
                      textBlocks: surface.textBlocks.map((block) =>
                        block.id === blockId ? { ...block, value } : block
                      ),
                    }
                  : surface
              ),
            }
          : asset
      ),
    }));
  }

  updateMaterialImagePrompt(
    materialId: string,
    surfaceId: string,
    slotId: string,
    prompt: string
  ): void {
    this.updateMaterialImageSlot(materialId, surfaceId, slotId, { prompt });
  }

  updateMaterialImageAlt(
    materialId: string,
    surfaceId: string,
    slotId: string,
    alt: string
  ): void {
    this.updateMaterialImageSlot(materialId, surfaceId, slotId, { alt });
  }

  updateMaterialImageUrl(
    materialId: string,
    surfaceId: string,
    slotId: string,
    imageUrl: string
  ): void {
    this.updateMaterialImageSlot(materialId, surfaceId, slotId, {
      imageUrl,
      imageBase64: null,
    });
  }

  sharePicture = false;
  readonly packing = signal(false);
  readonly packageError = signal('');
  async downloadCampaign() {
    if (this.packing()) return;
    this.packing.set(true);
    this.packageError.set('');
    try {
      const concept = this.selectedConcept();
      const channels = concept.channelOutputs.map((output) => ({
        type: output.type,
        html: this.buildChannelExportHtml(output),
        text: this.formatChannelOutput(output),
        email:
          output.type === 'email-sequence'
            ? {
                subject: this.plainText(
                  output.blocks.find((b) => b.role === 'subject')?.value ??
                    output.label
                ),
                body: this.formatChannelOutput({
                  ...output,
                  blocks: output.blocks.filter((b) => b.role !== 'subject'),
                }),
              }
            : undefined,
      }));
      const blob = await campaignPackage(
        cloneRequest(this.request),
        concept.materialOutputs,
        channels,
        this.sharePicture
          ? this.selectedMaterialSurface() ?? undefined
          : undefined
      );
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'signal-foundry-campaign.zip';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (error) {
      this.packageError.set(
        error instanceof Error
          ? error.message
          : 'Could not prepare this campaign.'
      );
    } finally {
      this.packing.set(false);
    }
  }
  useModel = false;
  async regenerate(): Promise<void> {
    const normalizedRequest = {
      ...this.normalizedRequest(),
      includeAiPolish: this.useModel,
    };
    this.useModel = false;
    const original = this.concepts();
    const workspace = this.currentWorkspaceId();
    const regeneratedConceptId = this.selectedConcept().id;
    const baseConcepts = await this.generator.generateConcepts(
      normalizedRequest
    );
    const generationResult = normalizedRequest.includeAiPolish
      ? await this.enrichmentApi.generateConcepts(
          normalizedRequest,
          baseConcepts,
          true
        )
      : null;
    const concepts = generationResult
      ? this.applyProvenance(
          generationResult.concepts,
          true,
          generationResult.generationApplied
        )
      : this.applyProvenance(baseConcepts, false, false);
    if (
      this.concepts() !== original ||
      workspace !== this.currentWorkspaceId()
    ) {
      this.copiedMessage.set('The draft changed. Your edits were kept.');
      return;
    }
    if (generationResult && !generationResult.generationApplied) {
      this.copiedMessage.set(
        'AI copy was unavailable. Your existing campaign was kept.'
      );
      return;
    }
    // Carry chosen pictures to the matching designs on the new lead draft.
    const previous = original.find((c) => c.id === regeneratedConceptId);
    for (const design of concepts[0]?.materialOutputs ?? []) {
      const source = previous?.materialOutputs.find(
        (a) => a.formatId === design.formatId
      );
      for (const surface of design.surfaces) {
        const prior = source?.surfaces.find((s) => s.type === surface.type);
        if (
          prior?.imageSlots[0]?.imageBase64 ||
          prior?.imageSlots[0]?.imageUrl
        ) {
          surface.imageSlots = cloneRequest(prior.imageSlots);
          surface.artProvider = prior.artProvider;
        }
      }
    }
    this.state.saveWorkspaceVersion?.('Before regeneration');
    this.state.setRequest(normalizedRequest);
    this.request.includeAiPolish = normalizedRequest.includeAiPolish;
    this.state.setConcepts(concepts);
    this.state.setSelectedConceptId(concepts[0]?.id ?? '');
    this.selectedId.set(concepts[0]?.id ?? '');
    this.copiedMessage.set('');
    this.logEvent('generation_regenerated', {
      conceptId: regeneratedConceptId,
      metadata: {
        channel: normalizedRequest.channel,
        ...(generationResult?.usage
          ? {
              promptTokens: generationResult.usage.promptTokens,
              completionTokens: generationResult.usage.completionTokens,
              model: generationResult.usage.model,
            }
          : {}),
      },
    });
  }

  async copyConcept(): Promise<void> {
    const concept = this.selectedConcept();
    const payload = [
      concept.headline,
      concept.subheadline,
      ...concept.sections.map((section) => `${section.title}: ${section.body}`),
      ...concept.channelOutputs.map((output) =>
        this.formatChannelOutput(output)
      ),
      ...concept.materialOutputs.map((asset) =>
        this.formatMaterialOutput(asset)
      ),
      concept.cta,
    ].join('\n\n');

    await this.copyText(payload, 'Strategy and outputs copied to clipboard.');
  }

  async copyOutput(output: ChannelOutput): Promise<void> {
    this.logEvent('output_copied', {
      conceptId: this.selectedConcept().id,
      outputId: output.id,
    });
    await this.copyText(
      this.formatChannelOutput(output),
      `${output.label} copied to clipboard.`
    );
  }

  async copyMaterial(asset: CampaignAsset): Promise<void> {
    this.logEvent('material_copied', {
      conceptId: this.selectedConcept().id,
      outputId: asset.id,
    });
    await this.copyText(
      this.formatMaterialOutput(asset),
      `${asset.label} copied to clipboard.`
    );
  }

  async copyActiveSurface(): Promise<void> {
    const activeSurface = this.activeEditorSurface();
    if (!activeSurface) {
      return;
    }

    if (activeSurface.output) {
      await this.copyOutput(activeSurface.output);
      return;
    }

    if (activeSurface.asset) {
      await this.copyMaterial(activeSurface.asset);
    }
  }

  downloadActiveSurface(): void {
    const activeSurface = this.activeEditorSurface();
    if (!activeSurface) {
      return;
    }

    if (activeSurface.output) {
      this.downloadOutputHtml(activeSurface.output);
      return;
    }

    if (activeSurface.asset) {
      this.downloadMaterial(activeSurface.asset);
    }
  }

  downloadConceptBundle(format: 'markdown' | 'json' | 'manifest'): void {
    const bundle = this.buildConceptExportBundle();
    this.logEvent('bundle_exported', {
      conceptId: bundle.conceptId,
      metadata: { format },
    });

    if (format === 'markdown') {
      this.downloadText(
        `${bundle.conceptId}.md`,
        bundle.markdown,
        'text/markdown'
      );
      return;
    }

    if (format === 'manifest') {
      this.downloadText(
        `${bundle.conceptId}.manifest.json`,
        JSON.stringify(bundle.manifest, null, 2),
        'application/json'
      );
      return;
    }

    this.downloadText(
      `${bundle.conceptId}.bundle.json`,
      JSON.stringify(bundle.json, null, 2),
      'application/json'
    );
  }

  downloadOutput(output: ChannelOutput): void {
    this.logEvent('output_downloaded', {
      conceptId: this.selectedConcept().id,
      outputId: output.id,
      metadata: { format: 'markdown' },
    });
    this.downloadText(
      `${output.id}.md`,
      markdownText(this.formatChannelOutput(output)),
      'text/markdown'
    );
  }

  downloadOutputHtml(output: ChannelOutput): void {
    this.logEvent('output_downloaded', {
      conceptId: this.selectedConcept().id,
      outputId: output.id,
      metadata: { format: 'html' },
    });
    this.downloadText(
      `${output.id}.html`,
      this.buildChannelExportHtml(output),
      'text/html'
    );
  }

  downloadMaterial(asset: CampaignAsset): void {
    const html = this.buildMaterialExportHtml(asset);
    this.logEvent('material_downloaded', {
      conceptId: this.selectedConcept().id,
      outputId: asset.id,
    });

    this.downloadText(`${asset.downloadFileName}.html`, html, 'text/html');
  }

  buildConceptExportBundle(): {
    conceptId: string;
    markdown: string;
    manifest: {
      conceptId: string;
      headline: string;
      provenance: string;
      channels: string[];
      assets: string[];
      businessName: string;
      exportFiles: Array<{
        path: string;
        type: string;
        surface: 'channel' | 'material' | 'bundle';
      }>;
    };
    json: {
      request: GenerationRequest;
      concept: CampaignConcept;
      manifest: {
        conceptId: string;
        headline: string;
        provenance: string;
        channels: string[];
        assets: string[];
        businessName: string;
        exportFiles: Array<{
          path: string;
          type: string;
          surface: 'channel' | 'material' | 'bundle';
        }>;
      };
      files: Array<{ path: string; type: string; content: string }>;
    };
  } {
    const concept = this.selectedConcept();
    const exportFiles: Array<{
      path: string;
      type: string;
      surface: 'channel' | 'material' | 'bundle';
    }> = [
      { path: `${concept.id}.md`, type: 'text/markdown', surface: 'bundle' },
    ];
    const channelFiles = concept.channelOutputs.flatMap((output) => [
      {
        path: `${output.id}.html`,
        type: 'text/html',
        surface: 'channel' as const,
        content: this.buildChannelExportHtml(output),
      },
      {
        path: `${output.id}.md`,
        type: 'text/markdown',
        surface: 'channel' as const,
        content: markdownText(this.formatChannelOutput(output)),
      },
    ]);
    const usedPaths = new Set(channelFiles.map((file) => file.path));
    const assetFiles = concept.materialOutputs.map((asset) => {
      let path = asset.downloadFileName + '.html';
      let suffix = 2;
      while (usedPaths.has(path))
        path = asset.downloadFileName + '-' + suffix++ + '.html';
      usedPaths.add(path);
      return {
        path,
        type: 'text/html',
        surface: 'material' as const,
        content: this.buildMaterialExportHtml(asset),
      };
    });
    const manifestExportFiles: Array<{
      path: string;
      type: string;
      surface: 'channel' | 'material' | 'bundle';
    }> = [
      ...exportFiles,
      ...channelFiles.map(({ path, type, surface }) => ({
        path,
        type,
        surface,
      })),
      ...assetFiles.map(({ path, type, surface }) => ({
        path,
        type,
        surface,
      })),
    ];
    const markdown = [
      `# ${concept.headline}`,
      `Provenance: ${this.provenanceLabel(concept.generationProvenance)}`,
      `Primary channel: ${this.request.channel}`,
      `Bundled channels: ${[
        this.request.channel,
        ...this.request.secondaryChannels,
      ].join(', ')}`,
      concept.subheadline,
      ...concept.sections.map(
        (section) => `## ${section.title}\n${section.body}`
      ),
      '## Production exports',
      ...channelFiles.map((file) => `- ${file.path}`),
      ...assetFiles.map((file) => `- ${file.path}`),
      ...concept.channelOutputs.map((output) =>
        this.formatChannelOutput(output)
      ),
      ...concept.materialOutputs.map((asset) =>
        this.formatMaterialOutput(asset)
      ),
    ]
      .map(markdownText)
      .join('\n\n');
    const manifest = {
      conceptId: concept.id,
      headline: concept.headline,
      provenance: this.provenanceLabel(concept.generationProvenance),
      channels: concept.channelOutputs.map((output) => output.type),
      assets: assetFiles.map((file) => file.path),
      businessName: this.request.brand.businessName || 'Unspecified brand',
      exportFiles: manifestExportFiles,
    };

    return {
      conceptId: concept.id,
      markdown,
      manifest,
      json: {
        request: this.normalizedRequest(),
        concept,
        manifest,
        files: [
          {
            path: `${concept.id}.md`,
            type: 'text/markdown',
            content: markdown,
          },
          ...channelFiles.map(({ path, type, content }) => ({
            path,
            type,
            content,
          })),
          ...assetFiles,
        ],
      },
    };
  }

  private documentHtml(title: string, body: string, format: string): string {
    const {
      primary: accent,
      dark,
      detail,
    } = campaignColors(this.request.brand);
    const light = contrast(dark);
    const styles: Record<string, string> = {
      'landing-page': `article{max-width:70rem}h1{font:700 clamp(2.5rem,5.5vw,5rem)/1.02 Georgia,serif;margin:.35em 0}
    @media(min-width:850px){article:has(>img){display:grid;grid-template-columns:1fr 1fr;column-gap:3rem;align-items:center}article>img{grid-column:2;grid-row:1/20}article>:not(img){grid-column:1;margin-block:.6rem;justify-self:start}}`,
      'email-sequence': `body{background:#f0ede7;font:17px/1.6 Arial,sans-serif;padding:2rem 0}article{max-width:34rem;background:white;padding:clamp(1rem,5vw,2.5rem)}h1{font-size:1.85rem}h1+p{font-weight:bold}a.cta{display:block;text-align:center}`,
      'social-campaign': `body{background:${dark};color:${light}}article{max-width:31rem;text-align:center;padding:1.5rem}h1{font-size:clamp(2rem,7vw,2.75rem);margin-bottom:1rem}article>img{border-radius:1rem}.cta{border-radius:3rem;color:${contrast(
        accent
      )};background:${accent};border-bottom:5px solid ${accent}}`,
      'flyer-letter': `article{max-width:48rem;background:#fffaf0}h1{font:700 clamp(2.5rem,6vw,4.75rem)/1.03 Georgia,serif}article>img{width:100%}.cta{display:block;text-align:center;background:${dark}}`,
      'business-card-standard': `article{max-width:30rem;padding:2rem;margin:1rem auto;border:1px solid #ddd;border-left:1rem solid ${accent}}article:first-child{background:${dark};color:${light}}article:first-child h1{font-family:Georgia,serif}article:last-child{text-align:center}article>img{width:38%;float:right;margin-left:1rem}`,
      'brochure-trifold': `body{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr))}article{margin:0;padding:2rem}article:nth-child(odd){background:${dark};color:${light}}h1{font-family:Georgia,serif}article:nth-child(even){background:#fffaf0}@media print{body{display:block}}`,
      'web-ad-square': `article{background:${dark};color:${light};max-width:31rem;text-align:center;border-top-width:2rem;padding:2rem}.cta{background:${accent};color:${contrast(
        accent
      )}}`,
      'web-ad-leaderboard': `article{background:${dark};color:${light};max-width:78rem;padding:1.25rem;display:flow-root}h1{font-size:2rem;margin:0}article>img{width:30%;float:left;margin-right:1.5rem}p,.cta{margin:.35rem 0}.cta{background:${accent};color:${contrast(
        accent
      )}}@media(max-width:650px){article>img{float:none;width:100%}}`,
    };
    const channelStyle =
      typeof styles[format] === 'string' ? styles[format] : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${this.escapeHtml(title)}</title><style>
    body{margin:0;font:18px/1.55 system-ui,sans-serif;color:#14272d;background:white;overflow-wrap:anywhere}
    article{max-width:42rem;margin:auto;padding:clamp(1rem,6vw,4rem);border-top:8px solid ${accent}}
    h1{font-size:clamp(1.8rem,5vw,3rem);line-height:1.1;letter-spacing:-.03em}
    img{max-width:100%;height:auto}.cta{display:inline-block;margin:1rem 0;padding:.8rem 1rem;color:${light};background:${dark};font-weight:bold}
    ${channelStyle}
    .cta{box-shadow:inset 0 -4px ${detail}}
    ${
      this.request.brand.treatment === 'editorial'
        ? 'article h1{font-family:Georgia,serif}'
        : this.request.brand.treatment === 'bold'
        ? 'article h1{font-family:Arial,sans-serif;font-weight:900}'
        : ''
    }
    @media print{article+article{break-before:page}.cta{color:black;border:1px solid}}
    </style></head><body>${body}</body></html>`;
  }

  private publicBlocks(blocks: { role: string; value: string }[]): string {
    const link = actionUrl(this.request.destination);
    return blocks
      .map((block, index) => {
        const text = this.escapeHtml(this.plainText(block.value));
        if (index === 0)
          return `<h1>${this.sanitizeRichTextHtml(block.value).replace(
            /<\/?p>/g,
            ''
          )}</h1>`;
        if (block.role === 'cta')
          return link
            ? `<a class="cta" href="${this.escapeHtml(link)}">${text}</a>`
            : `<strong class="cta">${text}</strong>`;
        return this.sanitizeRichTextHtml(block.value);
      })
      .join('\n');
  }

  private buildMaterialExportHtml(asset: CampaignAsset): string {
    return this.documentHtml(
      asset.label,
      asset.surfaces
        .map((surface) => {
          const images = surface.imageSlots
            .map((slot) => {
              const src = imageSource(slot);
              return src
                ? `<img src="${this.escapeHtml(src)}" alt="${this.escapeHtml(
                    slot.alt
                  )}">`
                : '';
            })
            .join('');
          return `<article>${images}${this.publicBlocks(
            surface.textBlocks
          )}</article>`;
        })
        .join(''),
      asset.formatId
    );
  }

  private buildChannelExportHtml(output: ChannelOutput): string {
    return this.documentHtml(
      output.label,
      `<article>${this.publicBlocks(output.blocks)}</article>`,
      output.type
    );
  }

  protected assetPreviewText(asset: CampaignAsset): string {
    return asset.surfaces
      .flatMap((surface) => surface.textBlocks)
      .map((block) => this.plainText(block.value))
      .filter(Boolean)
      .slice(0, 3)
      .join(' ');
  }

  protected assetHeadline(asset: CampaignAsset): string {
    return this.plainText(
      asset.surfaces[0]?.textBlocks[0]?.value || asset.label
    );
  }

  protected channelHeadline(output: ChannelOutput): string {
    return this.plainText(output.blocks[0]?.value || output.label);
  }

  protected firstSurfaceId(asset: CampaignAsset): string {
    return asset.surfaces[0]?.id || '';
  }

  protected firstSurfaceLabel(asset: CampaignAsset): string {
    return asset.surfaces[0]?.label || 'Surface';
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

  provenanceLabel(provenance: GenerationProvenance | undefined): string {
    switch (provenance) {
      case 'ai-generated':
        return 'AI-generated';
      case 'ai-enriched':
        return 'AI enriched';
      case 'ai-fallback':
        return 'AI fallback';
      default:
        return 'Template only';
    }
  }

  provenanceDescription(provenance: GenerationProvenance | undefined): string {
    switch (provenance) {
      case 'ai-generated':
        return 'The configured model authored this copy from the brief and it was schema-validated before merging into the workbench.';
      case 'ai-enriched':
        return 'AI helped write this draft. Templates supply the structure. Verify every claim against your brief before publishing.';
      case 'ai-fallback':
        return 'Template-safe copy is in place because enrichment was unavailable for this run.';
      default:
        return 'This concept was produced from the structured template system without enrichment.';
    }
  }

  formatSavedAt(value: string): string {
    if (!value) {
      return 'Saved locally during this session';
    }

    const timestamp = new Date(value);
    if (Number.isNaN(timestamp.getTime())) {
      return 'Saved locally';
    }

    return `Saved locally ${timestamp.toLocaleString()}`;
  }

  workflowLabel(status: ConceptWorkflowStatus | undefined): string {
    switch (status) {
      case 'selected':
        return 'Selected';
      case 'shortlisted':
        return 'Shortlisted';
      case 'archived':
        return 'Archived';
      default:
        return 'Candidate';
    }
  }

  markConceptSelected(conceptId: string): void {
    this.selectedId.set(conceptId);
    this.state.setSelectedConceptId(conceptId);
    this.logEvent('concept_selected', { conceptId });
    this.state.setConcepts(
      this.state.concepts().map((concept) => ({
        ...concept,
        workflowStatus:
          concept.id === conceptId
            ? ('selected' as const)
            : concept.workflowStatus === 'archived'
            ? 'archived'
            : // Shortlisting is the user's own annotation and survives someone
            // else being picked. Resetting it here also made the matching
            // branch in chooseComparedWinner unreachable, because that runs
            // after this and so never saw a shortlisted concept.
            concept.workflowStatus === 'shortlisted'
            ? 'shortlisted'
            : 'candidate',
      }))
    );
  }

  chooseComparedWinner(conceptId: string): void {
    const winner = this.state
      .concepts()
      .find((concept) => concept.id === conceptId);
    const loserIds = this.compareConceptIds().filter((id) => id !== conceptId);
    if (!winner) {
      return;
    }

    this.markConceptSelected(conceptId);
    this.state.setConcepts(
      this.state.concepts().map((concept) => ({
        ...concept,
        workflowStatus:
          concept.id === conceptId
            ? ('selected' as const)
            : loserIds.includes(concept.id)
            ? ('archived' as const)
            : concept.workflowStatus === 'shortlisted'
            ? 'shortlisted'
            : 'candidate',
      }))
    );
    this.useModel = false;
    this.compareConceptIds.set([]);
    this.state.setDecisionSummary(
      `Winner chosen: ${winner.headline} over ${
        loserIds.length
      } compared option${loserIds.length === 1 ? '' : 's'}.`
    );
    this.logEvent('compare_winner_selected', { conceptId });
    if (
      typeof (this.state as { saveWorkspaceVersion?: unknown })
        .saveWorkspaceVersion === 'function'
    ) {
      (
        this.state as { saveWorkspaceVersion: (name?: string) => void }
      ).saveWorkspaceVersion(`Winner selected: ${winner.headline}`);
    }
  }

  toggleShortlistConcept(conceptId: string): void {
    this.logEvent('concept_shortlisted', { conceptId });
    this.state.setConcepts(
      this.state.concepts().map((concept) =>
        concept.id === conceptId
          ? {
              ...concept,
              workflowStatus:
                concept.workflowStatus === 'shortlisted'
                  ? ('candidate' as const)
                  : ('shortlisted' as const),
            }
          : concept
      )
    );
  }

  toggleCompareConcept(conceptId: string): void {
    this.logEvent('concept_compared', { conceptId });
    if (this.compareConceptIds().includes(conceptId)) {
      this.compareConceptIds.set(
        this.compareConceptIds().filter((id) => id !== conceptId)
      );
      return;
    }

    this.compareConceptIds.set(
      [...this.compareConceptIds(), conceptId].slice(-2)
    );
  }

  createWorkspaceFromCurrent(): void {
    this.state.setRequest(this.normalizedRequest());
    this.state.setConcepts(this.state.concepts());
    this.state.createWorkspace(this.workspaceName() || 'New Workspace');
    void this.router.navigate(['/offers', this.currentWorkspaceId()]);
  }

  renameWorkspace(): void {
    this.state.renameCurrentWorkspace(
      this.workspaceName() || 'Current Workspace'
    );
  }

  duplicateWorkspace(): void {
    this.state.duplicateCurrentWorkspace();
  }

  saveWorkspaceVersion(): void {
    if (
      typeof (this.state as { saveWorkspaceVersion?: unknown })
        .saveWorkspaceVersion === 'function'
    ) {
      (
        this.state as { saveWorkspaceVersion: (name?: string) => void }
      ).saveWorkspaceVersion(
        `${this.currentWorkspaceName()} snapshot ${
          this.workspaceVersions().length + 1
        }`
      );
      this.logEvent('workspace_version_saved', {
        conceptId: this.selectedConcept().id,
      });
    }
  }

  restoreWorkspaceVersion(versionId: string): void {
    if (
      typeof (this.state as { restoreWorkspaceVersion?: unknown })
        .restoreWorkspaceVersion === 'function'
    ) {
      (
        this.state as { restoreWorkspaceVersion: (versionId: string) => void }
      ).restoreWorkspaceVersion(versionId);
      Object.assign(
        this.request,
        { customers: '', destination: '', location: '', promotion: '' },
        cloneRequest(this.state.request())
      );
      const currentWorkspace = this.readCurrentWorkspace();
      this.workspaceName.set(currentWorkspace?.name || 'Current Workspace');
      this.selectedId.set(
        currentWorkspace?.selectedConceptId ||
          this.state.concepts()[0]?.id ||
          ''
      );
      this.useModel = false;
      this.compareConceptIds.set([]);
      this.copiedMessage.set('Workspace version restored.');
      this.logEvent('workspace_version_restored', {
        conceptId:
          currentWorkspace?.selectedConceptId || this.state.concepts()[0]?.id,
      });
    }
  }

  loadWorkspace(id: string): void {
    this.state.selectWorkspace(id);
    Object.assign(
      this.request,
      { customers: '', destination: '', location: '', promotion: '' },
      cloneRequest(this.state.request())
    );
    const currentWorkspace = this.readCurrentWorkspace();
    this.workspaceName.set(currentWorkspace?.name || 'Current Workspace');
    this.selectedId.set(
      currentWorkspace?.selectedConceptId || this.state.concepts()[0]?.id || ''
    );
    this.useModel = false;
    this.compareConceptIds.set([]);
  }

  currentWorkspaceName(): string {
    return this.readCurrentWorkspace()?.name || 'Current Workspace';
  }

  submitConceptFeedback(
    sentiment: 'positive' | 'negative',
    reason: string
  ): void {
    this.insights.recordConceptFeedback({
      workspaceId: this.readCurrentWorkspace()?.id,
      conceptId: this.selectedConcept().id,
      sentiment,
      reason,
    });
    this.copiedMessage.set('Feedback recorded.');
  }

  async regenerateSelectedChannelBlock(
    outputId: string,
    blockId: string
  ): Promise<void> {
    const output = this.selectedConcept().channelOutputs.find(
      (item) => item.id === outputId
    );
    const block = output?.blocks.find((item) => item.id === blockId);
    if (!output || !block) {
      return;
    }

    const original = this.selectedConcept();
    const workspace = this.currentWorkspaceId();
    const value = await this.generator.regenerateChannelBlock(
      this.normalizedRequest(),
      this.selectedConcept(),
      output,
      block
    );

    if (
      this.selectedConcept() !== original ||
      workspace !== this.currentWorkspaceId()
    ) {
      this.copiedMessage.set(
        'The draft changed. Your edits were kept. Regenerate again to try the new draft.'
      );
      return;
    }
    this.updateChannelBlock(outputId, blockId, value);
    this.logEvent('block_regenerated', {
      conceptId: this.selectedConcept().id,
      outputId,
      blockId,
      metadata: { surface: 'channel' },
    });
    this.copiedMessage.set(
      `${block.label} regenerated. Used a local template.`
    );
  }

  async regenerateSelectedPreviewRegion(): Promise<void> {
    const region = this.selectedPreviewRegion();
    if (!region) {
      return;
    }

    if (region.kind === 'channel' && region.outputId) {
      await this.regenerateSelectedChannelBlock(
        region.outputId,
        region.blockId
      );
      return;
    }

    if (region.materialId && region.surfaceId) {
      await this.regenerateSelectedMaterialBlock(
        region.materialId,
        region.surfaceId,
        region.blockId
      );
    }
  }

  async regenerateSelectedMaterialBlock(
    materialId: string,
    surfaceId: string,
    blockId: string
  ): Promise<void> {
    const asset = this.selectedConcept().materialOutputs.find(
      (item) => item.id === materialId
    );
    const surface = asset?.surfaces.find((item) => item.id === surfaceId);
    const block = surface?.textBlocks.find((item) => item.id === blockId);
    if (!asset || !surface || !block) {
      return;
    }

    const original = this.selectedConcept();
    const workspace = this.currentWorkspaceId();
    const value = await this.generator.regenerateMaterialTextBlock(
      this.normalizedRequest(),
      this.selectedConcept(),
      asset,
      surface,
      block
    );

    if (
      this.selectedConcept() !== original ||
      workspace !== this.currentWorkspaceId()
    ) {
      this.copiedMessage.set(
        'The draft changed. Your edits were kept. Regenerate again to try the new draft.'
      );
      return;
    }
    this.updateMaterialTextBlock(materialId, surfaceId, blockId, value);
    this.logEvent('block_regenerated', {
      conceptId: this.selectedConcept().id,
      outputId: materialId,
      blockId,
      metadata: { surface: surfaceId },
    });
    this.copiedMessage.set(
      `${block.label} regenerated. Used a local template.`
    );
  }

  recordChannelBlockEdit(outputId: string, blockId: string): void {
    this.logEvent('block_updated', {
      conceptId: this.selectedConcept().id,
      outputId,
      blockId,
      metadata: { surface: 'channel' },
    });
  }

  recordMaterialBlockEdit(
    materialId: string,
    surfaceId: string,
    blockId: string
  ): void {
    this.logEvent('block_updated', {
      conceptId: this.selectedConcept().id,
      outputId: materialId,
      blockId,
      metadata: { surface: surfaceId },
    });
  }

  recordMaterialImageEdit(materialId: string, blockId: string): void {
    this.logEvent('block_updated', {
      conceptId: this.selectedConcept().id,
      outputId: materialId,
      blockId,
      metadata: { surface: 'image' },
    });
  }

  recordSelectedPreviewRegionEdit(): void {
    const region = this.selectedPreviewRegion();
    if (!region) {
      return;
    }

    if (region.kind === 'channel' && region.outputId) {
      this.recordChannelBlockEdit(region.outputId, region.blockId);
      return;
    }

    if (region.materialId && region.surfaceId) {
      this.recordMaterialBlockEdit(
        region.materialId,
        region.surfaceId,
        region.blockId
      );
    }
  }

  private updateConcepts(
    updater: (concept: CampaignConcept) => CampaignConcept
  ): void {
    const updated = this.state
      .concepts()
      .map((concept) =>
        concept.id === this.selectedConcept().id ? updater(concept) : concept
      );
    this.state.setConcepts(updated);
  }

  private updateMaterialImageSlot(
    materialId: string,
    surfaceId: string,
    slotId: string,
    updates: Partial<MaterialSurface['imageSlots'][number]>
  ): void {
    this.updateConcepts((concept) => ({
      ...concept,
      materialOutputs: concept.materialOutputs.map((asset) =>
        asset.id === materialId
          ? {
              ...asset,
              surfaces: asset.surfaces.map((surface) =>
                surface.id === surfaceId
                  ? {
                      ...surface,
                      artProvider:
                        'imageUrl' in updates ? undefined : surface.artProvider,
                      imageSlots: surface.imageSlots.map((slot) =>
                        slot.id === slotId ? { ...slot, ...updates } : slot
                      ),
                    }
                  : surface
              ),
            }
          : asset
      ),
    }));
  }

  private buildChannelEditorSurface(output: ChannelOutput): EditorSurface {
    return {
      id: `surface-${output.id}`,
      type:
        output.type === 'landing-page'
          ? 'web'
          : output.type === 'email-sequence'
          ? 'email'
          : 'social',
      title: output.label,
      subtitle: output.type,
      description: output.summary,
      output,
      regions: output.blocks.map((block) => ({
        id: `region-${output.id}-${block.id}`,
        label: block.label,
        value: block.value,
        role: block.role,
        kind: 'channel' as const,
        outputId: output.id,
        blockId: block.id,
      })),
    };
  }

  private buildMaterialEditorSurface(
    asset: CampaignAsset,
    surface: MaterialSurface
  ): EditorSurface {
    return {
      id: `surface-${asset.id}-${surface.id}`,
      type: 'material',
      title: asset.label,
      subtitle: surface.label,
      description: `${asset.layoutVariant} artboard preview`,
      asset,
      surface,
      regions: surface.textBlocks.map((block) => ({
        id: `region-${asset.id}-${surface.id}-${block.id}`,
        label: block.label,
        value: block.value,
        role: block.role,
        kind: 'material' as const,
        materialId: asset.id,
        surfaceId: surface.id,
        blockId: block.id,
      })),
    };
  }

  private formatChannelOutput(output: ChannelOutput): string {
    return [
      ...output.blocks.map((block) => this.plainText(block.value)),
      actionUrl(this.request.destination),
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private formatMaterialOutput(asset: CampaignAsset): string {
    return [
      ...asset.surfaces.flatMap((surface) =>
        surface.textBlocks.map((block) => this.plainText(block.value))
      ),
      actionUrl(this.request.destination),
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private sanitizeRichTextHtml(value: string): string {
    const normalized = value.trim()
      ? this.looksLikeHtml(value)
        ? value
        : `<p>${this.escapeHtml(value.trim())}</p>`
      : '<p></p>';

    return DOMPurify.sanitize(normalized, {
      ALLOWED_TAGS: [
        'p',
        'br',
        'strong',
        'em',
        'u',
        's',
        'b',
        'i',
        'ul',
        'ol',
        'li',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'blockquote',
        'pre',
        'code',
        'a',
        'span',
        'div',
      ],
      ALLOWED_ATTR: ['href', 'title'],
      ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:|tel:|#)/i,
      ALLOW_DATA_ATTR: false,
      FORCE_BODY: false,
    });
  }

  private looksLikeHtml(value: string): boolean {
    return /^<(?:(?:[A-Za-z][\w:-]*)|\/(?:[A-Za-z][\w:-]*)|!DOCTYPE|!--)/.test(
      value.trim()
    );
  }

  private cssColor(value: string): string {
    return /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value) ? value : '#111827';
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private applyProvenance(
    concepts: CampaignConcept[],
    includeAiPolish: boolean,
    generationApplied: boolean
  ): CampaignConcept[] {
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

  private normalizedRequest(): typeof this.request {
    return {
      ...this.request,
      secondaryChannels: this.request.secondaryChannels.filter(
        (channel) => channel !== this.request.channel
      ),
    };
  }

  private readCurrentWorkspace(): MarketingWorkspace | null {
    return typeof (this.state as { currentWorkspace?: unknown })
      .currentWorkspace === 'function'
      ? (
          this.state as { currentWorkspace: () => MarketingWorkspace | null }
        ).currentWorkspace()
      : null;
  }

  private logEvent(
    type:
      | 'generation_regenerated'
      | 'concept_selected'
      | 'concept_shortlisted'
      | 'concept_compared'
      | 'compare_winner_selected'
      | 'bundle_exported'
      | 'output_copied'
      | 'output_downloaded'
      | 'material_copied'
      | 'material_downloaded'
      | 'block_updated'
      | 'block_regenerated'
      | 'workspace_version_saved'
      | 'workspace_version_restored',
    payload: {
      conceptId?: string;
      outputId?: string;
      blockId?: string;
      metadata?: Record<string, string | number | boolean>;
    }
  ): void {
    this.insights.logEvent({
      type,
      workspaceId: this.readCurrentWorkspace()?.id,
      conceptId: payload.conceptId,
      outputId: payload.outputId,
      blockId: payload.blockId,
      metadata: payload.metadata,
    });
  }

  private downloadText(filename: string, value: string, type: string): void {
    if (typeof document === 'undefined') {
      this.copiedMessage.set('Download unavailable here.');
      return;
    }

    const blob = new Blob([value], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    this.copiedMessage.set(`${filename} downloaded.`);
  }

  private async copyText(value: string, successMessage: string): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        this.copiedMessage.set(successMessage);
        return;
      }
    } catch {
      /* Browser permissions can deny clipboard access. */
    }
    this.copiedMessage.set(
      'Clipboard unavailable here. Download the file or select the text to copy it.'
    );
  }
}
