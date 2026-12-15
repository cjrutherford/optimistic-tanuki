import { MapsClient } from './maps-client';
import { DataSource } from 'typeorm';
import { discoveryBudget, DiscoveryRequestBudget } from './discovery-http';
import { ConfigService } from '@nestjs/config';
import { LeadDiscoverySource } from '@optimistic-tanuki/models/leads-contracts';
import { LeadTopic } from '@optimistic-tanuki/models/leads-entities';
import { GoogleMapsDiscoveryProvider } from './google-maps-discovery.provider';

describe('GoogleMapsDiscoveryProvider', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    const budget = new DiscoveryRequestBudget();
    jest
      .spyOn(discoveryBudget, 'reserve')
      .mockImplementation(budget.reserve.bind(budget));
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('keeps service-buyer candidates based on the business query even without keyword hits in the place name', async () => {
    const topic = {
      id: 'topic-1',
      name: 'React',
      description: 'Find local buyers',
      keywords: ['react'],
      sources: [LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['dental office'],
      googleMapsLocation: 'Savannah, GA',
      googleMapsRadiusMiles: 25,
      excludedTerms: ['wordpress', 'php'],
      discoveryIntent: 'service-buyers',
      enabled: true,
      lastRun: undefined,
      leadCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as LeadTopic;

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === 'content-type'
              ? 'application/json; charset=utf-8'
              : null,
        },
        text: async () =>
          JSON.stringify({
            results: [
              {
                geometry: {
                  location: { lat: 32.0809, lng: -81.0912 },
                },
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === 'content-type'
              ? 'application/json; charset=utf-8'
              : null,
        },
        text: async () =>
          JSON.stringify({
            results: [
              {
                place_id: 'place-1',
                name: 'Bright Smile Dental',
                formatted_address: '123 Main St, Savannah, GA',
                business_status: 'OPERATIONAL',
                // A real gap, so this stays about keyword matching rather than
                // quietly depending on gap scoring to keep the candidate.
                rating: 3.2,
                user_ratings_total: 3,
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === 'content-type'
              ? 'application/json; charset=utf-8'
              : null,
        },
        text: async () =>
          JSON.stringify({
            result: {
              website: 'https://brightsmile.example',
              formatted_phone_number: '+1 912-555-0111',
              opening_hours: { open_now: true },
            },
          }),
      }) as typeof fetch;

    const provider = new GoogleMapsDiscoveryProvider(
      {
        get: jest.fn().mockReturnValue({
          enabled: true,
          apiKey: 'test-key',
          maxResults: 10,
        }),
      } as unknown as ConfigService,
      new MapsClient(
        {
          query: jest.fn().mockResolvedValue([{ requests: 1 }]),
        } as unknown as DataSource,
        { get: () => 100 } as unknown as ConfigService
      )
    );

    const result = await provider.search(topic);

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].matchedKeywords).toContain('dental office');
    expect(result.candidates[0].lead.notes).toContain(
      'dental office in Savannah, GA'
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('radius=40234'),
      expect.any(Object)
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('location=32.0809%2C-81.0912'),
      expect.any(Object)
    );
  });

  it('rejects service-buyer candidates containing excluded terms', async () => {
    const topic = {
      id: 'topic-2',
      name: 'Websites',
      description: 'Find service buyers',
      keywords: ['website redesign'],
      sources: [LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['dental office'],
      excludedTerms: ['wordpress', 'php'],
      discoveryIntent: 'service-buyers',
      enabled: true,
      lastRun: undefined,
      leadCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as LeadTopic;

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'content-type'
            ? 'application/json; charset=utf-8'
            : null,
      },
      text: async () =>
        JSON.stringify({
          results: [
            {
              place_id: 'place-2',
              name: 'Bright Smile Dental Wordpress Experts',
              formatted_address: '123 Main St, Savannah, GA',
              business_status: 'OPERATIONAL',
            },
          ],
        }),
    }) as typeof fetch;

    const provider = new GoogleMapsDiscoveryProvider(
      {
        get: jest.fn().mockReturnValue({
          enabled: true,
          apiKey: 'test-key',
          maxResults: 10,
        }),
      } as unknown as ConfigService,
      new MapsClient(
        {
          query: jest.fn().mockResolvedValue([{ requests: 1 }]),
        } as unknown as DataSource,
        { get: () => 100 } as unknown as ConfigService
      )
    );

    const result = await provider.search(topic);

    expect(result.candidates).toHaveLength(0);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        'Excluded 1 result(s) because they matched blocked terms: wordpress, php.',
        'Google Maps returned no places that matched the configured topic keywords.',
      ])
    );
  });
  const jsonOnce = (payload: unknown) => ({
    ok: true,
    status: 200,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-type'
          ? 'application/json; charset=utf-8'
          : null,
    },
    text: async () => JSON.stringify(payload),
  });

  const gapTopic = {
    id: 'topic-gap',
    name: 'React',
    description: 'Find local buyers',
    keywords: ['react'],
    sources: [LeadDiscoverySource.GOOGLE_MAPS],
    googleMapsCities: ['Savannah, GA'],
    googleMapsTypes: ['dental office'],
    googleMapsLocation: 'Savannah, GA',
    googleMapsRadiusMiles: 25,
    excludedTerms: [],
    discoveryIntent: 'service-buyers',
    enabled: true,
    leadCount: 0,
  } as unknown as LeadTopic;

  const buildProvider = () =>
    new GoogleMapsDiscoveryProvider(
      {
        get: jest.fn().mockReturnValue({
          enabled: true,
          apiKey: 'test-key',
          maxResults: 10,
        }),
      } as unknown as ConfigService,
      new MapsClient(
        {
          query: jest.fn().mockResolvedValue([{ requests: 1 }]),
        } as unknown as DataSource,
        { get: () => 100 } as unknown as ConfigService
      )
    );

  // Text Search carries ratings and review counts but never website, phone or
  // opening hours; those come from a follow-up Place Details request. The
  // fixtures below keep that split honest, because a fixture that returns
  // website on the search result cannot catch the bug where absence of the
  // field is mistaken for absence of a website.
  const geocodeThenSearch = (place: Record<string, unknown>) =>
    jest
      .fn()
      .mockResolvedValueOnce(
        jsonOnce({
          results: [{ geometry: { location: { lat: 32.08, lng: -81.09 } } }],
        })
      )
      .mockResolvedValueOnce(jsonOnce({ results: [place] }));

  it('reports an exhausted budget without a paid request', async () => {
    global.fetch = jest.fn();
    for (let i = 0; i < 10; i++) discoveryBudget.reserve('google-maps');
    const result = await buildProvider().search(gapTopic);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.warnings.join(' ')).toContain('rate limit');
  });

  it('names the presence gaps that make a business worth pitching to', async () => {
    global.fetch = geocodeThenSearch({
      place_id: 'place-gap',
      name: 'No Web Dental',
      formatted_address: '1 Main St, Savannah, GA',
      business_status: 'OPERATIONAL',
      user_ratings_total: 2,
      rating: 3.1,
      // Details answers with nothing, which is a real finding: this business
      // genuinely has no website, phone or published hours.
    }).mockResolvedValueOnce(jsonOnce({ result: {} })) as typeof fetch;

    const result = await buildProvider().search(gapTopic);

    expect(result.candidates).toHaveLength(1);
    const lead = result.candidates[0].lead;
    expect(lead.notes).toContain('No website listed');
    expect(lead.notes).toContain('No phone number listed');
    expect(lead.notes).toContain('Only 2 review(s)');
    expect(lead.notes).toContain('Rating of 3.1');
    // The lead name leads with the most valuable gap so it reads as a pitch.
    expect(lead.name).toContain('No website listed');
  });

  it('skips a business whose online presence has no gaps', async () => {
    global.fetch = geocodeThenSearch({
      place_id: 'place-complete',
      name: 'Fully Booked Dental',
      formatted_address: '2 Main St, Savannah, GA',
      business_status: 'OPERATIONAL',
      rating: 4.8,
      user_ratings_total: 240,
    }).mockResolvedValueOnce(
      jsonOnce({
        result: {
          website: 'https://fullybookeddental.example',
          formatted_phone_number: '+1 912-555-0100',
          opening_hours: { open_now: true },
        },
      })
    ) as typeof fetch;

    const result = await buildProvider().search(gapTopic);

    // A business with a complete presence is not a lead for this kind of work.
    expect(result.candidates).toHaveLength(0);
    expect(result.warnings.join(' ')).toContain('no gaps');
  });

  it('does not invent a gap for a field the Details lookup never established', async () => {
    // The regression this guards: website, phone and opening hours are absent
    // from every Text Search result, and treating that absence as a finding put
    // a phantom "No website listed" — 40 points — on every business returned.
    global.fetch = geocodeThenSearch({
      place_id: 'place-unknown',
      name: 'Unknown Presence Dental',
      formatted_address: '3 Main St, Savannah, GA',
      business_status: 'OPERATIONAL',
      rating: 3.2,
      user_ratings_total: 4,
    }).mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: { get: () => 'application/json' },
      text: async () => '{}',
    }) as typeof fetch;

    const result = await buildProvider().search(gapTopic);

    expect(result.candidates).toHaveLength(1);
    const notes = result.candidates[0].lead.notes || '';
    // Scored on what is actually known...
    expect(notes).toContain('Only 4 review(s)');
    expect(notes).toContain('Rating of 3.2');
    // ...and silent about what is not.
    expect(notes).not.toContain('No website listed');
    expect(notes).not.toContain('No phone number listed');
    expect(notes).not.toContain('No opening hours published');
    expect(result.warnings.join(' ')).toContain(
      'Could not check website or phone details for 1 business(es)'
    );
  });
});
