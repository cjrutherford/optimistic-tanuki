import { MarketingEnrichmentServer } from './marketing-enrichment.server';
import { CampaignConcept, GenerationRequest } from '../types';

describe('MarketingEnrichmentServer', () => {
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
      tagline: 'Ship client-ready edits faster',
      primaryColor: '#f59e0b',
      secondaryColor: '#1f2937',
      accentColor: '#34d399',
      visualStyle: 'Editorial launch visuals',
      logoUrl: '',
    },
    visualDirection: 'Warm product storytelling',
    generateImages: true,
  };

  const concepts: CampaignConcept[] = [
    {
      id: 'video-client-operator-0',
      angle: 'Operator clarity',
      generationMode: 'template',
      headline: 'Video Client for creators who need a sharper first impression',
      subheadline: 'Streaming platform built to move faster.',
      cta: 'Explore the offer',
      channelLabel: 'Web landing concept',
      audienceLabel: 'Creators',
      sectionType: 'Narrative landing',
      sections: [
        { title: 'Positioning', body: 'Base positioning copy.' },
        { title: 'Why it lands', body: 'Base rationale copy.' },
        { title: 'Audience trigger', body: 'Base trigger copy.' },
      ],
      channelOutputs: [
        {
          id: 'landing-page-operator',
          type: 'landing-page',
          label: 'Landing page draft',
          summary: 'Base landing summary',
          isPrimary: true,
          blocks: [
            {
              id: 'landing-page-operator-hero',
              role: 'hero',
              label: 'Hero headline',
              value: 'Base web headline',
            },
            {
              id: 'landing-page-operator-supporting',
              role: 'supporting',
              label: 'Hero support',
              value: 'Base web support',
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
          downloadFileName: 'video-client-flyer-letter-operator-clarity',
          isPrimary: true,
          surfaces: [
            {
              id: 'flyer-0-surface-0',
              label: 'Front',
              type: 'front',
              textBlocks: [
                {
                  id: 'flyer-0-surface-0-headline',
                  role: 'headline',
                  label: 'Flyer Front headline',
                  value: 'Base headline',
                },
                {
                  id: 'flyer-0-surface-0-body',
                  role: 'body',
                  label: 'Flyer Front body',
                  value: 'Base body',
                },
              ],
              imageSlots: [
                {
                  id: 'flyer-0-surface-0-image',
                  prompt: 'Base prompt',
                  alt: 'Base alt',
                  imageUrl: null,
                  status: 'prompt-ready',
                  imageBase64: null,
                  errorMessage: null,
                },
              ],
            },
          ],
        },
        {
          id: 'web-ad-1',
          type: 'web-ad',
          formatId: 'web-ad-square',
          label: 'Square Ad',
          canvas: { width: 1080, height: 1080, unit: 'px' },
          layoutVariant: 'bold-cta',
          downloadFileName: 'video-client-web-ad-square-operator-clarity',
          isPrimary: false,
          surfaces: [
            {
              id: 'web-ad-1-surface-0',
              label: 'Single panel',
              type: 'single',
              textBlocks: [
                {
                  id: 'web-ad-1-surface-0-headline',
                  role: 'headline',
                  label: 'Web ad Single panel headline',
                  value: 'Ad headline',
                },
              ],
              imageSlots: [
                {
                  id: 'web-ad-1-surface-0-image',
                  prompt: 'Ad prompt',
                  alt: 'Ad alt',
                  imageUrl: null,
                  status: 'prompt-ready',
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  it('corrects invalid copy once without repeating rejected text or losing usage', async () => {
    const response = (body: string) => ({
      ok: true,
      json: async () => ({
        prompt_eval_count: 10,
        eval_count: 5,
        total_duration: 1000000,
        message: { content: JSON.stringify({ headline: 'First cut', body }) },
      }),
    });
    const send = jest
      .fn()
      .mockResolvedValueOnce(response('private 934%'))
      .mockResolvedValue(response('Edit your clips.'));
    const server = new MarketingEnrichmentServer({ fetchImpl: send });
    const result = await server.writeCampaign(
      { ...request, studioFormat: 'flyer' },
      concepts
    );
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.applied).toBe(true);
    expect(result.usage?.promptTokens).toBe(20);
    expect(send.mock.calls[1][1].body).toContain(
      'body uses a number absent from the brief'
    );
    expect(send.mock.calls[1][1].body).not.toContain('private 934%');
    expect(result.copyIssue).not.toContain('private');
  });
  it('keeps the draft after two malformed responses and never retries a transport failure', async () => {
    const send = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: { content: 'raw private response' } }),
    });
    const server = new MarketingEnrichmentServer({ fetchImpl: send });
    const result = await server.writeCampaign(
      { ...request, studioFormat: 'ad' },
      concepts
    );
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.concepts).toBe(concepts);
    expect(result.copyIssue).toMatch(/valid JSON/);
    send.mockClear().mockRejectedValue(new Error('offline'));
    expect(
      (await server.writeCampaign({ ...request, studioFormat: 'ad' }, concepts))
        .failureReason
    ).toBe('unavailable');
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('asks the writer to replace a promised outcome with a possibility', async () => {
    const reply = (body: string) => ({
      ok: true,
      json: async () => ({
        message: { content: JSON.stringify({ headline: 'Order entry', body }) },
      }),
    });
    const send = jest
      .fn()
      .mockResolvedValueOnce(reply('We can ensure every order arrives.'))
      .mockResolvedValue(reply('Your apps could share an order.'));
    const result = await new MarketingEnrichmentServer({
      fetchImpl: send,
    }).writeCampaign({ ...request, studioFormat: 'flyer' }, concepts);
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.copyIssue).toMatch(/promises a result/);
    expect(result.applied).toBe(true);
  });
  it('does not turn a free call into a risk-free service', async () => {
    const send = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        message: {
          content: JSON.stringify({
            headline: 'Web apps',
            body: 'Try our service risk-free.',
          }),
        },
      }),
    });
    const result = await new MarketingEnrichmentServer({
      fetchImpl: send,
    }).writeCampaign(
      { ...request, studioFormat: 'flyer', promotion: 'Free call.' },
      concepts
    );
    expect(result.applied).toBe(false);
    expect(result.copyIssue).toContain('unsupported offer');
  });
  it('returns distinct brochure fields while keeping the original call to action', async () => {
    const panels = {
      insideLeft: 'Planning your next edit?',
      insideCenter: 'Organize clips and create a first cut.',
      insideRight: 'Bring your clips.',
    };
    const send = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        message: {
          content: JSON.stringify({
            ...panels,
            headline: 'Your next edit',
            body: 'Get started.',
          }),
        },
      }),
    });
    const result = await new MarketingEnrichmentServer({
      fetchImpl: send,
    }).writeCampaign({ ...request, studioFormat: 'brochure' }, concepts);
    expect(result.applied).toBe(true);
    expect(result.concepts[0].brochureCopy).toEqual(panels);
    expect(result.concepts[0].cta).toBe(concepts[0].cta);
  });
  it('writes customer copy for the lead direction without changing the alternatives or its CTA', async () => {
    const copy = {
      headline: 'Make your first cut count',
      body: 'Stream your latest edits.',
      web: 'Share your next edit with your audience.',
    };
    const send = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: { content: JSON.stringify(copy) } }),
    });
    const server = new MarketingEnrichmentServer({ fetchImpl: send });
    const result = await server.writeCampaign(request, [
      concepts[0],
      { ...concepts[0], id: 'second' },
    ]);
    expect(result.applied).toBe(true);
    expect(result.concepts[0].channelOutputs[0].blocks[1].value).toBe(copy.web);
    expect(
      result.concepts[0].materialOutputs[0].surfaces[0].textBlocks[1].value
    ).toBe(copy.body);
    expect(result.concepts[0].cta).toBe(concepts[0].cta);
    expect(result.concepts[1].headline).toBe(concepts[0].headline);
    expect(JSON.parse(send.mock.calls[0][1].body).format.required).toEqual([
      'headline',
      'body',
      'web',
    ]);
  });
  it.each(['<b>Sale</b>', 'Save 90% today', ''])(
    'rejects unusable campaign copy %s',
    async (body) => {
      const send = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          message: {
            content: JSON.stringify({
              headline: 'Headline',
              body,
              web: 'Web copy',
            }),
          },
        }),
      });
      const result = await new MarketingEnrichmentServer({
        fetchImpl: send,
      }).writeCampaign(request, concepts);
      expect(result.applied).toBe(false);
      expect(result.concepts).toBe(concepts);
    }
  );
  const enrichmentPayloadResponse = {
    ok: true,
    json: async () => ({
      model: 'gemma3',
      prompt_eval_count: 128,
      eval_count: 64,
      total_duration: 2_000_000_000,
      message: {
        content: JSON.stringify({
          concepts: [
            {
              id: 'video-client-operator-0',
              headline: 'A better enriched headline',
              subheadline: 'An enriched subheadline',
              channelOutputs: [
                {
                  id: 'landing-page-operator',
                  label: 'Launch landing draft',
                  summary: 'Enriched landing summary',
                  blocks: [
                    {
                      id: 'landing-page-operator-hero',
                      value: 'Landing hero enriched',
                    },
                  ],
                },
              ],
              materialOutputs: [
                {
                  id: 'flyer-0',
                  label: 'Launch Flyer',
                  layoutVariant: 'offer-grid',
                  surfaces: [
                    {
                      id: 'flyer-0-surface-0',
                      textBlocks: [
                        {
                          id: 'flyer-0-surface-0-headline',
                          value: 'Hero headline enriched',
                        },
                        {
                          id: 'flyer-0-surface-0-body',
                          value: 'Hero body enriched',
                        },
                      ],
                      imageSlots: [
                        {
                          id: 'flyer-0-surface-0-image',
                          prompt: 'Refined cinematic prompt',
                          alt: 'Refined alt copy',
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }),
      },
    }),
  };

  it('applies distinct grounded leads only and retains the template structure', async () => {
    const first = concepts[0];
    const drafts = [
      first,
      { ...first, id: 'second' },
      { ...first, id: 'third' },
      { ...first, id: 'fourth' },
    ];
    const copy = {
      headline: 'Video for creators',
      subheadline: 'Stream your work',
    };
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        message: {
          content: JSON.stringify({
            [first.id]: copy,
            second: copy,
            third: { ...copy, headline: 'Video with 99% more fans' },
            fourth: { headline: 'Juggling', subheadline: 'Clowns on parade' },
          }),
        },
      }),
    });
    const result = await new MarketingEnrichmentServer({ fetchImpl }).generate(
      request,
      drafts
    );
    expect(result.applied).toBe(true);
    expect(result.concepts[0].generationMode).toBe('hybrid');
    expect(result.concepts[0].subheadline).toBe(first.subheadline);
    expect(result.concepts[0].channelOutputs[0].blocks[1]).toEqual(
      first.channelOutputs[0].blocks[1]
    );
    expect(result.concepts[0].channelOutputs[0].blocks[0].value).toBe(
      copy.headline
    );
    expect(
      result.concepts[0].materialOutputs[0].surfaces[0].textBlocks[0].value
    ).toBe(copy.headline);
    expect(result.concepts.slice(1)).toEqual(drafts.slice(1));
    const call = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(call.format.required).toEqual(drafts.map((d) => d.id));
    expect(call.messages[1].content).not.toContain('Base web headline');
  });

  it('aborts a stalled model and retains the complete template set', async () => {
    jest.useFakeTimers();
    try {
      const server = new MarketingEnrichmentServer({
        timeoutMs: 100,
        fetchImpl: (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new Error('timed out'))
            );
          }),
      });
      const pending = server.generate(request, concepts);
      jest.advanceTimersByTime(100);
      expect(await pending).toMatchObject({
        applied: false,
        concepts,
        usage: null,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('returns deterministic concepts and no usage when the model endpoint is unavailable', async () => {
    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl: jest.fn().mockRejectedValue(new Error('offline')),
    });

    const result = await server.enrich(request, concepts);

    expect(result.concepts).toEqual(concepts);
    expect(result.applied).toBe(false);
    expect(result.usage).toBeNull();
    expect(result.failureReason).toContain('offline');
  });

  it('merges enriched material copy and prompts into matching assets and reports usage', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(enrichmentPayloadResponse);

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl,
      baseUrl: 'http://ollama:11434',
    });

    const result = await server.enrich(request, concepts);

    expect(fetchImpl).toHaveBeenCalled();
    expect(result.applied).toBe(true);
    expect(result.usage).toEqual({
      model: 'gemma3',
      promptTokens: 128,
      completionTokens: 64,
      totalDurationMs: 2000,
    });
    expect(result.concepts[0].generationMode).toBe('hybrid');
    expect(result.concepts[0].headline).toBe('A better enriched headline');
    expect(result.concepts[0].channelOutputs[0].label).toBe(
      'Launch landing draft'
    );
    expect(result.concepts[0].channelOutputs[0].summary).toBe(
      'Enriched landing summary'
    );
    expect(result.concepts[0].channelOutputs[0].blocks[0].value).toBe(
      'Landing hero enriched'
    );
    expect(result.concepts[0].materialOutputs[0].label).toBe('Launch Flyer');
    expect(result.concepts[0].materialOutputs[0].layoutVariant).toBe(
      'offer-grid'
    );
    expect(
      result.concepts[0].materialOutputs[0].surfaces[0].textBlocks[0].value
    ).toBe('Hero headline enriched');
    expect(
      result.concepts[0].materialOutputs[0].surfaces[0].imageSlots[0].prompt
    ).toBe('Refined cinematic prompt');
    expect(result.concepts[0].materialOutputs[1]).toEqual(
      concepts[0].materialOutputs[1]
    );
  });

  it('falls back with a reason and usage when the response is not valid JSON', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'gemma3',
        prompt_eval_count: 10,
        eval_count: 0,
        total_duration: 1_000_000,
        message: { content: 'Sorry, I cannot help with that.' },
      }),
    });

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl,
    });

    const result = await server.enrich(request, concepts);

    expect(result.applied).toBe(false);
    expect(result.concepts).toEqual(concepts);
    expect(result.failureReason).toBeTruthy();
    expect(result.usage).toEqual({
      model: 'gemma3',
      promptTokens: 10,
      completionTokens: 0,
      totalDurationMs: 1,
    });
  });

  it('falls back when the parsed payload violates the schema', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'gemma3',
        message: {
          content: JSON.stringify({ concepts: 'not-an-array' }),
        },
      }),
    });

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl,
    });

    const result = await server.enrich(request, concepts);

    expect(result.applied).toBe(false);
    expect(result.concepts).toEqual(concepts);
    expect(result.failureReason).toContain('schema');
  });

  it('reports applied: false when a schema-valid payload matches no scaffold ids', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'gemma3',
        prompt_eval_count: 5,
        eval_count: 5,
        total_duration: 1_000_000,
        message: {
          content: JSON.stringify({
            concepts: [{ id: 'unknown-concept', headline: 'Orphan copy' }],
          }),
        },
      }),
    });

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl,
    });

    const result = await server.generate(request, concepts);

    expect(result.applied).toBe(false);
    expect(result.concepts).toEqual(concepts);
    expect(result.failureReason).toContain('scaffold ids');
  });

  it('authors campaign copy into the scaffold with generationMode "llm"', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'gemma3',
        prompt_eval_count: 200,
        eval_count: 150,
        total_duration: 3_000_000_000,
        message: {
          content: JSON.stringify({
            concepts: [
              {
                id: 'video-client-operator-0',
                headline: 'Authored launch headline',
                subheadline: 'Authored subheadline',
                sections: [
                  { title: 'Positioning', body: 'Authored positioning copy.' },
                  { title: 'Why it lands', body: 'Authored rationale copy.' },
                  { title: 'Audience trigger', body: 'Authored trigger copy.' },
                ],
              },
            ],
          }),
        },
      }),
    });

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl,
    });

    const result = await server.generate(request, concepts);

    expect(result.applied).toBe(true);
    expect(result.concepts[0].generationMode).toBe('llm');
    expect(result.concepts[0].headline).toBe('Authored launch headline');
    expect(result.concepts[0].sections[0].body).toBe(
      'Authored positioning copy.'
    );
    expect(result.usage?.completionTokens).toBe(150);
  });

  it('falls back to the scaffold when generate() cannot reach the model', async () => {
    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl: jest.fn().mockRejectedValue(new Error('connection refused')),
    });

    const result = await server.generate(request, concepts);

    expect(result.applied).toBe(false);
    expect(result.concepts).toEqual(concepts);
    expect(result.usage).toBeNull();
    expect(result.failureReason).toContain('connection refused');
  });

  it('sends the configured temperature in the request body', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(enrichmentPayloadResponse);

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      temperature: 0.42,
      fetchImpl,
    });

    await server.enrich(request, concepts);

    const [, init] = fetchImpl.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body.options.temperature).toBe(0.42);
  });

  it('sanitizes and caps free-text brief fields before embedding them', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(enrichmentPayloadResponse);

    const server = new MarketingEnrichmentServer({
      model: 'gemma3',
      timeoutMs: 1000,
      fetchImpl,
    });

    const noisyRequest: GenerationRequest = {
      ...request,
      visualDirection: `line1\nline2\ttabbed   spaced\u0000null`,
      brand: { ...request.brand, tagline: 'x'.repeat(900) },
    };

    await server.enrich(noisyRequest, concepts);

    const [, init] = fetchImpl.mock.calls[0];
    const body = JSON.parse(init.body as string);
    const embedded = JSON.parse(body.messages[1].content) as {
      request: GenerationRequest;
    };

    expect(embedded.request.visualDirection).toBe(
      'line1 line2 tabbed spaced null'
    );
    expect(embedded.request.brand.tagline.length).toBe(500);
    // Caller object must not be mutated.
    expect(noisyRequest.brand.tagline.length).toBe(900);
  });
});
