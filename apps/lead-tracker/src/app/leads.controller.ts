import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  DiscInterviewRequest,
  ApplicationDocumentKind,
  ApplicationExportFormat,
  DiscInterviewTurn,
  LeadAuthContext,
  CreateLeadRequest,
  CommitHardwareProposalRequest,
  MadLibAnalysisRequest,
  MadLibAnalysisResult,
  ResumeParseRequest,
  CreateLeadFlagDto,
  CreateLeadTopicDto,
  LeadAnalysisDto,
  LeadDiscoverySource,
  LocationAutocompleteSuggestion,
  LeadTopicDiscoveryResultDto,
  RunLeadTopicDiscoveryDto,
  SendLeadResponseDto,
  UpdateLeadDto,
  UpdateLeadTopicDto,
  UserOnboardingProfile,
} from '@optimistic-tanuki/models';
import { DiscoveryService } from './discovery.service';
import { LeadQualificationService } from './lead-qualification.service';
import { AtsCompanyLookupService } from './discovery/ats-company-lookup.service';
import { AtsCompanySuggestionService } from './discovery/ats-company-suggestion.service';
import { ApplicationService } from './applications/application.service';
import { DocumentExportService } from './applications/document-export.service';
import { LeadsService } from './leads.service';
import { GoogleMapsLocationAutocompleteService } from './google-maps-location-autocomplete.service';
import { OnboardingAnalysisService } from './onboarding-analysis.service';
import {
  LeadAnalysisCommands,
  LeadApplicationCommands,
  LeadCommands,
  LeadFlagCommands,
  LeadOnboardingCommands,
  LeadTopicCommands,
} from '@optimistic-tanuki/constants';

@Controller()
export class LeadsController {
  constructor(
    private readonly leadsService: LeadsService,
    private readonly discoveryService: DiscoveryService,
    private readonly googleMapsLocationAutocompleteService: GoogleMapsLocationAutocompleteService,
    private readonly onboardingAnalysisService: OnboardingAnalysisService,
    private readonly leadQualificationService: LeadQualificationService,
    private readonly atsCompanyLookupService: AtsCompanyLookupService,
    private readonly atsCompanySuggestionService: AtsCompanySuggestionService,
    private readonly applicationService: ApplicationService,
    private readonly documentExportService: DocumentExportService
  ) {}

  @MessagePattern({ cmd: LeadCommands.FIND_ALL })
  async findAll(
    @Payload()
    filters?: {
      status?: string;
      source?: string;
      appScope?: string;
      profileId: string;
      ownerConsoleAccess?: boolean;
    }
  ) {
    return this.leadsService.findAll(filters);
  }

  @MessagePattern({ cmd: LeadCommands.COUNT })
  async count(
    @Payload()
    filters?: {
      status?: string;
      source?: string;
      appScope?: string;
      profileId: string;
      ownerConsoleAccess?: boolean;
    }
  ) {
    return this.leadsService.count(filters);
  }

  @MessagePattern({ cmd: LeadCommands.FIND_ONE })
  async findOne(
    @Payload()
    data: {
      id: string;
      profileId: string;
      ownerConsoleAccess?: boolean;
    }
  ) {
    return this.leadsService.findOne(
      data.id,
      data.profileId,
      data.ownerConsoleAccess
    );
  }

  @MessagePattern({ cmd: LeadCommands.CREATE })
  async create(@Payload() data: CreateLeadRequest) {
    return this.leadsService.create(
      data.dto,
      data.context,
      data.ownerNotificationRecipients,
      data.intakeKey
    );
  }

  @MessagePattern({ cmd: LeadCommands.COMMIT_HARDWARE_PROPOSAL })
  async commitHardwareProposal(@Payload() data: CommitHardwareProposalRequest) {
    return this.leadsService.commitHardwareProposal(data);
  }

  @MessagePattern({ cmd: LeadCommands.UPDATE })
  async update(
    @Payload()
    data: {
      id: string;
      dto: UpdateLeadDto;
      profileId: string;
      ownerConsoleAccess?: boolean;
    }
  ) {
    return this.leadsService.update(
      data.id,
      data.dto,
      data.profileId,
      data.ownerConsoleAccess
    );
  }

