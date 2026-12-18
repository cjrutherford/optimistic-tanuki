export * from './lib/libs/constants.module';
export { default as AuthCommands } from './lib/libs/authentication';
export type {
  AccountProfileOwnershipRequest,
  AccountProfileOwnershipResult,
} from './lib/libs/profile';
export {
  ProfileCommands,
  PROFILE_ACCOUNT_EXPORT_CAPTURE_SOURCES,
  GoalCommands,
  TimelineCommands,
} from './lib/libs/profile';
export {
  PostCommands,
  CommentCommands,
  AttachmentCommands,
  VoteCommands,
  ReactionCommands,
  LinkCommands,
  FollowCommands,
  SocialComponentCommands,
  SocialCommands,
  SOCIAL_ACCOUNT_EXPORT_CAPTURE_SOURCES,
  SocialRealtimeCommands,
  CommunityCommands,
  NotificationCommands,
  SearchCommands,
  PrivacyCommands,
  ActivityCommands,
  SavedItemCommands,
  PresenceCommands,
  ProfileAnalyticsCommands,
  PollCommands,
  PostShareCommands,
  EventCommands as SocialEventCommands,
  ScheduledPostCommands,
} from './lib/libs/social';

export { TasksCommands, TimersCommands, NotesCommands } from './lib/libs/tasks';
export { ServiceTokens } from './lib/libs/service.tokens';
export {
  StatocystCommands,
  STATOCYST_APP_SCOPE,
  STATOCYST_SETTINGS_MAX_BYTES,
} from './lib/libs/statocyst';
export { SanctuarySyncCommands } from './lib/libs/sanctuary-sync';
export type {
  SanctuaryCompanionSnapshot,
  SanctuarySnapshot,
  SanctuarySyncActor,
  SanctuarySyncResult,
  SanctuarySyncWrite,
} from './lib/libs/sanctuary-sync';
export {
  GatewayComposition,
  GATEWAY_SERVICE_IDS,
  ComposableEntry,
  normalizeGatewayComposition,
  loadGatewayCompositionFromFile,
  isServiceEnabled,
  filterEnabledEntries,
  DisabledClientProxy,
} from './lib/libs/service-composition';
export {
  AssetCommands,
  ASSETS_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/asset';
export { GuardianContentCommands } from './lib/libs/guardian-content';
export {
  ProjectCommands,
  ProjectInviteCommands,
  ProjectMemberCommands,
  ProjectJournalCommands,
  RiskCommands,
  TaskCommands,
  ChangeCommands,
  TaskTimeEntryCommands,
  TaskTagCommands,
  TaskNoteCommands,
  AnalyticsCommands,
  ProjectPlanningCommands,
  PROJECT_PLANNING_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/project';
export {
  default as ChatCommands,
  CHAT_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/chat';
export * from './lib/libs/telos';
export * from './lib/libs/prompt';
export * from './lib/libs/ai-orchestration';
export * from './lib/libs/common';

export {
  BlogCommands,
  BlogComponentCommands,
  ContactCommands,
  EventCommands as BlogEventCommands,
  PostCommands as BlogPostCommands,
  BlogCatalogCommands,
} from './lib/libs/blog';

export {
  PermissionCommands,
  PERMISSIONS_ACCOUNT_EXPORT_CAPTURE_SOURCES,
  RoleCommands,
  AppScopeCommands,
  ALL_APP_SCOPES,
  AppScopeName,
  WORKSPACE_OWNER_PERMISSION_CONTRACTS,
  WorkspaceOwnerAppScope,
  WorkspaceOwnerPermissionContract,
  getWorkspaceOwnerPermissionContract,
} from './lib/libs/permissions';

export {
  ProductCommands,
  SubscriptionCommands,
  DonationCommands,
  OrderCommands,
  PaymentCommands,
  CatalogCommands,
} from './lib/libs/store';

export {
  AppConfigCommands,
  APP_CONFIGURATOR_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/app-config';
export { TrainerConfigCommands } from './lib/libs/trainer';
export {
  WorkspaceCommands,
  WORKSPACE_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/workspace';
export { HardwareCommands } from './lib/libs/system-configurator';
export {
  AppointmentCommands,
  AvailabilityCommands,
  ResourceCommands,
} from './lib/libs/appointments';

export {
  TopicCommands,
  ThreadCommands,
  ForumPostCommands,
  ForumModerationCommands,
  ForumLinkCommands,
  ForumCommands,
  FORUM_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/forum';

export {
  VideoCommands,
  VIDEOS_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/videos';

export { WellnessCommands } from './lib/libs/wellness';

export { WellnessAiCommands } from './lib/libs/ai-orchestration';

export {
  ClassifiedCommands,
  CLASSIFIEDS_ACCOUNT_EXPORT_CAPTURE_SOURCES,
} from './lib/libs/classifieds';
export { BillingCommands } from './lib/libs/billing';
export { PAYMENTS_ACCOUNT_EXPORT_CAPTURE_SOURCES } from './lib/libs/payments';
export { DIRECTORY_ACCOUNT_EXPORT_CAPTURE_SOURCES } from './lib/libs/directory';

export {
  PLATFORM_FEE_PERCENTAGE,
  LEMON_SQUEEZY_FEE_PERCENTAGE,
  LEMON_SQUEEZY_FLAT_FEE,
  TOTAL_FEE_PERCENTAGE,
} from './lib/libs/payment-fees';

export {
  BUSINESS_PLACEMENTS,
  getPlacementForTier,
  getDefaultPlacementForTier,
  type BusinessPlacement,
  type FeaturedSpotType,
} from './lib/libs/business-placement';

export {
  BUSINESS_TIER_FEATURES,
  getTierFromPrice,
  type BusinessTierFeature,
  type BusinessTierType,
} from './lib/libs/business-tiers';

export {
  LeadCommands,
  LeadTopicCommands,
  LeadFlagCommands,
  LeadOnboardingCommands,
  LeadAnalysisCommands,
  LeadApplicationCommands,
} from './lib/libs/leads/lead-commands';
export {
  AccountCommands,
  TransactionCommands,
  InventoryItemCommands,
  BudgetCommands,
  RecurringItemCommands,
  FinanceSummaryCommands,
  FinanceTenantCommands,
  FinanceBankingCommands,
  FinancialUtilitiesCommands,
} from './lib/libs/finance';

export {
  FinCommanderPlanCommands,
  FinCommanderGoalCommands,
  FinCommanderScenarioCommands,
  FinCommanderProjectionCommands,
  FinCommanderPlanDto,
  CreateFinCommanderPlanDto,
  UpdateFinCommanderPlanDto,
  FinCommanderGoalDto,
  FinCommanderGoalFundingDirective,
  FinCommanderFundingDirectivePreview,
  FinCommanderFundingDirectiveDto,
  FinCommanderCashFlowEvent,
  FinCommanderCashFlowProjection,
  CreateFinCommanderGoalDto,
  UpdateFinCommanderGoalDto,
  FinCommanderScenarioAssumptionDto,
  FinCommanderScenarioDto,
  CreateFinCommanderScenarioDto,
  UpdateFinCommanderScenarioDto,
} from './lib/libs/fin-commander';

export { LearningCommands } from './lib/libs/learning';
export * from './lib/libs/flow';
export * from './lib/libs/vault';
export * from './lib/libs/nexus';
export * from './lib/libs/civic';
export * from './lib/libs/civic-briefing';
export * from './lib/libs/statocyst-oauth';
export * from './lib/libs/sanctuary-oauth';
export * from './lib/libs/identity-oauth';

/** Stable OAuth audience and profile scope, independent of the public brand. */
export const RETUMBL_OAUTH_CLIENT_ID = 'retumbl';

export const TUNER_DAEMON_OAUTH_CLIENT_ID = 'tuner-daemon';
export interface TunerInstallation {
  version?: string;
  serverId: string;
  origin: string;
  name: string;
  owner: string;
}

export const TunerCommands = {
  manage: 'Tuner:Manage',
  sync: 'Tuner:Sync',
  social: 'Tuner:Social',
  room: 'Tuner:Room',
} as const;
