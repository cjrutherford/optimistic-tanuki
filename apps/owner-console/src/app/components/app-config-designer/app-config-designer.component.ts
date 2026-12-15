import {
  Component,
  Input,
  Output,
  EventEmitter,
  HostListener,
  OnDestroy,
  OnInit,
  ChangeDetectionStrategy,
  signal,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  TabsComponent,
  IconComponent,
  ButtonComponent,
  CardComponent,
} from '@optimistic-tanuki/common-ui';
import { ActivatedRoute, Router } from '@angular/router';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import {
  TextInputComponent,
  TextAreaComponent,
  CheckboxComponent,
} from '@optimistic-tanuki/form-ui';
import { ThemeService } from '@optimistic-tanuki/theme-lib';
import {
  APP_CONFIG_LANDING_PAGE_BLOCK_DEFINITIONS,
  AppConfigReleaseRevision,
  AppConfiguration,
  ConfigurablePluginManifest,
  BlockDefinition,
  BlockInstance,
  ConfigDocument,
  Section,
  SectionType,
  HeroSection,
  FeaturesSection,
  ContentSection,
  GridSection,
  CTASection,
  FooterSection,
  appConfigToConfigDocument,
  configDocumentToAppConfig,
  createEditorWorkspace,
  insertBlockInWorkspace,
  moveBlockInWorkspace,
  removeBlockFromWorkspace,
  sectionToBlockInstance,
  selectBlockInWorkspace,
  updateBlockInWorkspace,
} from '@optimistic-tanuki/app-config-models';
import {
  ConfiguratorEditorWorkspaceComponent,
  EditorDesignSystemPanelComponent,
} from '@optimistic-tanuki/configurable-client-ui';
import { AppConfigService } from '../../services/app-config.service';
import { holdConsoleTheme } from '../../services/hold-console-theme';
import {
  BlogCatalog,
  BlogCatalogService,
} from '../../services/blog-catalog.service';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { SectionSelectorComponent } from './section-editors/section-selector.component';
import { SectionEditorComponent } from './section-editors/section-editor.component';

/**
 * App Configuration Designer Component
 *
 * Visual designer interface for creating and editing application configurations.
 * Features drag-and-drop section management, theme customization, and feature toggles.
 */
