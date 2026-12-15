import { DiscoveryQueue } from './discovery-queue';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  Lead,
  LeadTopic,
  LeadTopicLink,
} from '@optimistic-tanuki/models/leads-entities';
import {
  LeadDiscoverySource,
  LeadSource,
  LeadStatus,
} from '@optimistic-tanuki/models/leads-contracts';
import { Repository } from 'typeorm';
import { DiscoveryService } from './discovery.service';
import { ArbeitnowDiscoveryProvider } from './discovery/arbeitnow-discovery.provider';
import { HackerNewsDiscoveryProvider } from './discovery/hacker-news-discovery.provider';
import { RemotiveDiscoveryProvider } from './discovery/remotive-discovery.provider';
import { TheMuseDiscoveryProvider } from './discovery/the-muse-discovery.provider';
import {
  GreenhouseDiscoveryProvider,
  LeverDiscoveryProvider,
} from './discovery/aspirational-ats.provider';
import { OverpassDiscoveryProvider } from './discovery/overpass-discovery.provider';
import { FundingNewsDiscoveryProvider } from './discovery/funding-news-discovery.provider';
import { GoogleMapsDiscoveryProvider } from './discovery/google-maps-discovery.provider';
import { HimalayasDiscoveryProvider } from './discovery/himalayas-discovery.provider';
import { InternalDiscoveryProvider } from './discovery/internal-discovery.provider';
import { JobicyDiscoveryProvider } from './discovery/jobicy-discovery.provider';
import { RemoteOkDiscoveryProvider } from './discovery/remoteok-discovery.provider';
import { WeWorkRemotelyDiscoveryProvider } from './discovery/weworkremotely-discovery.provider';
import { LeadQualificationService } from './lead-qualification.service';

