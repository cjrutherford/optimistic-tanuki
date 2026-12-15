import { NEVER, of, Subject, throwError } from 'rxjs';
import {
  MarketingEnrichmentApiService,
  MarketingEnrichmentResult,
  MarketingGenerationResult,
} from './marketing-enrichment-api.service';
import { CampaignConcept, GenerationRequest } from '../types';

describe('MarketingEnrichmentApiService', () => {
  it('coalesces connection checks and recovers after a failed probe', () => {
    const first = new Subject();
    const get = jest
      .fn()
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(of({ writer: true, fooocus: true }));
    const api = new MarketingEnrichmentApiService({ get } as any);
    api.checkProviders();
    api.checkProviders();
    expect(get).toHaveBeenCalledTimes(1);
    expect(api.checkingProviders()).toBe(true);
    first.error(new Error('offline'));
    expect(api.availability()).toEqual({ writer: false, fooocus: false });
    expect(api.checkingProviders()).toBe(false);
    api.checkProviders();
    expect(api.availability()).toEqual({ writer: true, fooocus: true });
    expect(api.checkingProviders()).toBe(false);
  });
  const request: GenerationRequest = {
    offeringKind: 'preset-app',
    selectedOfferingId: 'video-client',
    customApp: {
      name: '',
      category: '',
      summary: '',
      features: '',
      differentiators: '',
      primaryGoal: '',
    },
    audienceId: 'creators',
    campaignIntent: 'awareness',
    channel: 'web',
    secondaryChannels: [],
    tone: 'editorial',
    includeAiPolish: true,
    deliverables: [{ type: 'flyer', formatId: 'flyer-letter', quantity: 1 }],
    brand: {
      businessName: 'Video Client',
      tagline: '',
      primaryColor: '#d97706',
      secondaryColor: '#0f172a',
      accentColor: '#2563eb',
      visualStyle: '',
      logoUrl: '',
    },
    visualDirection: '',
    generateImages: true,
  };

  const concepts: CampaignConcept[] = [
    {
      id: 'c1',
      angle: 'Operator clarity',
      generationMode: 'template',
      headline: 'Base headline',
      subheadline: 'Base subheadline',
      cta: 'Explore',
      channelLabel: 'Web',
      audienceLabel: 'Creators',
      sectionType: 'Narrative',
      sections: [{ title: 'Positioning', body: 'Base' }],
      channelOutputs: [
        {
          id: 'web-output',
          type: 'landing-page',
          label: 'Landing page draft',
          summary: 'Base summary',
          isPrimary: true,
          blocks: [
            {
              id: 'web-output-hero',
              role: 'hero',
              label: 'Hero headline',
              value: 'Base headline',
            },
          ],
        },
      ],
      materialOutputs: [
        {
          id: 'flyer-0',
          type: 'flyer',
          formatId: 'flyer-letter',
          label: 'Letter Flyer',
          canvas: { width: 1275, height: 1650, unit: 'px', dpi: 150 },
          layoutVariant: 'hero-focus',
          surfaces: [],
          downloadFileName: 'video-client-flyer',
          isPrimary: true,
        },
      ],
    },
  ];

  it('returns enriched concepts from the endpoint', async () => {
    const httpClient = {
      post: jest.fn().mockReturnValue(
        of({
          concepts: [{ ...concepts[0], headline: 'Enriched' }],
          enrichmentApplied: true,
          usage: {
            model: 'gemma3',
            promptTokens: 120,
            completionTokens: 45,
            totalDurationMs: 900,
          },
        })
      ),
    } as any;

    const service = new MarketingEnrichmentApiService(httpClient);
    const result = await service.enrichConcepts(request, concepts);

    expect(httpClient.post).toHaveBeenCalledWith(
      '/api/marketing-generator/enrich',
      {
        request,
        concepts,
      }
    );
    expect(result).toEqual<MarketingEnrichmentResult>({
      concepts: [{ ...concepts[0], headline: 'Enriched' }],
      enrichmentApplied: true,
      usage: {
        model: 'gemma3',
        promptTokens: 120,
        completionTokens: 45,
        totalDurationMs: 900,
      },
    });
  });

  it('falls back to original concepts when the enrich endpoint fails', async () => {
    const httpClient = {
      post: jest.fn().mockReturnValue(throwError(() => new Error('boom'))),
    } as any;

    const service = new MarketingEnrichmentApiService(httpClient);
    const result = await service.enrichConcepts(request, concepts);

    expect(result).toEqual<MarketingEnrichmentResult>({
      concepts,
      enrichmentApplied: false,
      usage: null,
    });
  });

  it('returns LLM-authored concepts from the generate endpoint', async () => {
    const httpClient = {
      post: jest.fn().mockReturnValue(
        of({
          concepts: [
            { ...concepts[0], generationMode: 'llm', headline: 'Authored' },
          ],
          generationApplied: true,
          usage: {
            model: 'gemma3',
            promptTokens: 300,
            completionTokens: 150,
            totalDurationMs: 2100,
          },
        })
      ),
    } as any;

    const service = new MarketingEnrichmentApiService(httpClient);
    const result = await service.generateConcepts(request, concepts);

    expect(httpClient.post).toHaveBeenCalledWith(
      '/api/marketing-generator/generate',
      {
        request,
        concepts,
      }
    );
    expect(result).toEqual<MarketingGenerationResult>({
      concepts: [
        { ...concepts[0], generationMode: 'llm', headline: 'Authored' },
      ],
      generationApplied: true,
      usage: {
        model: 'gemma3',
        promptTokens: 300,
        completionTokens: 150,
        totalDurationMs: 2100,
      },
    });
  });

  it('falls back to the scaffold concepts when the generate endpoint fails', async () => {
    const httpClient = {
      post: jest.fn().mockReturnValue(throwError(() => new Error('boom'))),
    } as any;

    const service = new MarketingEnrichmentApiService(httpClient);
    const result = await service.generateConcepts(request, concepts);

    expect(result).toEqual<MarketingGenerationResult>({
      concepts,
      generationApplied: false,
      usage: null,
    });
  });

  it('sends nothing without consent and falls back on timeout or malformed responses', async () => {
    const post = jest
      .fn()
      .mockReturnValueOnce(NEVER)
      .mockReturnValueOnce(of({ concepts: [{}], generationApplied: true }));
    const service = new MarketingEnrichmentApiService({ post } as any);
    expect(
      (
        await service.generateConcepts(
          { ...request, includeAiPolish: false },
          concepts
        )
      ).concepts
    ).toBe(concepts);
    expect(post).not.toHaveBeenCalled();
    jest.useFakeTimers();
    try {
      const pending = service.generateConcepts(request, concepts);
      jest.advanceTimersByTime(30000);
      expect(await pending).toEqual({
        concepts,
        generationApplied: false,
        usage: null,
      });
      expect(
        (await service.generateConcepts(request, concepts)).generationApplied
      ).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