@Component({
  selector: 'app-config-designer',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TabsComponent,
    IconComponent,
    DragDropModule,
    ButtonComponent,
    CardComponent,
    ConfiguratorEditorWorkspaceComponent,
    EditorDesignSystemPanelComponent,
    TextInputComponent,
    TextAreaComponent,
    CheckboxComponent,
    SectionSelectorComponent,
    SectionEditorComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './app-config-designer.component.html',
  styleUrls: ['./app-config-designer.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
})
export class AppConfigDesignerComponent implements OnInit, OnDestroy {
  @Input() configId?: string;
  @Output() saved = new EventEmitter<AppConfiguration>();
  @Output() cancelled = new EventEmitter<void>();

  workspaceMode: 'guided' | 'studio' = 'studio';
  selectedTab = 'general';

  tabs = [
    { id: 'general', label: 'General' },
    { id: 'sections', label: 'Sections' },
    { id: 'features', label: 'Features' },
    { id: 'theme', label: 'Design' },
  ];

  readonly blockDefinitions = APP_CONFIG_LANDING_PAGE_BLOCK_DEFINITIONS;

  config: Omit<AppConfiguration, 'id'> = {
    name: '',
    description: '',
    domain: '',
    landingPage: {
      sections: [],
      layout: 'single-column',
    },
    routes: [],
    features: {
      social: { enabled: false },
      tasks: { enabled: false },
      blogging: {
        enabled: false,
        allowComments: false,
        moderateComments: false,
      },
      projectPlanning: {
        enabled: false,
        showGantt: false,
        showKanban: false,
        allowRisks: false,
      },
    },
    theme: {
      mode: 'light',
      personalityId: 'professional',
      primaryColor: '#3f51b5',
      secondaryColor: '#ff4081',
      backgroundColor: '#ffffff',
      textColor: '#000000',
      fontFamily: 'Roboto, sans-serif',
      customCss: '',
    },
    active: true,
  };

  isSectionSelectorVisible = false;
  isSectionEditorVisible = false;
  selectedSection: Section | null = null;
  selectedSectionIndex = -1;
  readonly selectedBlockId = signal<string | null>(null);
  readonly workspaceDocument = signal<ConfigDocument>({
    layout: 'single-column',
    blocks: [],
  });
  readonly mobileSheetOpen = signal(false);
  readonly mobileSheetView = signal<'auto' | 'structure' | 'inspector'>('auto');
  statusMessage = '';
  errorMessage = '';
  /** The configuration being edited could not be loaded. */
  loadFailed = false;
  private readonly confirm = inject(OwnerConfirmService);
  reloadLatestAvailable = false;
  releaseNotes = '';
  changeSummary = '';
  blogCatalogs: BlogCatalog[] = [];
  workspaceSlug: string | null = null;
  private cleanSnapshot = '';
  private restoreConsoleTheme?: () => void;
  readonly designerDescription =
    'Build the pages, theme and features for one app. Save a draft as you go, then publish when it is ready.';

  constructor(
    private appConfigService: AppConfigService,
    private route: ActivatedRoute,
    private router: Router,
    private themeService: ThemeService,
    private blogCatalogService: BlogCatalogService
  ) {}

  ngOnInit(): void {
    this.captureCleanSnapshot();
    this.restoreConsoleTheme = holdConsoleTheme(this.themeService);
    this.syncThemePreview();
    this.workspaceSlug =
      this.route.snapshot?.queryParamMap?.get('slug') ?? null;
    if (this.workspaceSlug) {
      this.blogCatalogService.getMyCatalogs(this.workspaceSlug).subscribe({
        next: (catalogs) => (this.blogCatalogs = catalogs),
        error: () => (this.blogCatalogs = []),
      });
    }

    this.route.data.subscribe((data) => {
      const editorMode = data['editorMode'];
      if (editorMode === 'guided' || editorMode === 'studio') {
        this.workspaceMode = editorMode;
      }
    });

    // Check for route parameter first
    this.route.params.subscribe((params) => {
      const id = params['id'];
      if (id) {
        this.configId = id;
        this.loadConfiguration(id);
      } else if (this.configId) {
        // Fallback to input property
        this.loadConfiguration(this.configId);
      }
    });
  }

  chooseWorkspace() {
    this.router.navigate(['/dashboard/business-sites']);
  }

  private returnToList() {
    const path = ['/dashboard/app-config'];
    if (this.workspaceSlug)
      return this.router.navigate(path, {
        queryParams: { slug: this.workspaceSlug },
      });
    return this.router.navigate(path);
  }

  onTabChange(tabId: string): void {
    this.selectedTab = tabId;
  }

  selectedBlogCatalogId(): string | null {
    return (
      this.config.manifest?.capabilities['blogging.posts']?.resourceRef?.id ??
      null
    );
  }

  selectBlogCatalog(catalogId: string | null): void {
    const existingManifest = this.config.manifest;
    const existingCapability = existingManifest?.capabilities['blogging.posts'];
    const capabilities = { ...(existingManifest?.capabilities ?? {}) };

    capabilities['blogging.posts'] = {
      enabled: Boolean(catalogId),
      placement: existingCapability?.placement ?? 'public-content',
      permissions: existingCapability?.permissions ?? ['blog.post.read'],
      deepLink: existingCapability?.deepLink ?? {
        path: '/blog',
        label: 'Blog',
      },
      ...(catalogId
        ? {
            resourceRef: { type: 'blog-catalog', id: catalogId },
            settings: { ...existingCapability?.settings, catalogId },
          }
        : {}),
    };

    this.config = {
      ...this.config,
      features: {
        ...this.config.features,
        blogging: {
          allowComments: this.config.features.blogging?.allowComments ?? false,
          moderateComments:
            this.config.features.blogging?.moderateComments ?? false,
          enabled: Boolean(catalogId),
        },
      },
      manifest: {
        schemaVersion: 1,
        surfaceType: existingManifest?.surfaceType ?? 'business-site',
        capabilities,
      } satisfies ConfigurablePluginManifest,
    };
  }

  setWorkspaceMode(mode: 'guided' | 'studio'): void {
    this.workspaceMode = mode;
  }

  guidedStepIndex(): number {
    return this.tabs.findIndex((tab) => tab.id === this.selectedTab);
  }

  selectGuidedStep(index: number): void {
    const nextTab = this.tabs[index];
    if (nextTab) {
      this.selectedTab = nextTab.id;
    }
  }

  nextGuidedStep(): void {
    this.selectGuidedStep(this.guidedStepIndex() + 1);
  }

  prevGuidedStep(): void {
    this.selectGuidedStep(this.guidedStepIndex() - 1);
  }

  get customCss(): string {
    return this.config.theme?.customCss || '';
  }

  get customFonts(): string {
    return this.config.theme?.fontFamily || '';
  }

  get customText(): string {
    return this.config.theme?.textColor || '';
  }

  updateThemeField<K extends keyof NonNullable<AppConfiguration['theme']>>(
    field: K,
    value: NonNullable<AppConfiguration['theme']>[K]
  ): void {
    this.config = {
      ...this.config,
      theme: {
        ...this.config.theme,
        [field]: value,
      },
    };
    this.syncThemePreview();
  }

  canvasBlocks(): BlockInstance[] {
    return this.workspaceDocument().blocks;
  }

  selectedCanvasBlock(): BlockInstance | null {
    return (
      this.workspaceDocument().blocks.find(
        (block) => block.id === this.selectedBlockId()
      ) ?? null
    );
  }

  selectedBlockDefinition(): BlockDefinition | null {
    const selectedBlock = this.selectedCanvasBlock();
    if (!selectedBlock) {
      return null;
    }

    return this.blockDefinitions[selectedBlock.type as SectionType] ?? null;
  }

  patchSelectedField(fieldKey: string, value: unknown): void {
    this.patchSelectedBlock({
      [fieldKey]: value,
    });
  }

  patchSelectedCollection(
    fieldKey: string,
    items: Array<Record<string, unknown>>
  ): void {
    this.patchSelectedBlock({ [fieldKey]: items });
  }

  blockFallbackTitle(block: BlockInstance, index: number): string {
    const section = this.config.landingPage.sections[index];
    if (!section) {
      return block.type;
    }

    return this.getSectionTitle(section);
  }

  loadConfiguration(id: string): void {
    this.errorMessage = '';
    this.statusMessage = '';
    this.loadFailed = false;
    this.reloadLatestAvailable = false;
    this.appConfigService.getConfiguration(id).subscribe({
      next: (config) => {
        this.loadFailed = false;
        this.config = config;
        this.releaseNotes = config.release?.releaseNotes || '';
        this.changeSummary = config.release?.changeSummary || '';
        this.syncWorkspaceFromConfig();
        this.syncThemePreview();
        this.captureCleanSnapshot();
      },
      error: (err) => {
        this.loadFailed = true;
        this.errorMessage = `Failed to load configuration: ${this.describeError(
          err
        )}`;
      },
    });
  }

  // Section Management
  onSectionDrop(event: CdkDragDrop<Section[]>): void {
    const section = this.config.landingPage?.sections?.[event.previousIndex];
    if (!section) {
      return;
    }

    const workspace = moveBlockInWorkspace(
      this.currentWorkspace(),
      section.id,
      event.currentIndex
    );
    this.commitWorkspace(workspace);
  }

  updateSectionOrders(): void {
    this.syncWorkspaceFromConfig();
  }

  showSectionSelector(): void {
    this.isSectionSelectorVisible = true;
  }

  hideSectionSelector(): void {
    this.isSectionSelectorVisible = false;
  }

  onSectionTypeSelected(sectionType: SectionType): void {
    const newSection = this.createDefaultSection(sectionType);
    const workspace = insertBlockInWorkspace(
      this.currentWorkspace(),
      {},
      sectionToBlockInstance(newSection),
      { renderContext: 'landing-page' }
    );
    this.commitWorkspace(workspace);
    this.hideSectionSelector();
  }

  createDefaultSection(type: SectionType): Section {
    const baseSection = {
      id: `${type}-${Date.now()}`,
      type,
      order: this.config.landingPage?.sections?.length || 0,
      visible: true,
    };

    switch (type) {
      case 'hero':
        return {
          ...baseSection,
          type: 'hero',
          title: 'Welcome',
          subtitle: '',
          backgroundImage: '',
          ctaText: '',
          ctaLink: '',
        } as HeroSection;
      case 'features':
        return {
          ...baseSection,
          type: 'features',
          title: 'Features',
          features: [],
        } as FeaturesSection;
      case 'content':
        return {
          ...baseSection,
          type: 'content',
          title: '',
          content: '',
          imageUrl: '',
          imagePosition: 'left',
        } as ContentSection;
      case 'grid':
        return {
          ...baseSection,
          type: 'grid',
          title: '',
          columns: 3,
          items: [],
        } as GridSection;
      case 'cta':
        return {
          ...baseSection,
          type: 'cta',
          title: 'Call to Action',
          description: '',
          buttonText: 'Get Started',
          buttonLink: '#',
        } as CTASection;
      case 'footer':
        return {
          ...baseSection,
          type: 'footer',
          content: '',
          links: [],
        } as FooterSection;
      default:
        throw new Error(`Unknown section type: ${type}`);
    }
  }

  editSection(section: Section, index: number): void {
    this.selectedSection = { ...section };
    this.selectedSectionIndex = index;
    this.isSectionEditorVisible = true;
  }

  async deleteSection(index: number): Promise<void> {
    if (!this.config.landingPage?.sections) {
      return;
    }
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Delete section',
      body: 'Delete this section from the page? Its content is lost unless you leave without saving.',
      confirmLabel: 'Delete section',
      destructive: true,
    });
    if (!confirmed) return;
    const section = this.config.landingPage.sections[index];
    if (!section) {
      return;
    }

    const workspace = removeBlockFromWorkspace(
      this.currentWorkspace(),
      section.id
    );
    this.commitWorkspace(workspace);
  }

  toggleSectionVisibility(section: Section): void {
    const workspace = updateBlockInWorkspace(
      this.currentWorkspace(),
      section.id,
      {
        enabled: !section.visible,
      }
    );
    this.commitWorkspace(workspace);
  }

  onSectionEditorSave(updatedSection: Section): void {
    const workspace = updateBlockInWorkspace(
      this.currentWorkspace(),
      updatedSection.id,
      sectionToBlockInstance(updatedSection)
    );
    this.commitWorkspace(workspace);
    this.hideSectionEditor();
  }

  hideSectionEditor(): void {
    this.isSectionEditorVisible = false;
    this.selectedSection = null;
    this.selectedSectionIndex = -1;
  }

  getSectionIcon(type: SectionType): string {
    const icons: Record<SectionType, string> = {
      hero: 'landscape',
      features: 'stars',
      content: 'article',
      grid: 'grid_view',
      cta: 'campaign',
      footer: 'footer',
    };
    return icons[type] || 'extension';
  }

  getSectionTitle(section: Section): string {
    switch (section.type) {
      case 'hero':
        return (section as HeroSection).title || 'Hero Section';
      case 'features':
        return (section as FeaturesSection).title || 'Features Section';
      case 'content':
        return (section as ContentSection).title || 'Content Section';
      case 'grid':
        return (section as GridSection).title || 'Grid Section';
      case 'cta':
        return (section as CTASection).title || 'CTA Section';
      case 'footer':
        return 'Footer Section';
      default:
        return 'Section';
    }
  }

  selectCanvasBlock(blockId: string): void {
    const workspace = selectBlockInWorkspace(this.currentWorkspace(), blockId);
    this.commitWorkspace(workspace);
    if (this.isMobileViewport()) {
      this.openMobileSheet('inspector');
    }
  }

  patchSelectedBlock(patch: Record<string, unknown>): void {
    const selectedBlock = this.selectedCanvasBlock();
    if (!selectedBlock) {
      return;
    }

    const workspace = updateBlockInWorkspace(
      this.currentWorkspace(),
      selectedBlock.id,
      { data: patch }
    );
    this.commitWorkspace(workspace);
  }

  moveSelectedBlock(targetIndex: number): void {
    const selectedBlock = this.selectedCanvasBlock();
    if (!selectedBlock) {
      return;
    }

    const workspace = moveBlockInWorkspace(
      this.currentWorkspace(),
      selectedBlock.id,
      targetIndex
    );
    this.commitWorkspace(workspace);
  }

  removeSelectedBlock(): void {
    const selectedBlock = this.selectedCanvasBlock();
    if (!selectedBlock) {
      return;
    }

    const workspace = removeBlockFromWorkspace(
      this.currentWorkspace(),
      selectedBlock.id
    );
    this.commitWorkspace(workspace);
  }

  openMobileSheet(view: 'auto' | 'structure' | 'inspector' = 'auto'): void {
    this.mobileSheetView.set(view);
    this.mobileSheetOpen.set(true);
  }

  closeMobileSheet(): void {
    this.mobileSheetOpen.set(false);
  }

  mobileSheetMode(): 'structure' | 'inspector' {
    if (this.mobileSheetView() === 'structure') {
      return 'structure';
    }

    if (this.mobileSheetView() === 'inspector' && this.selectedCanvasBlock()) {
      return 'inspector';
    }

    return this.selectedCanvasBlock() ? 'inspector' : 'structure';
  }

  mobileSheetTitle(): string {
    return this.mobileSheetMode() === 'inspector'
      ? this.selectedCanvasBlock()?.data['title']?.toString() ||
          'Selected Section'
      : 'Page Structure';
  }

  // Save/Cancel Actions
  onSave(): void {
    this.errorMessage = '';
    this.statusMessage = '';
    this.reloadLatestAvailable = false;
    if (!this.config.name) {
      this.errorMessage = 'Provide a configuration name before saving.';
      return;
    }

    if (this.configId) {
      const expectedRevision = this.requireMutationRevision('save');
      if (expectedRevision === null) {
        return;
      }

      this.appConfigService
        .updateConfiguration(this.configId, {
          ...this.config,
          expectedRevision,
        })
        .subscribe({
          next: (updated) => {
            this.captureCleanSnapshot();
            this.statusMessage =
              'Configuration saved. Returning to the configuration list…';
            this.saved.emit(updated);
            this.returnToList();
          },
          error: (err) => {
            this.setMutationError('save', err);
          },
        });
    } else {
      this.appConfigService.createConfiguration(this.config as any).subscribe({
        next: (created) => {
          this.captureCleanSnapshot();
          this.statusMessage =
            'Configuration created. Returning to the configuration list…';
          this.saved.emit(created);
          this.returnToList();
        },
        error: (err) => {
          this.errorMessage = `Failed to save configuration: ${this.describeError(
            err
          )}`;
        },
      });
    }
  }

  publishConfiguration(): void {
    this.errorMessage = '';
    this.statusMessage = '';
    this.reloadLatestAvailable = false;

    if (!this.configId) {
      this.errorMessage = 'Save the configuration before publishing it.';
      return;
    }

    if (!this.releaseNotes.trim()) {
      this.errorMessage = 'Release notes are required before publishing.';
      return;
    }

    const expectedRevision = this.requireMutationRevision('publish');
    if (expectedRevision === null) {
      return;
    }

    this.appConfigService
      .publishConfiguration(this.configId, {
        expectedRevision,
        releaseNotes: this.releaseNotes.trim(),
        changeSummary: this.changeSummary.trim() || undefined,
      })
      .subscribe({
        next: (published) => {
          this.config = published;
          this.captureCleanSnapshot();
          this.statusMessage =
            'Configuration published. Returning to the configuration list…';
          this.saved.emit(published);
          this.returnToList();
        },
        error: (err) => {
          this.setMutationError('publish', err);
        },
      });
  }

  rollbackConfiguration(version: number): void {
    if (!this.configId) {
      this.errorMessage = 'Save the configuration before rolling it back.';
      return;
    }

    this.errorMessage = '';
    this.statusMessage = '';
    this.reloadLatestAvailable = false;

    const expectedRevision = this.requireMutationRevision('rollback');
    if (expectedRevision === null) {
      return;
    }

    this.appConfigService
      .rollbackConfiguration(this.configId, {
        expectedRevision,
        version,
        releaseNotes: 'Rollback from owner console',
      })
      .subscribe({
        next: (rolledBack) => {
          this.config = rolledBack;
          this.syncWorkspaceFromConfig();
          this.syncThemePreview();
          this.captureCleanSnapshot();
          this.statusMessage =
            'Configuration rolled back to the selected published revision.';
        },
        error: (err) => {
          this.setMutationError('rollback', err);
        },
      });
  }

  async onCancel(): Promise<void> {
    if (await this.canDeactivate()) {
      this.cancelled.emit();
      this.returnToList();
    }
  }

  isDirty(): boolean {
    return this.cleanSnapshot !== JSON.stringify(this.config);
  }

  /**
   * Resolves true when it is safe to leave. Unsaved work asks first, so the
   * route guard holds navigation until the owner answers.
   */
  async canDeactivate(): Promise<boolean> {
    if (!this.isDirty()) return true;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Leave without saving',
      body: 'You have unsaved changes. If you leave now they are lost.',
      confirmLabel: 'Leave without saving',
      destructive: true,
    });
    return confirmed;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.isDirty()) {
      return;
    }

    event.preventDefault();
    event.returnValue = '';
  }

  releaseStatusLabel(): string {
    const status = this.config.release?.status;
    if (status === 'published') {
      return 'Published';
    }
    if (status === 'changes-pending') {
      return 'Changes Pending';
    }
    return 'Draft';
  }

  releaseHistory(): AppConfigReleaseRevision[] {
    return [...(this.config.release?.history ?? [])].sort(
      (left, right) => right.version - left.version
    );
  }

  previewUrl(): string | null {
    return this.config.release?.previewUrl || null;
  }

  reloadLatestConfiguration(): void {
    if (this.configId) {
      this.loadConfiguration(this.configId);
    }
  }

  private currentWorkspace() {
    let workspace = createEditorWorkspace(
      this.workspaceDocument(),
      this.workspaceMode
    );

    if (this.selectedBlockId()) {
      workspace = selectBlockInWorkspace(workspace, this.selectedBlockId());
    }

    return workspace;
  }

  private captureCleanSnapshot(): void {
    this.cleanSnapshot = JSON.stringify(this.config);
  }

  private commitWorkspace(
    workspace: ReturnType<typeof createEditorWorkspace>
  ): void {
    this.applyWorkspaceDocument(workspace.document);
    this.selectedBlockId.set(workspace.selectedBlockId);
  }

  private syncWorkspaceFromConfig(): void {
    const document = appConfigToConfigDocument(this.asAppConfiguration());
    this.workspaceDocument.set(document);
    if (
      this.selectedBlockId() &&
      !document.blocks.some((block) => block.id === this.selectedBlockId())
    ) {
      this.selectedBlockId.set(null);
      this.mobileSheetView.set('structure');
    }
  }

  private applyWorkspaceDocument(document: ConfigDocument): void {
    const next = configDocumentToAppConfig(document, this.asAppConfiguration());
    this.config = {
      name: next.name,
      description: next.description,
      domain: next.domain,
      landingPage: next.landingPage,
      routes: next.routes,
      features: next.features,
      theme: next.theme,
      manifest: next.manifest,
      active: next.active,
      revision: this.config.revision,
      release: next.release,
      createdAt: next.createdAt,
      updatedAt: next.updatedAt,
    };
    this.workspaceDocument.set(appConfigToConfigDocument(next));
    this.syncThemePreview();
  }

  asAppConfiguration(): AppConfiguration {
    return {
      id: this.configId ?? 'draft-config',
      ...this.config,
    };
  }

  ngOnDestroy(): void {
    // The config's theme is previewed on the whole console; put the owner's
    // own theme back.
    this.restoreConsoleTheme?.();
  }

  private syncThemePreview(): void {
    const theme = this.config.theme;
    if (!theme) {
      return;
    }

    this.themeService.setPrimaryColor(theme.primaryColor || '#3f51b5');
    this.themeService.setTheme(theme.mode || 'light');
    void this.themeService.setPersonality(
      theme.personalityId || 'professional'
    );
  }

  isMobileViewport(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 768px)').matches
    );
  }

  private describeError(err: unknown): string {
    if (err instanceof Error && err.message) {
      return err.message;
    }

    if (
      typeof err === 'object' &&
      err !== null &&
      'message' in err &&
      typeof err.message === 'string'
    ) {
      return err.message;
    }

    if (
      typeof err === 'object' &&
      err !== null &&
      'statusText' in err &&
      typeof err.statusText === 'string'
    ) {
      return err.statusText;
    }

    return 'Unknown error';
  }

  private setMutationError(
    action: 'save' | 'publish' | 'rollback',
    err: unknown
  ): void {
    if (this.isConflictError(err)) {
      this.reloadLatestAvailable = true;
      this.errorMessage =
        'This configuration changed elsewhere. Your local draft is preserved; reload the latest configuration before trying again.';
      return;
    }

    this.errorMessage = `Failed to ${action} configuration: ${this.describeError(
      err
    )}`;
  }

  private requireMutationRevision(
    action: 'save' | 'publish' | 'rollback'
  ): number | null {
    const revision = this.config.revision;
    if (
      typeof revision === 'number' &&
      Number.isInteger(revision) &&
      revision >= 0
    ) {
      return revision;
    }

    this.reloadLatestAvailable = true;
    this.errorMessage = `Cannot ${action} configuration: a valid nonnegative integer revision is required. Reload the latest configuration before trying again.`;
    return null;
  }

  private isConflictError(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      err.status === 409
    );
  }
}