describe('DiscoveryService', () => {
  const originalFetch = global.fetch;
  let service: DiscoveryService;
  let jobs: jest.Mocked<DiscoveryQueue>;
  let leadRepository: jest.Mocked<Repository<Lead>>;
  let topicRepository: jest.Mocked<Repository<LeadTopic>>;
  let linkRepository: jest.Mocked<Repository<LeadTopicLink>>;
  let internalProvider: { providerName: string; search: jest.Mock };
  let remoteOkProvider: { providerName: string; search: jest.Mock };
  let himalayasProvider: { providerName: string; search: jest.Mock };
  let weWorkRemotelyProvider: { providerName: string; search: jest.Mock };
  let jobicyProvider: { providerName: string; search: jest.Mock };
  let fundingNewsProvider: { providerName: string; search: jest.Mock };
  let arbeitnowProvider: { providerName: string; search: jest.Mock };
  let remotiveProvider: { providerName: string; search: jest.Mock };
  let theMuseProvider: { providerName: string; search: jest.Mock };
  let hackerNewsProvider: { providerName: string; search: jest.Mock };
  let overpassProvider: { providerName: string; search: jest.Mock };
  let greenhouseProvider: { providerName: string; search: jest.Mock };
  let leverProvider: { providerName: string; search: jest.Mock };
  let googleMapsProvider: { providerName: string; search: jest.Mock };
  let leadQualificationService: {
    analyzeAndSave: jest.Mock;
    logFailure: jest.Mock;
  };

  const matchingLead: Lead = {
    id: 'lead-1',
    name: 'React Platform Upgrade',
    company: 'Acme',
    email: 'react@example.com',
    phone: '555-1111',
    source: LeadSource.REMOTE_OK,
    status: LeadStatus.NEW,
    value: 1000,
    notes: 'Looking for a React contractor',
    nextFollowUp: undefined,
    isAutoDiscovered: false,
    searchKeywords: ['react', 'frontend'],
    assignedTo: undefined,
    appScope: 'leads-app',
    profileId: 'profile-1',
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const nonMatchingLead: Lead = {
    ...matchingLead,
    id: 'lead-2',
    name: 'Legacy PHP Maintenance',
    notes: 'No JavaScript work',
    searchKeywords: ['php'],
  };

  const topic: LeadTopic = {
    id: 'topic-1',
    name: 'React',
    description: 'React work',
    keywords: ['react'],
    excludedTerms: [],
    discoveryIntent: 'job-openings' as any,
    sources: [LeadDiscoverySource.REMOTE_OK],
    googleMapsCities: null,
    googleMapsTypes: null,
    enabled: true,
    lastRun: undefined,
    leadCount: 0,
    priority: null,
    targetCompanies: null,
    buyerPersona: null,
    painPoints: null,
    valueProposition: null,
    searchStrategy: null,
    confidence: null,
    appScope: 'leads-app',
    profileId: 'profile-1',
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const emptyProviderResult = {
    candidates: [],
    warnings: [],
    queries: [],
  };

  beforeEach(async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false }) as typeof fetch;
    const mockLeadRepository = {
      find: jest.fn(),
      findBy: jest.fn(),
      save: jest.fn(),
    };
    const mockTopicRepository = {
      findOneBy: jest.fn(),
      update: jest.fn(),
    };
    const mockLinkRepository = {
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    };
    internalProvider = { providerName: 'internal', search: jest.fn() };
    remoteOkProvider = { providerName: 'remoteok', search: jest.fn() };
    himalayasProvider = { providerName: 'himalayas', search: jest.fn() };
    weWorkRemotelyProvider = {
      providerName: 'weworkremotely',
      search: jest.fn(),
    };
    jobicyProvider = { providerName: 'jobicy', search: jest.fn() };
    fundingNewsProvider = { providerName: 'funding-news', search: jest.fn() };
    arbeitnowProvider = { providerName: 'arbeitnow', search: jest.fn() };
    remotiveProvider = { providerName: 'remotive', search: jest.fn() };
    theMuseProvider = { providerName: 'themuse', search: jest.fn() };
    hackerNewsProvider = { providerName: 'hackernews', search: jest.fn() };
    overpassProvider = { providerName: 'overpass', search: jest.fn() };
    greenhouseProvider = { providerName: 'greenhouse', search: jest.fn() };
    leverProvider = { providerName: 'lever', search: jest.fn() };
    googleMapsProvider = { providerName: 'google-maps', search: jest.fn() };
    leadQualificationService = {
      analyzeAndSave: jest.fn(),
      logFailure: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DiscoveryService,
        {
          provide: DiscoveryQueue,
          useValue: {
            submit: jest.fn().mockResolvedValue(undefined),
            pending: jest.fn().mockResolvedValue(true),
            take: jest.fn().mockResolvedValue(false),
          },
        },
        {
          provide: getRepositoryToken(Lead),
          useValue: mockLeadRepository,
        },
        {
          provide: getRepositoryToken(LeadTopic),
          useValue: mockTopicRepository,
        },
        {
          provide: getRepositoryToken(LeadTopicLink),
          useValue: mockLinkRepository,
        },
        {
          provide: InternalDiscoveryProvider,
          useValue: internalProvider,
        },
        {
          provide: RemoteOkDiscoveryProvider,
          useValue: remoteOkProvider,
        },
        {
          provide: HimalayasDiscoveryProvider,
          useValue: himalayasProvider,
        },
        {
          provide: WeWorkRemotelyDiscoveryProvider,
          useValue: weWorkRemotelyProvider,
        },
        {
          provide: JobicyDiscoveryProvider,
          useValue: jobicyProvider,
        },
        {
          provide: FundingNewsDiscoveryProvider,
          useValue: fundingNewsProvider,
        },
        { provide: ArbeitnowDiscoveryProvider, useValue: arbeitnowProvider },
        { provide: RemotiveDiscoveryProvider, useValue: remotiveProvider },
        { provide: TheMuseDiscoveryProvider, useValue: theMuseProvider },
        { provide: HackerNewsDiscoveryProvider, useValue: hackerNewsProvider },
        { provide: OverpassDiscoveryProvider, useValue: overpassProvider },
        { provide: GreenhouseDiscoveryProvider, useValue: greenhouseProvider },
        { provide: LeverDiscoveryProvider, useValue: leverProvider },
        {
          provide: GoogleMapsDiscoveryProvider,
          useValue: googleMapsProvider,
        },
        {
          provide: LeadQualificationService,
          useValue: leadQualificationService,
        },
      ],
    }).compile();

    service = module.get(DiscoveryService);
    jobs = module.get(DiscoveryQueue);
    leadRepository = module.get(getRepositoryToken(Lead));
    topicRepository = module.get(getRepositoryToken(LeadTopic));
    linkRepository = module.get(getRepositoryToken(LeadTopicLink));

    linkRepository.create.mockImplementation((input) => input as LeadTopicLink);
    linkRepository.find.mockResolvedValue([]);
    linkRepository.save.mockImplementation(async (input) => input as any);
    linkRepository.remove.mockImplementation(async (input) => input as any);
    leadRepository.find.mockResolvedValue([]);
    leadRepository.findBy.mockResolvedValue([]);
    leadRepository.save.mockImplementation(async (input) => input as any);
    leadQualificationService.analyzeAndSave.mockResolvedValue({} as any);
    topicRepository.update.mockResolvedValue({ affected: 1 } as any);
    internalProvider.search.mockResolvedValue(emptyProviderResult);
    remoteOkProvider.search.mockResolvedValue(emptyProviderResult);
    himalayasProvider.search.mockResolvedValue(emptyProviderResult);
    weWorkRemotelyProvider.search.mockResolvedValue(emptyProviderResult);
    jobicyProvider.search.mockResolvedValue(emptyProviderResult);
    fundingNewsProvider.search.mockResolvedValue(emptyProviderResult);
    arbeitnowProvider.search.mockResolvedValue(emptyProviderResult);
    remotiveProvider.search.mockResolvedValue(emptyProviderResult);
    theMuseProvider.search.mockResolvedValue(emptyProviderResult);
    hackerNewsProvider.search.mockResolvedValue(emptyProviderResult);
    overpassProvider.search.mockResolvedValue(emptyProviderResult);
    greenhouseProvider.search.mockResolvedValue(emptyProviderResult);
    leverProvider.search.mockResolvedValue(emptyProviderResult);
    googleMapsProvider.search.mockResolvedValue(emptyProviderResult);
  });

  afterEach(() => {
    service.onModuleDestroy();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('assigns independent posting IDs across profiles and retains edits on retry', async () => {
    linkRepository.find.mockResolvedValue([]);
    remoteOkProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: { ...matchingLead, isAutoDiscovered: true },
          matchedKeywords: ['react'],
          providerName: 'remoteok',
        },
      ],
      warnings: [],
      queries: [],
    });
    const run = async (profileId: string, existing: Lead[] = []) => {
      topicRepository.findOneBy.mockResolvedValue({ ...topic, profileId });
      leadRepository.findBy.mockResolvedValue(existing);
      await service.runNow(topic.id);
      const [saved] = leadRepository.save.mock.calls.at(-1)![0] as Lead[];
      expect(linkRepository.save).toHaveBeenLastCalledWith([
        expect.objectContaining({ leadId: saved.id }),
      ]);
      return saved;
    };
    const first = await run('first');
    const second = await run('second');
    expect(second.id).not.toBe(first.id);
    const edited = {
      ...first,
      name: 'Saved title',
      notes: 'Personal notes',
      status: LeadStatus.QUALIFIED,
    };
    expect(await run('first', [edited])).toMatchObject({
      id: first.id,
      name: edited.name,
      notes: edited.notes,
      status: edited.status,
    });
  });

  it('keeps historical links without calling retired providers or substituting defaults', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.THE_MUSE, LeadDiscoverySource.OVERPASS],
    });
    linkRepository.find.mockResolvedValue([
      {
        leadId: matchingLead.id,
        topicId: topic.id,
        linkType: 'auto',
        sourceProvider: 'themuse',
      } as LeadTopicLink,
    ]);
    await service.runNow(topic.id);
    expect(theMuseProvider.search).not.toHaveBeenCalled();
    expect(overpassProvider.search).not.toHaveBeenCalled();
    expect(remoteOkProvider.search).not.toHaveBeenCalled();
    expect(linkRepository.remove).not.toHaveBeenCalled();
  });

  it('keeps the last known links for a failed provider', async () => {
    topicRepository.findOneBy.mockResolvedValue(topic);
    linkRepository.find.mockResolvedValue([
      {
        leadId: matchingLead.id,
        topicId: topic.id,
        linkType: 'auto',
        sourceProvider: 'remoteok',
      } as LeadTopicLink,
    ]);
    remoteOkProvider.search.mockRejectedValue(new Error('offline'));
    const result = await service.runNow(topic.id);
    expect(linkRepository.remove).not.toHaveBeenCalled();
    expect(result).toMatchObject({ linkedLeadCount: 1, removedCount: 0 });
  });

  it('creates links for newly matched leads', async () => {
    topicRepository.findOneBy.mockResolvedValue(topic);
    internalProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: matchingLead,
          matchedKeywords: ['react'],
          providerName: 'internal',
        },
      ],
      warnings: [],
      queries: [],
    });
    linkRepository.find.mockResolvedValue([]);

    const result = await service.runNow(topic.id);

    expect(linkRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        leadId: matchingLead.id,
        topicId: topic.id,
        linkType: 'auto',
        sourceProvider: 'internal',
        matchedKeywords: ['react'],
      }),
    ]);
    expect(leadRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({ id: matchingLead.id }),
    ]);
    expect(leadQualificationService.analyzeAndSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: matchingLead.id }),
      topic
    );
    expect(topicRepository.update).toHaveBeenCalledWith(
      topic.id,
      expect.objectContaining({ leadCount: 1 })
    );
    expect(result).toEqual(
      expect.objectContaining({
        topicId: topic.id,
        linkedLeadCount: 1,
        addedCount: 1,
        removedCount: 0,
        queued: false,
        status: 'completed',
      })
    );
  });

  it('removes stale auto links that no longer match', async () => {
    topicRepository.findOneBy.mockResolvedValue(topic);
    linkRepository.find.mockResolvedValue([
      {
        id: 'link-1',
        leadId: matchingLead.id,
        topicId: topic.id,
        linkType: 'auto',
        sourceProvider: 'internal',
        matchedKeywords: ['react'],
        createdAt: new Date(),
        updatedAt: new Date(),
      } as LeadTopicLink,
    ]);

    const result = await service.runNow(topic.id);

    expect(linkRepository.remove).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'link-1' }),
    ]);
    expect(topicRepository.update).toHaveBeenCalledWith(
      topic.id,
      expect.objectContaining({ leadCount: 0 })
    );
    expect(result).toEqual(
      expect.objectContaining({
        linkedLeadCount: 0,
        addedCount: 0,
        removedCount: 1,
      })
    );
  });

  it('skips disabled topics', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      enabled: false,
      leadCount: 4,
    });

    const result = await service.runNow(topic.id);

    expect(leadRepository.find).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        topicId: topic.id,
        linkedLeadCount: 4,
        skipped: true,
        queued: false,
        status: 'skipped',
      })
    );
  });

  it('filters matches by configured topic sources', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.HIMALAYAS],
    });
    linkRepository.find.mockResolvedValue([]);

    const result = await service.runNow(topic.id);

    expect(linkRepository.save).not.toHaveBeenCalled();
    expect(himalayasProvider.search).toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        linkedLeadCount: 0,
        addedCount: 0,
        removedCount: 0,
      })
    );
  });

  it('invokes source-specific adapters for selected topic sources', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.REMOTE_OK, LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['restaurants'],
    });
    linkRepository.find.mockResolvedValue([]);

    await service.runNow(topic.id);

    expect(internalProvider.search).toHaveBeenCalled();
    expect(remoteOkProvider.search).toHaveBeenCalled();
    expect(googleMapsProvider.search).toHaveBeenCalled();
    expect(himalayasProvider.search).not.toHaveBeenCalled();
  });

  it('continues discovery when one provider fails', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.REMOTE_OK, LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['restaurants'],
    });
    linkRepository.find.mockResolvedValue([]);
    internalProvider.search.mockResolvedValue(emptyProviderResult);
    remoteOkProvider.search.mockRejectedValue(
      new Error('provider unavailable')
    );
    googleMapsProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: {
            ...matchingLead,
            id: 'lead-local-1',
            source: LeadSource.GOOGLE_MAPS,
            isAutoDiscovered: true,
          },
          matchedKeywords: ['react'],
          providerName: 'google-maps',
        },
      ],
      warnings: [],
      queries: ['restaurants in Savannah, GA'],
    });

    const result = await service.runNow(topic.id);

    const [saved] = leadRepository.save.mock.calls[0][0] as Lead[];
    expect(saved.id).not.toBe('lead-local-1');
    expect(linkRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({ leadId: saved.id }),
    ]);
    expect(result).toEqual(
      expect.objectContaining({
        linkedLeadCount: 1,
        addedCount: 1,
        removedCount: 0,
        status: 'completed',
      })
    );
    expect(result?.providerResults).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          providerName: 'remoteok',
          warnings: ['Provider failed: provider unavailable'],
        }),
        expect.objectContaining({
          providerName: 'google-maps',
          candidateCount: 1,
        }),
      ])
    );
  });

  it('does not acknowledge a job when the queue is unavailable', async () => {
    topicRepository.findOneBy.mockResolvedValue(topic);
    jobs.submit.mockRejectedValueOnce(new Error('offline'));
    await expect(service.request(topic.id)).rejects.toThrow('offline');
    expect(jobs.take).not.toHaveBeenCalled();
  });

  it('reports pending work after restart and drains it without a new submission', async () => {
    topicRepository.findOneBy.mockResolvedValue(topic);
    jobs.take.mockImplementationOnce(async (run) => {
      await run({ topicId: topic.id, queuedAt: new Date(Date.now() - 61000) });
      jobs.pending.mockResolvedValue(false);
      return true;
    });
    const warn = jest.spyOn(service['logger'], 'warn');
    expect((await service.getStatus(topic.id))?.status).toBe('queued');
    service.onApplicationBootstrap();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect((await service.getStatus(topic.id))?.status).toBe('completed');
    expect(jobs.submit).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('oc_discovery_wait_over_60s');
    expect(topicRepository.update).toHaveBeenCalledTimes(1);
  });

  it('keeps prior Maps links when paid discovery is disabled', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.GOOGLE_MAPS],
    });
    linkRepository.find.mockResolvedValue([
      {
        leadId: matchingLead.id,
        topicId: topic.id,
        linkType: 'auto',
        sourceProvider: 'google-maps',
      } as LeadTopicLink,
    ]);
    googleMapsProvider.search.mockResolvedValue({
      candidates: [],
      warnings: ['Google Maps discovery is disabled.'],
      queries: [],
    });
    const result = await service.runNow(topic.id);
    expect(result?.removedCount).toBe(0);
    expect(linkRepository.remove).not.toHaveBeenCalled();
  });

  it('returns queued status when discovery is requested', async () => {
    topicRepository.findOneBy.mockResolvedValue(topic);

    const result = await service.request(topic.id);
    expect(await service.request(topic.id)).toBe(result);
    expect(await service.getStatus(topic.id)).toBe(result);

    expect(result).toEqual(
      expect.objectContaining({
        topicId: topic.id,
        queued: true,
        status: 'queued',
      })
    );
  });

  it('surfaces dead-endpoint diagnostics in the discovery message when no matches are found', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.HIMALAYAS],
    });
    linkRepository.find.mockResolvedValue([]);
    himalayasProvider.search.mockResolvedValue({
      candidates: [],
      warnings: [
        'Himalayas request failed with HTTP 404. Expected JSON but received text/html. Preview: <!DOCTYPE html>',
      ],
      queries: ['https://himalayas.app/jobs/api?limit=20&offset=0'],
    });

    const result = await service.runNow(topic.id);

    expect(result?.message).toContain('HTTP 404');
    expect(result?.message).toContain('text/html');
  });

  it('surfaces missing-api-key diagnostics in the discovery message when no matches are found', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['dental office'],
    });
    linkRepository.find.mockResolvedValue([]);
    googleMapsProvider.search.mockResolvedValue({
      candidates: [],
      warnings: ['Google Maps discovery requires an API key.'],
      queries: [],
    });

    const result = await service.runNow(topic.id);

    expect(result?.message).toContain('requires an API key');
    expect(result?.severity).toBe('warning');
    expect(result?.summaryTitle).toContain('attention');
    expect(result?.actionItems).toContain(
      'Add the Google Maps API key before running this topic again.'
    );
    expect(result?.providerResults).toContainEqual(
      expect.objectContaining({
        providerName: 'google-maps',
        status: 'error',
        issues: expect.arrayContaining([
          expect.objectContaining({
            type: 'missing-credentials',
            severity: 'error',
          }),
        ]),
      })
    );
  });

  it('surfaces exclusion diagnostics in the discovery message when providers filter everything out', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      excludedTerms: ['wordpress', 'php'],
      sources: [LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['dental office'],
    });
    linkRepository.find.mockResolvedValue([]);
    googleMapsProvider.search.mockResolvedValue({
      candidates: [],
      warnings: [
        'Excluded 2 result(s) because they matched blocked terms: wordpress, php.',
        'Google Maps returned no places that matched the configured topic keywords.',
      ],
      queries: ['dental office in Savannah, GA'],
    });

    const result = await service.runNow(topic.id);

    expect(result?.message).toContain('matched blocked terms');
    expect(result?.message).toContain('wordpress, php');
  });

  it('reuses an existing lead when a new candidate matches by business fingerprint', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.GOOGLE_MAPS],
      googleMapsCities: ['Savannah, GA'],
      googleMapsTypes: ['restaurants'],
    });
    leadRepository.find.mockResolvedValue([
      {
        ...matchingLead,
        id: 'lead-existing-local',
        source: LeadSource.GOOGLE_MAPS,
        name: 'Savannah Restaurant Group',
        company: 'Savannah Restaurant Group',
        notes: 'Existing lead',
      },
    ]);
    leadRepository.findBy.mockResolvedValue([
      {
        ...matchingLead,
        id: 'lead-existing-local',
        source: LeadSource.GOOGLE_MAPS,
        name: 'Savannah Restaurant Group',
        company: 'Savannah Restaurant Group',
        notes: 'Existing lead',
      },
    ]);
    linkRepository.find.mockResolvedValue([]);
    googleMapsProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: {
            ...matchingLead,
            id: 'lead-new-url-derived',
            source: LeadSource.GOOGLE_MAPS,
            name: 'Savannah Restaurant Group',
            company: 'Savannah Restaurant Group LLC',
            notes: 'Freshly discovered from article',
            isAutoDiscovered: true,
          },
          matchedKeywords: ['react'],
          providerName: 'google-maps',
        },
      ],
      warnings: [],
      queries: ['restaurants in Savannah, GA'],
    });

    const result = await service.runNow(topic.id);

    expect(leadRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'lead-existing-local' }),
    ]);
    expect(linkRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        leadId: 'lead-existing-local',
        topicId: topic.id,
      }),
    ]);
    expect(result).toEqual(
      expect.objectContaining({
        linkedLeadCount: 1,
        addedCount: 1,
      })
    );
  });
  it('merges the same posting found on two different sources', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.REMOTE_OK, LeadDiscoverySource.REMOTIVE],
    });
    leadRepository.find.mockResolvedValue([]);
    leadRepository.findBy.mockResolvedValue([]);
    linkRepository.find.mockResolvedValue([]);

    // Same posting URL, different titles — syndication across boards is common,
    // and matching on company plus title alone would let it through twice.
    const sharedUrl = 'https://boards.example.com/jobs/react-engineer';
    remoteOkProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: {
            ...matchingLead,
            id: 'lead-a',
            source: LeadSource.REMOTE_OK,
            name: 'React Engineer',
            company: 'Acme',
            originalPostingUrl: `${sharedUrl}?utm_source=remoteok`,
            isAutoDiscovered: true,
          },
          matchedKeywords: ['react'],
          providerName: 'remoteok',
        },
      ],
      warnings: [],
      queries: [],
    });
    remotiveProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: {
            ...matchingLead,
            id: 'lead-b',
            source: LeadSource.REMOTIVE,
            name: 'Senior React Engineer (Remote)',
            company: 'Acme Inc',
            originalPostingUrl: `${sharedUrl}/`,
            isAutoDiscovered: true,
          },
          matchedKeywords: ['react'],
          providerName: 'remotive',
        },
      ],
      warnings: [],
      queries: [],
    });

    const result = await service.runNow(topic.id);

    expect(result.linkedLeadCount).toBe(1);
    expect(result.summaryBody).toContain('1 duplicate posting merged');
  });

  it('does not merge different postings that share a company', async () => {
    topicRepository.findOneBy.mockResolvedValue({
      ...topic,
      sources: [LeadDiscoverySource.REMOTE_OK, LeadDiscoverySource.REMOTIVE],
    });
    leadRepository.find.mockResolvedValue([]);
    leadRepository.findBy.mockResolvedValue([]);
    linkRepository.find.mockResolvedValue([]);

    remoteOkProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: {
            ...matchingLead,
            id: 'lead-a',
            source: LeadSource.REMOTE_OK,
            name: 'React Engineer',
            company: 'Acme',
            originalPostingUrl: 'https://boards.example.com/jobs/react-eng',
            isAutoDiscovered: true,
          },
          matchedKeywords: ['react'],
          providerName: 'remoteok',
        },
      ],
      warnings: [],
      queries: [],
    });
    remotiveProvider.search.mockResolvedValue({
      candidates: [
        {
          lead: {
            ...matchingLead,
            id: 'lead-b',
            source: LeadSource.REMOTIVE,
            name: 'React Architect',
            company: 'Acme',
            originalPostingUrl: 'https://boards.example.com/jobs/react-arch',
            isAutoDiscovered: true,
          },
          matchedKeywords: ['react'],
          providerName: 'remotive',
        },
      ],
      warnings: [],
      queries: [],
    });

    const result = await service.runNow(topic.id);

    // Two genuinely distinct roles at one company must both survive.
    expect(result.linkedLeadCount).toBe(2);
    expect(result.summaryBody).not.toContain('duplicate posting');
  });
});
