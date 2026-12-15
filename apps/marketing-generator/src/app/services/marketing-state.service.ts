import { palettes } from './campaign-palette';
import {
  conceptsSchema,
  projectFile,
  requestSchema,
  workspaceSchema,
} from './project-file';
import {
  Injectable,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  BrandProfile,
  CampaignConcept,
  GenerationRequest,
  MarketingWorkspace,
  MarketingWorkspaceStatus,
  MarketingWorkspaceVersion,
} from '../types';

const DEFAULT_BRAND: BrandProfile = {
  businessName: '',
  tagline: '',
  primaryColor: palettes[0].primaryColor,
  secondaryColor: palettes[0].secondaryColor,
  accentColor: palettes[0].accentColor,
  visualStyle: '',
  logoUrl: '',
};

export const DEFAULT_REQUEST: GenerationRequest = {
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
  includeAiPolish: false,
  deliverables: [{ type: 'flyer', formatId: 'flyer-letter', quantity: 1 }],
  brand: DEFAULT_BRAND,
  visualDirection: '',
  generateImages: true,
};

@Injectable({
  providedIn: 'root',
})
export class MarketingStateService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly requestKey = 'signal-foundry-request';
  private readonly conceptsKey = 'signal-foundry-concepts';
  private readonly workspacesKey = 'signal-foundry-workspaces';
  private readonly currentWorkspaceKey = 'signal-foundry-current-workspace';
  private readonly lastSavedAtKey = 'signal-foundry-last-saved-at';

  readonly storageWarning = signal('');
  private protectOriginal = false;
  readonly request = signal<GenerationRequest>(this.readRequest());
  readonly concepts = signal<CampaignConcept[]>(this.readConcepts());
  readonly workspaces = signal<MarketingWorkspace[]>(this.readWorkspaces());
  readonly currentWorkspaceId = signal<string>(this.readCurrentWorkspaceId());
  readonly lastSavedAt = signal<string>(this.readLastSavedAt());
  readonly workspaceStatus = computed<MarketingWorkspaceStatus>(() => {
    const current = this.currentWorkspace();

    return {
      storageLabel: this.isBrowser()
        ? 'Browser storage only'
        : 'Server render preview',
      currentWorkspaceName: current?.name || 'Current Workspace',
      workspaceCount: this.workspaces().length,
      currentVersionCount: current?.versions.length || 0,
      conceptCount: current?.concepts.length ?? this.concepts().length,
      lastSavedAt: this.lastSavedAt(),
    };
  });

  constructor() {
    if (this.workspaces().length === 0) {
      const workspace = this.buildWorkspace(
        'Current Workspace',
        this.request(),
        this.concepts(),
        this.concepts()[0]?.id ?? ''
      );

      this.workspaces.set([workspace]);
      this.currentWorkspaceId.set(workspace.id);
      this.persist(this.workspacesKey, this.workspaces());
      this.persist(this.currentWorkspaceKey, workspace.id);
      return;
    }

    const current = this.currentWorkspace();
    if (current) {
      this.request.set(current.request);
      this.concepts.set(current.concepts);
    } else {
      this.selectWorkspace(this.workspaces()[0]!.id);
    }
  }

  setRequest(request: GenerationRequest): void {
    this.request.set(request);
    this.syncCurrentWorkspace({ request });
  }

  patchRequest(patch: Partial<GenerationRequest>): void {
    this.setRequest({
      ...this.request(),
      ...patch,
      customApp: {
        ...this.request().customApp,
        ...(patch.customApp || {}),
      },
      brand: {
        ...this.request().brand,
        ...(patch.brand || {}),
      },
      deliverables: patch.deliverables || this.request().deliverables,
    });
  }

  setConcepts(concepts: CampaignConcept[]): void {
    this.concepts.set(concepts);
    this.syncCurrentWorkspace({
      concepts,
      selectedConceptId:
        this.currentWorkspace()?.selectedConceptId &&
        concepts.some(
          (concept) => concept.id === this.currentWorkspace()?.selectedConceptId
        )
          ? this.currentWorkspace()!.selectedConceptId
          : concepts[0]?.id ?? '',
    });
  }

  currentWorkspace(): MarketingWorkspace | null {
    return (
      this.workspaces().find(
        (workspace) => workspace.id === this.currentWorkspaceId()
      ) || null
    );
  }

  createWorkspace(
    name: string,
    request = this.request(),
    concepts = this.concepts()
  ): void {
    const workspace = this.buildWorkspace(
      name,
      request,
      concepts,
      concepts[0]?.id ?? ''
    );
    this.workspaces.set([...this.workspaces(), workspace]);
    this.persist(this.workspacesKey, this.workspaces());
    this.selectWorkspace(workspace.id);
  }

  renameCurrentWorkspace(name: string): void {
    const current = this.currentWorkspace();
    if (!current) {
      this.createWorkspace(name);
      return;
    }

    this.replaceWorkspace({
      ...current,
      name,
      updatedAt: new Date().toISOString(),
    });
  }

  duplicateCurrentWorkspace(): void {
    const current = this.currentWorkspace();
    if (!current) {
      this.createWorkspace('Workspace Copy');
      return;
    }

    const duplicate: MarketingWorkspace = {
      ...current,
      id: this.newWorkspaceId(),
      name: `${current.name} Copy`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      versions: current.versions.map((version) => ({
        ...version,
        id: this.newVersionId(),
      })),
    };

    this.workspaces.set([...this.workspaces(), duplicate]);
    this.persist(this.workspacesKey, this.workspaces());
  }

  selectWorkspace(id: string): void {
    const workspace = this.workspaces().find((item) => item.id === id);
    if (!workspace) {
      return;
    }

    this.currentWorkspaceId.set(id);
    this.request.set(workspace.request);
    this.concepts.set(workspace.concepts);
    this.persist(this.currentWorkspaceKey, id);
  }

  setSelectedConceptId(conceptId: string): void {
    const current = this.currentWorkspace();
    if (!current) {
      return;
    }

    this.replaceWorkspace({
      ...current,
      selectedConceptId: conceptId,
      updatedAt: new Date().toISOString(),
    });
  }

  saveWorkspaceVersion(name?: string): void {
    const current = this.currentWorkspace();
    if (!current) {
      return;
    }

    const snapshot = this.buildVersion(
      name || `Version ${current.versions.length + 1}`,
      current.request,
      current.concepts,
      current.selectedConceptId,
      current.decisionSummary
    );

    this.replaceWorkspace({
      ...current,
      updatedAt: new Date().toISOString(),
      versions: [...current.versions, snapshot],
    });
  }

  restoreWorkspaceVersion(versionId: string): void {
    const current = this.currentWorkspace();
    const version = current?.versions.find((item) => item.id === versionId);
    if (!current || !version) {
      return;
    }

    const restored: MarketingWorkspace = {
      ...current,
      request: version.request,
      concepts: version.concepts,
      selectedConceptId: version.selectedConceptId,
      decisionSummary: version.decisionSummary,
      updatedAt: new Date().toISOString(),
    };

    this.request.set(version.request);
    this.concepts.set(version.concepts);
    this.replaceWorkspace(restored);
  }

  setDecisionSummary(summary: string): void {
    const current = this.currentWorkspace();
    if (!current) {
      return;
    }

    this.replaceWorkspace({
      ...current,
      decisionSummary: summary,
      updatedAt: new Date().toISOString(),
    });
  }

  exportProject(): string {
    return JSON.stringify({
      format: 'signal-foundry',
      version: 1,
      workspace: this.currentWorkspace(),
    });
  }

  importProject(source: string): string {
    const { workspace } = projectFile.parse(JSON.parse(source));
    const copy = this.hydrateWorkspace({
      ...workspace,
      id: this.newWorkspaceId(),
      name: workspace.name + ' (imported)',
    });
    this.workspaces.set([...this.workspaces(), copy]);
    this.persist(this.workspacesKey, this.workspaces());
    this.selectWorkspace(copy.id);
    return copy.id;
  }

  private readRequest(): GenerationRequest {
    const stored = this.read(this.requestKey);
    if (stored == null) return DEFAULT_REQUEST;
    const parsed = requestSchema.safeParse(stored);
    if (!parsed.success) this.recoveryWarning();
    return parsed.success ? parsed.data : DEFAULT_REQUEST;
  }

  private readConcepts(): CampaignConcept[] {
    const parsed = conceptsSchema.safeParse(this.read(this.conceptsKey) ?? []);
    if (!parsed.success) this.recoveryWarning();
    return parsed.success ? parsed.data : [];
  }

  private readWorkspaces(): MarketingWorkspace[] {
    const raw = this.read(this.workspacesKey);
    if (raw === undefined) return [];
    const recovered: MarketingWorkspace[] = [];
    if (Array.isArray(raw)) {
      for (const item of raw) {
        const parsed = workspaceSchema.safeParse(item);
        if (parsed.success) recovered.push(this.hydrateWorkspace(parsed.data));
        else this.recoveryWarning(true);
      }
    } else this.recoveryWarning(true);
    return recovered;
  }

  private readCurrentWorkspaceId(): string {
    const value = this.read(this.currentWorkspaceKey);
    return typeof value === 'string' ? value : '';
  }

  private syncCurrentWorkspace(
    patch: Partial<
      Pick<MarketingWorkspace, 'request' | 'concepts' | 'selectedConceptId'>
    >
  ): void {
    const current = this.currentWorkspace();
    if (!current) {
      return;
    }

    this.replaceWorkspace({
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  private replaceWorkspace(next: MarketingWorkspace): void {
    this.workspaces.set(
      this.workspaces().map((workspace) =>
        workspace.id === next.id ? next : workspace
      )
    );
    this.persist(this.workspacesKey, this.workspaces());
    this.persist(this.currentWorkspaceKey, next.id);
  }

  private newWorkspaceId(): string {
    return this.newId('workspace');
  }

  private newVersionId(): string {
    return this.newId('version');
  }

  private buildWorkspace(
    name: string,
    request: GenerationRequest,
    concepts: CampaignConcept[],
    selectedConceptId: string
  ): MarketingWorkspace {
    const createdAt = new Date().toISOString();
    return {
      id: this.newWorkspaceId(),
      name,
      createdAt,
      updatedAt: createdAt,
      request,
      concepts,
      selectedConceptId,
      versions: [
        this.buildVersion(
          'Initial version',
          request,
          concepts,
          selectedConceptId
        ),
      ],
    };
  }

  private buildVersion(
    name: string,
    request: GenerationRequest,
    concepts: CampaignConcept[],
    selectedConceptId: string,
    decisionSummary?: string
  ): MarketingWorkspaceVersion {
    return {
      id: this.newVersionId(),
      name,
      createdAt: new Date().toISOString(),
      request: JSON.parse(JSON.stringify(request)) as GenerationRequest,
      concepts: JSON.parse(JSON.stringify(concepts)) as CampaignConcept[],
      selectedConceptId,
      decisionSummary,
    };
  }

  private hydrateWorkspace(workspace: MarketingWorkspace): MarketingWorkspace {
    if (workspace.versions?.length) {
      return workspace;
    }

    return {
      ...workspace,
      versions: [
        this.buildVersion(
          'Imported version',
          workspace.request,
          workspace.concepts,
          workspace.selectedConceptId,
          workspace.decisionSummary
        ),
      ],
    };
  }

  private recoveryWarning(protect = false): void {
    this.protectOriginal ||= protect;
    this.storageWarning.set(
      this.protectOriginal
        ? 'Some project data is unreadable. Original storage preserved. Changes are in memory only. Download a backup before leaving.'
        : 'Some saved data was unreadable. Check the recovered offer and download a backup.'
    );
  }

  private read(key: string): unknown {
    if (!this.isBrowser()) return undefined;
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return undefined;
      try {
        return JSON.parse(raw);
      } catch {
        if (key === this.currentWorkspaceKey || key === this.lastSavedAtKey)
          return raw;
        this.recoveryWarning(key === this.workspacesKey);
      }
    } catch {
      this.unsaved();
    }
    return undefined;
  }

  private unsaved(): void {
    this.storageWarning.set(
      'Browser storage is blocked or full. Changes may be unsaved. Download a backup before leaving.'
    );
  }

  private persist(key: string, value: unknown): void {
    if (!this.isBrowser() || this.protectOriginal) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (key === this.workspacesKey) {
        const savedAt = new Date().toISOString();
        localStorage.setItem(this.lastSavedAtKey, JSON.stringify(savedAt));
        this.lastSavedAt.set(savedAt);
      }
    } catch {
      this.unsaved();
    }
  }

  private newId(prefix: string): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    return uuid
      ? `${prefix}-${uuid}`
      : `${prefix}-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 10)}`;
  }

  private isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private readLastSavedAt(): string {
    const value = this.read(this.lastSavedAtKey);
    return typeof value === 'string' ? value : '';
  }
}
