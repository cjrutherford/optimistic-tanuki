import { conceptsSchema } from './project-file';
import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { firstValueFrom, of } from 'rxjs';
import { catchError, finalize, timeout } from 'rxjs/operators';
import { CampaignConcept, GenerationRequest } from '../types';
import type { LlmUsage } from './marketing-enrichment.server';

export interface MarketingEnrichmentResult {
  concepts: CampaignConcept[];
  enrichmentApplied: boolean;
  usage: LlmUsage | null;
}

export interface MarketingGenerationResult {
  concepts: CampaignConcept[];
  generationApplied: boolean;
  copyIssue?: string;
  usage: LlmUsage | null;
}

@Injectable({
  providedIn: 'root',
})
export class MarketingEnrichmentApiService {
  readonly campaignQueue = signal(false);
  readonly visionReview = signal(false);
  readonly enabled = signal(false);
  readonly imageProviders = signal<string[]>([]);
  readonly localWriter = signal(false);
  readonly availability = signal<{ writer: boolean; fooocus: boolean } | null>(
    null
  );
  readonly checkingProviders = signal(false);
  checkProviders() {
    if (this.checkingProviders()) return;
    this.checkingProviders.set(true);
    this.http
      .get<{ writer: boolean; fooocus: boolean }>(
        '/api/marketing-generator/availability'
      )
      .pipe(
        timeout(11000),
        catchError(() => of({ writer: false, fooocus: false })),
        finalize(() => this.checkingProviders.set(false))
      )
      .subscribe((result) => this.availability.set(result));
  }
  readonly imagesEnabled = signal(false);
  constructor(private readonly http: HttpClient) {}

  checkAvailability(): void {
    this.http
      .get<{
        campaignQueue?: boolean;
        visionReview?: boolean;
        modelEnabled: boolean;
        localWriter?: boolean;
        imagesEnabled?: boolean;
        imageProviders?: string[];
      }>('/api/marketing-generator/capabilities')
      .pipe(
        timeout(4000),
        catchError(() => of({ modelEnabled: false }))
      )
      .subscribe((result) => {
        this.imageProviders.set(
          result &&
            'imageProviders' in result &&
            Array.isArray(result.imageProviders)
            ? result.imageProviders
            : []
        );
        this.localWriter.set(
          !!result && 'localWriter' in result && result.localWriter === true
        );
        this.campaignQueue.set(
          !!result && 'campaignQueue' in result && result.campaignQueue === true
        );
        this.visionReview.set(
          !!result && 'visionReview' in result && result.visionReview === true
        );
        this.enabled.set(result?.modelEnabled === true);
        this.imagesEnabled.set(
          !!result && 'imagesEnabled' in result && result.imagesEnabled === true
        );
      });
  }

  async enrichConcepts(
    request: GenerationRequest,
    concepts: CampaignConcept[]
  ): Promise<MarketingEnrichmentResult> {
    const fallback = { concepts, enrichmentApplied: false, usage: null };
    if (!request.includeAiPolish) return fallback;
    const response = await firstValueFrom(
      this.http
        .post<MarketingEnrichmentResult>('/api/marketing-generator/enrich', {
          request,
          concepts,
        })
        .pipe(
          timeout(30000),
          catchError(() =>
            of({ concepts, enrichmentApplied: false, usage: null })
          )
        )
    );

    const parsed = conceptsSchema.safeParse(response?.concepts);
    if (!parsed.success || !parsed.data.length || !response?.enrichmentApplied)
      return fallback;
    return {
      concepts: parsed.data,
      enrichmentApplied: !!response.enrichmentApplied,
      usage: response.usage ?? null,
    };
  }

  async generateConcepts(
    request: GenerationRequest,
    concepts: CampaignConcept[],
    campaign = false,
    localWriter = false
  ): Promise<MarketingGenerationResult> {
    const fallback = { concepts, generationApplied: false, usage: null };
    if (!request.includeAiPolish) return fallback;
    const response = await firstValueFrom(
      this.http
        .post<MarketingGenerationResult>('/api/marketing-generator/generate', {
          ...(campaign ? { scope: 'campaign' } : {}),
          ...(localWriter ? { localWriter: true } : {}),
          request,
          concepts,
        })
        .pipe(
          timeout(campaign ? 245000 : 30000),
          catchError(() => of<MarketingGenerationResult>(fallback))
        )
    );

    const parsed = conceptsSchema.safeParse(response?.concepts);
    if (!parsed.success || !parsed.data.length || !response?.generationApplied)
      return response?.copyIssue
        ? { ...fallback, copyIssue: response.copyIssue }
        : fallback;
    return {
      concepts: parsed.data,
      generationApplied: !!response.generationApplied,
      usage: response.usage ?? null,
    };
  }
}
