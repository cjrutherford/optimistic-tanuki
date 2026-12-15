import { Test, TestingModule } from '@nestjs/testing';
import { DiscoveryService } from './discovery.service';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { GoogleMapsLocationAutocompleteService } from './google-maps-location-autocomplete.service';
import { OnboardingAnalysisService } from './onboarding-analysis.service';
import { LeadQualificationService } from './lead-qualification.service';
import { AtsCompanyLookupService } from './discovery/ats-company-lookup.service';
import { AtsCompanySuggestionService } from './discovery/ats-company-suggestion.service';
import { ApplicationService } from './applications/application.service';
import { DocumentExportService } from './applications/document-export.service';
import {
  LeadAnalysisCommands,
  LeadOnboardingCommands,
} from '@optimistic-tanuki/constants';
import { LeadSource } from '@optimistic-tanuki/models/leads-contracts';

describe('LeadsController', () => {
  let controller: LeadsController;
  let service: jest.Mocked<LeadsService>;
  let discoveryService: jest.Mocked<DiscoveryService>;
  let onboardingAnalysisService: jest.Mocked<OnboardingAnalysisService>;
  let googleMapsLocationAutocompleteService: jest.Mocked<GoogleMapsLocationAutocompleteService>;
  let leadQualificationService: jest.Mocked<LeadQualificationService>;

  const context = {
    userId: 'user-1',
    profileId: 'profile-1',
    appScope: 'leads-app',
  };

  beforeEach(async () => {
    const mockService = {
      findAll: jest.fn(),
      count: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      commitHardwareProposal: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      getStats: jest.fn(),
      sendResponse: jest.fn(),
      findAllTopics: jest.fn(),
      findTopicById: jest.fn(),
      createTopic: jest.fn(),
      updateTopic: jest.fn(),
      deleteTopic: jest.fn(),
      findFlagsByLead: jest.fn(),
      createFlag: jest.fn(),
      saveOnboardingProfile: jest.fn(),
    };
    const mockDiscoveryService = {
      request: jest.fn(),
      getStatus: jest.fn(),
      runNow: jest.fn(),
    };
    const mockOnboardingAnalysisService = {
      analyzeProfile: jest.fn(),
      analyzeMadLib: jest.fn(),
      parseResume: jest.fn(),
      advanceDiscInterview: jest.fn(),
    };
    const mockApplicationService = {
      generate: jest.fn(),
      findLatest: jest.fn(),
      findHistory: jest.fn(),
    };
    const mockDocumentExportService = { export: jest.fn() };
    const mockAtsCompanyLookupService = { lookup: jest.fn() };
    const mockAtsCompanySuggestionService = { suggest: jest.fn() };
    const mockGoogleMapsLocationAutocompleteService = {
      searchCities: jest.fn(),
    };
    const mockLeadQualificationService = {
      analyzeAndSave: jest.fn(),
      requalifyAllLeads: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [LeadsController],
      providers: [
        { provide: LeadsService, useValue: mockService },
        { provide: DiscoveryService, useValue: mockDiscoveryService },
        {
          provide: OnboardingAnalysisService,
          useValue: mockOnboardingAnalysisService,
        },
        {
          provide: GoogleMapsLocationAutocompleteService,
          useValue: mockGoogleMapsLocationAutocompleteService,
        },
        {
          provide: LeadQualificationService,
          useValue: mockLeadQualificationService,
        },
        {
          provide: AtsCompanyLookupService,
          useValue: mockAtsCompanyLookupService,
        },
        {
          provide: AtsCompanySuggestionService,
          useValue: mockAtsCompanySuggestionService,
        },
        { provide: ApplicationService, useValue: mockApplicationService },
        {
          provide: DocumentExportService,
          useValue: mockDocumentExportService,
        },
      ],
    }).compile();

    controller = module.get(LeadsController);
    service = module.get(LeadsService);
    discoveryService = module.get(DiscoveryService);
    onboardingAnalysisService = module.get(OnboardingAnalysisService);
    googleMapsLocationAutocompleteService = module.get(
      GoogleMapsLocationAutocompleteService
    );
    leadQualificationService = module.get(LeadQualificationService);
  });

  it('passes profile-scoped filters into leads service queries', async () => {
    service.findAll.mockResolvedValue([]);

    await controller.findAll({
      status: 'new',
      source: 'upwork',
      profileId: 'profile-1',
    });

    expect(service.findAll).toHaveBeenCalledWith({
      status: 'new',
      source: 'upwork',
      profileId: 'profile-1',
    });
  });

  it('creates leads with explicit auth context', async () => {
    service.create.mockResolvedValue({ id: 'lead-1' } as any);

    await controller.create({
      dto: { name: 'Lead', source: LeadSource.REFERRAL },
      context,
    });

    expect(service.create).toHaveBeenCalledWith(
      { name: 'Lead', source: LeadSource.REFERRAL },
      context,
      undefined,
      undefined
    );
  });

  it('routes hardware proposal commits to the dedicated service operation', async () => {
    const request = {
      context: {
        appScope: 'owner-console' as const,
        ownerConsoleAccess: true as const,
        userId: 'owner-user',
        profileId: 'owner-profile',
      },
      proposal: {
        quoteId: 'quote-1',
        customerName: 'Customer',
        tier: 'tier1' as const,
        total: 8000,
        currency: 'USD',
        terms: { delivery: '4 weeks' },
        idempotencyKey: 'commit-1',
      },
    };
    service.commitHardwareProposal.mockResolvedValue({ id: 'lead-1' } as any);

    await controller.commitHardwareProposal(request);

    expect(service.commitHardwareProposal).toHaveBeenCalledWith(request);
  });

  it('creates topics and queues discovery within the same profile scope', async () => {
    service.createTopic.mockResolvedValue({
      id: 'topic-1',
      enabled: true,
    } as any);
    service.findTopicById.mockResolvedValue({ id: 'topic-1' } as any);

    await controller.createTopic({
      dto: { name: 'Cloud', description: '', keywords: ['aws'] },
      context,
    });

    expect(service.createTopic).toHaveBeenCalledWith(
      { name: 'Cloud', description: '', keywords: ['aws'] },
      context
    );
    expect(discoveryService.request).toHaveBeenCalledWith(
      'topic-1',
      'profile-1'
    );
    expect(service.findTopicById).toHaveBeenCalledWith('topic-1', 'profile-1');
  });

  it('uses exported onboarding command handlers while saving scoped onboarding data', async () => {
    service.createTopic.mockResolvedValue({
      id: 'topic-1',
      enabled: false,
    } as any);

    await controller.confirmOnboarding({
      profile: { currentStep: 4 } as any,
      topics: [{ name: 'Cloud', description: '', keywords: ['aws'] }],
      context,
    });

    // The interview transcript is persisted alongside the profile now; this
    // call carried none, so it saves an empty one.
    expect(service.saveOnboardingProfile).toHaveBeenCalledWith(
      { currentStep: 4 },
      context,
      []
    );
    expect(leadQualificationService.requalifyAllLeads).toHaveBeenCalledWith(
      'profile-1'
    );
  });

  it('uses exported onboarding command implementations for helper flows', async () => {
    onboardingAnalysisService.analyzeMadLib.mockResolvedValue({
      summary: 'x',
    } as any);
    googleMapsLocationAutocompleteService.searchCities.mockResolvedValue([]);

    await controller.analyzeMadLib({ text: 'hello' });
    await controller.autocompleteLocations({ query: 'sav' });

    // The whole request is forwarded now, so composer slot values reach the
    // service instead of being flattened to a bare string.
    expect(onboardingAnalysisService.analyzeMadLib).toHaveBeenCalledWith({
      text: 'hello',
    });
    expect(
      googleMapsLocationAutocompleteService.searchCities
    ).toHaveBeenCalledWith('sav');
    expect(LeadOnboardingCommands.ANALYZE_MAD_LIB).toBe(
      'leads.onboarding.mad-lib.analyze'
    );
    expect(LeadAnalysisCommands.RUN).toBe('leads.analysis.run');
  });

  it('passes count filters through to the leads service', async () => {
    service.count.mockResolvedValue({ total: 3, oldest: null });
    const filters = { status: 'new', profileId: 'profile-1' };

    await expect(controller.count(filters)).resolves.toEqual({
      total: 3,
      oldest: null,
    });
    expect(service.count).toHaveBeenCalledWith(filters);
  });
});