  @MessagePattern({ cmd: LeadCommands.DELETE })
  async delete(@Payload() data: { id: string; profileId: string }) {
    return this.leadsService.delete(data.id, data.profileId);
  }

  @MessagePattern({ cmd: LeadCommands.GET_STATS })
  async getStats(@Payload() data: { profileId: string }) {
    return this.leadsService.getStats(data.profileId);
  }

  @MessagePattern({ cmd: LeadCommands.SEND_RESPONSE })
  async sendResponse(
    @Payload()
    data: {
      id: string;
      dto: SendLeadResponseDto;
      context: LeadAuthContext;
    }
  ) {
    return this.leadsService.sendResponse(data.id, data.dto, data.context);
  }

  @MessagePattern({ cmd: LeadTopicCommands.FIND_ALL })
  async findAllTopics(@Payload() data: { profileId: string }) {
    return this.leadsService.findAllTopics(data.profileId);
  }

  @MessagePattern({ cmd: LeadTopicCommands.CREATE })
  async createTopic(
    @Payload() data: { dto: CreateLeadTopicDto; context: LeadAuthContext }
  ) {
    const topic = await this.leadsService.createTopic(data.dto, data.context);
    if (!topic.enabled) {
      return topic;
    }

    await this.discoveryService.request(topic.id, data.context.profileId);
    return this.leadsService.findTopicById(topic.id, data.context.profileId);
  }

  @MessagePattern({ cmd: LeadTopicCommands.UPDATE })
  async updateTopic(
    @Payload()
    data: {
      id: string;
      dto: UpdateLeadTopicDto;
      profileId: string;
    }
  ) {
    const existing = await this.leadsService.findTopicById(
      data.id,
      data.profileId
    );
    const topic = await this.leadsService.updateTopic(
      data.id,
      data.dto,
      data.profileId
    );

    if (topic && this.shouldRunDiscovery(existing, topic, data.dto)) {
      await this.discoveryService.request(topic.id, data.profileId);
      return this.leadsService.findTopicById(topic.id, data.profileId);
    }

    return topic;
  }

  @MessagePattern({ cmd: LeadTopicCommands.DELETE })
  async deleteTopic(@Payload() data: { id: string; profileId: string }) {
    return this.leadsService.deleteTopic(data.id, data.profileId);
  }

  @MessagePattern({ cmd: LeadTopicCommands.RUN_DISCOVERY })
  async runTopicDiscovery(
    @Payload() data: RunLeadTopicDiscoveryDto & { profileId: string }
  ): Promise<LeadTopicDiscoveryResultDto | null> {
    return this.discoveryService.request(data.topicId, data.profileId);
  }

  @MessagePattern({ cmd: LeadTopicCommands.GET_DISCOVERY_STATUS })
  async getTopicDiscoveryStatus(
    @Payload() data: RunLeadTopicDiscoveryDto & { profileId: string }
  ): Promise<LeadTopicDiscoveryResultDto | null> {
    return this.discoveryService.getStatus(data.topicId, data.profileId);
  }

  @MessagePattern({ cmd: LeadFlagCommands.FIND_BY_LEAD })
  async findFlagsByLead(
    @Payload() data: { leadId: string; profileId: string }
  ) {
    return this.leadsService.findFlagsByLead(data.leadId, data.profileId);
  }

  @MessagePattern({ cmd: LeadFlagCommands.CREATE })
  async createFlag(
    @Payload()
    data: {
      leadId: string;
      dto: CreateLeadFlagDto;
      context: LeadAuthContext;
    }
  ) {
    return this.leadsService.createFlag(data.leadId, data.dto, data.context);
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.EXPORT_DATA })
  exportData(@Payload() context: LeadAuthContext) {
    return this.leadsService.manageOpportunityData(context, 'export');
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.RETAIN_DATA })
  retainData(
    @Payload() data: { context: LeadAuthContext; action: 'trim' | 'erase' }
  ) {
    return this.leadsService.manageOpportunityData(data.context, data.action);
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.ANALYZE })
  async analyzeOnboarding(@Payload() profile: UserOnboardingProfile) {
    const topics = await this.onboardingAnalysisService.analyzeProfile(profile);
    return { topics };
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.ANALYZE_MAD_LIB })
  async analyzeMadLib(
    @Payload() data: MadLibAnalysisRequest
  ): Promise<MadLibAnalysisResult> {
    return this.onboardingAnalysisService.analyzeMadLib(data);
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.PARSE_RESUME })
  async parseResume(@Payload() data: ResumeParseRequest) {
    return this.onboardingAnalysisService.parseResume(data);
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.AUTOCOMPLETE_LOCATIONS })
  async autocompleteLocations(
    @Payload() data: { query?: string }
  ): Promise<LocationAutocompleteSuggestion[]> {
    return this.googleMapsLocationAutocompleteService.searchCities(
      data.query || ''
    );
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.LOOKUP_ATS_COMPANY })
  async lookupAtsCompany(@Payload() data: { companyName?: string }) {
    // Returns only boards that actually answered, so the UI never offers the
    // user a token that would 404 on every discovery run.
    return this.atsCompanyLookupService.lookup(data.companyName || '');
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.SUGGEST_ATS_COMPANIES })
  async suggestAtsCompanies(@Payload() data: { context: LeadAuthContext }) {
    return this.atsCompanySuggestionService.suggest(data.context.profileId);
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.ADVANCE_DISC })
  async advanceDiscInterview(
    @Payload() data: DiscInterviewRequest & { context?: LeadAuthContext }
  ) {
    // A returning user should not be asked what they were asked last time.
    const previouslyAsked = data.context?.profileId
      ? await this.leadQualificationService.getPreviouslyAskedQuestions(
          data.context.profileId
        )
      : [];

    return this.onboardingAnalysisService.advanceDiscInterview(
      data,
      previouslyAsked
    );
  }

  @MessagePattern({ cmd: LeadOnboardingCommands.CONFIRM })
  async confirmOnboarding(
    @Payload()
    data: {
      profile?: UserOnboardingProfile;
      topics: CreateLeadTopicDto[];
      context: LeadAuthContext;
      discTranscript?: DiscInterviewTurn[];
    }
  ) {
    const createdTopics = [];
    if (data.profile) {
      await this.leadsService.saveOnboardingProfile(
        data.profile,
        data.context,
        data.discTranscript || []
      );
    }
    for (const topicDto of data.topics) {
      const topic = await this.leadsService.createTopic(topicDto, data.context);
      if (topic.enabled) {
        await this.discoveryService.request(topic.id, data.context.profileId);
      }
      createdTopics.push(topic);
    }
    if (data.profile) {
      await this.leadQualificationService.requalifyAllLeads(
        data.context.profileId
      );
    }
    return { topics: createdTopics };
  }

  @MessagePattern({ cmd: LeadApplicationCommands.GENERATE })
  async generateApplication(
    @Payload() data: { leadId: string; context: LeadAuthContext }
  ) {
    return this.applicationService.generate(data.leadId, data.context);
  }

  @MessagePattern({ cmd: LeadApplicationCommands.FIND_LATEST })
  async findLatestApplication(
    @Payload() data: { leadId: string; context: LeadAuthContext }
  ) {
    return this.applicationService.findLatest(
      data.leadId,
      data.context.profileId
    );
  }

  @MessagePattern({ cmd: LeadApplicationCommands.FIND_HISTORY })
  async findApplicationHistory(
    @Payload() data: { leadId: string; context: LeadAuthContext }
  ) {
    return this.applicationService.findHistory(
      data.leadId,
      data.context.profileId
    );
  }

  @MessagePattern({ cmd: LeadApplicationCommands.EXPORT })
  async exportApplication(
    @Payload()
    data: {
      leadId: string;
      kind: ApplicationDocumentKind;
      format: ApplicationExportFormat;
      candidateName?: string;
      context: LeadAuthContext;
    }
  ) {
    const application = await this.applicationService.findLatest(
      data.leadId,
      data.context.profileId
    );
    if (!application) {
      return null;
    }

    const exported = this.documentExportService.export(
      application,
      data.kind,
      data.format,
      data.candidateName || 'application'
    );

    // Transported base64 because the microservice channel carries JSON.
    return {
      filename: exported.filename,
      contentType: exported.contentType,
      contentBase64: exported.buffer.toString('base64'),
    };
  }

  @MessagePattern({ cmd: LeadAnalysisCommands.RUN })
  async analyzeLead(
    @Payload() data: { leadId: string; topicId: string; profileId: string }
  ) {
    const lead = await this.leadsService.findOne(data.leadId, data.profileId);
    const topic = await this.leadsService.findTopicById(
      data.topicId,
      data['profileId']
    );
    if (!lead || !topic) {
      return null;
    }
    return this.leadQualificationService.analyzeAndSave(lead, topic);
  }

  private shouldRunDiscovery(
    existing: {
      enabled: boolean;
      name: string;
      description: string;
      keywords: string[];
      excludedTerms?: string[];
      discoveryIntent?: string;
      sources: string[];
      googleMapsCities?: string[] | null;
      googleMapsTypes?: string[] | null;
      googleMapsLocation?: string | null;
      googleMapsRadiusMiles?: number | null;
    } | null,
    updated: {
      enabled: boolean;
      name: string;
      description: string;
      keywords: string[];
      excludedTerms?: string[];
      discoveryIntent?: string;
      sources: string[];
      googleMapsCities?: string[] | null;
      googleMapsTypes?: string[] | null;
      googleMapsLocation?: string | null;
      googleMapsRadiusMiles?: number | null;
    },
    dto: UpdateLeadTopicDto
  ): boolean {
    if (!updated.enabled) {
      return false;
    }

    if (!existing) {
      return true;
    }

    if (!existing.enabled && updated.enabled) {
      return true;
    }

    if (dto.name !== undefined && existing.name !== updated.name) {
      return true;
    }

    if (
      dto.description !== undefined &&
      (existing.description || '') !== (updated.description || '')
    ) {
      return true;
    }

    if (dto.keywords !== undefined) {
      return !this.areKeywordSetsEqual(existing.keywords, updated.keywords);
    }

    if (dto.excludedTerms !== undefined) {
      return !this.areKeywordSetsEqual(
        existing.excludedTerms || [],
        updated.excludedTerms || []
      );
    }

    if (
      dto.discoveryIntent !== undefined &&
      (existing.discoveryIntent || '') !== (updated.discoveryIntent || '')
    ) {
      return true;
    }

    if (dto.sources !== undefined) {
      return !this.areKeywordSetsEqual(existing.sources, updated.sources);
    }

    if (
      updated.sources.includes(LeadDiscoverySource.GOOGLE_MAPS) &&
      dto.googleMapsCities !== undefined
    ) {
      return !this.areKeywordSetsEqual(
        existing.googleMapsCities || [],
        updated.googleMapsCities || []
      );
    }

    if (
      updated.sources.includes(LeadDiscoverySource.GOOGLE_MAPS) &&
      dto.googleMapsTypes !== undefined
    ) {
      return !this.areKeywordSetsEqual(
        existing.googleMapsTypes || [],
        updated.googleMapsTypes || []
      );
    }

    if (
      updated.sources.includes(LeadDiscoverySource.GOOGLE_MAPS) &&
      dto.googleMapsLocation !== undefined &&
      (existing.googleMapsLocation || '') !== (updated.googleMapsLocation || '')
    ) {
      return true;
    }

    if (
      updated.sources.includes(LeadDiscoverySource.GOOGLE_MAPS) &&
      dto.googleMapsRadiusMiles !== undefined &&
      (existing.googleMapsRadiusMiles || null) !==
        (updated.googleMapsRadiusMiles || null)
    ) {
      return true;
    }

    return false;
  }

  private areKeywordSetsEqual(previous: string[], next: string[]): boolean {
    const previousNormalized = [...(previous || [])]
      .map((keyword) => keyword.trim().toLowerCase())
      .sort();
    const nextNormalized = [...(next || [])]
      .map((keyword) => keyword.trim().toLowerCase())
      .sort();

    if (previousNormalized.length !== nextNormalized.length) {
      return false;
    }

    return previousNormalized.every(
      (keyword, index) => keyword === nextNormalized[index]
    );
  }
}
