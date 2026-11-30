import {
  Component,
  computed,
  inject,
  signal,
  OnInit,
  OnDestroy,
  NgZone,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Meta, Title } from '@angular/platform-browser';
import { PLATFORM_ID } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subject, firstValueFrom } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  CommunityService,
  City,
  DirectoryBoundary,
  LocalDirectoryListing,
  LocalCommunity,
  CityPost,
  CommunityManager,
  CommunityElection,
} from '../../services/community.service';
import {
  describeSourceFreshness,
  LocalDirectorySourceFreshness,
} from '../../services/source-freshness';
import {
  describeCoverage,
  LocalDirectoryCoverage,
} from '../../services/coverage';
import { AuthStateService } from '../../services/auth-state.service';
import { MessageService } from '@optimistic-tanuki/message-ui';
import { MapComponent } from '../../components/map/map.component';
import { CityBriefingComponent } from '../../components/city-briefing/city-briefing.component';
import { DonationProgressComponent } from '../../components/donation-progress/donation-progress.component';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  ErrorStateComponent,
  IconComponent,
  ModalComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import {
  PostComponent,
  PostDto,
  PostSaveState,
  ReportDialogComponent,
} from '@optimistic-tanuki/social-ui';
import { OptomisitcTanukiAPIService as ProfileAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { PaymentService, BusinessPage } from '../../services/payment.service';
import {
  API_BASE_URL,
  CreateAssetDto,
  ProfileDto,
} from '@optimistic-tanuki/ui-models';
import {
  ClassifiedListComponent,
  ClassifiedService,
  ClassifiedAdDto,
  ClassifiedFormComponent,
  CreateClassifiedAdDto,
  UpdateClassifiedAdDto,
} from '@optimistic-tanuki/classified-ui';
import { SelectComponent } from '@optimistic-tanuki/form-ui';
import {
  SafetyReportDialogComponent,
  SafetyReportSubmission,
} from '../../components/safety-report-dialog.component';

interface CommunityTreeNode {
  community: LocalCommunity;
  children: CommunityTreeNode[];
  isExpanded: boolean;
}

@Component({
  selector: 'app-city',
  standalone: true,
  imports: [
    CityBriefingComponent,
    RouterLink,
    CommonModule,
    MapComponent,
    DonationProgressComponent,
    FormsModule,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    IconComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    StateMessageComponent,
    ModalComponent,
    PostComponent,
    ReportDialogComponent,
    ClassifiedListComponent,
    ClassifiedFormComponent,
    SelectComponent,
    SafetyReportDialogComponent,
  ],
  templateUrl: './city.component.html',
  styleUrls: ['./city.component.scss'],
})
export class CityComponent implements OnInit, OnDestroy {
  private static readonly fallbackProfileAvatar = 'assets/ts.png';

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private communityService = inject(CommunityService);
  private authState = inject(AuthStateService);
  private messageService = inject(MessageService);
  private paymentService = inject(PaymentService);
  private meta = inject(Meta);
  private title = inject(Title);
  private platformId = inject(PLATFORM_ID);
  private zone = inject(NgZone);
  private boundaryTimer?: ReturnType<typeof setInterval>;
  private boundaryRequest = 0;
  private localDirectoryRequest = 0;
  private destroy$ = new Subject<void>();
  private classifiedService = inject(ClassifiedService);
  private http = inject(HttpClient);
  private profiles = inject(ProfileAPIService);
  private apiBaseUrl = inject(API_BASE_URL);

  city = signal<City | null>(null);
  directoryBoundary = signal<DirectoryBoundary>({ status: 'pending' });
  localDirectoryListings = signal<LocalDirectoryListing[]>([]);
  localDirectoryHasMore = signal(false);
  localDirectorySourceFreshness = signal<LocalDirectorySourceFreshness | null>(
    null
  );
  sourceFreshnessLabel = computed(() =>
    describeSourceFreshness(this.localDirectorySourceFreshness())
  );
  localDirectoryLoading = signal(false);
  localDirectoryFailed = signal(false);
  localDirectoryCoverage = signal<LocalDirectoryCoverage | null>(null);
  coverageView = computed(() =>
    describeCoverage(
      this.localDirectoryCoverage(),
      this.localDirectoryListings().length,
      false
    )
  );
  directoryMapLocations = computed(() =>
    this.localDirectoryListings().flatMap((listing) =>
      listing.coordinates
        ? [
            {
              name: listing.name,
              category: listing.category,
              coordinates: listing.coordinates,
            },
          ]
        : []
    )
  );
  directoryPreview = computed(() => this.localDirectoryListings().slice(0, 3));
  communities = signal<LocalCommunity[]>([]);
  /** Only the user-created sub-communities (interest groups, etc.) */
  interestCommunities = signal<LocalCommunity[]>([]);
  posts = signal<CityPost[]>([]);
  businesses = signal<BusinessPage[]>([]);
  classifieds = signal<ClassifiedAdDto[]>([]);
  classifiedsLoading = signal(false);
  loading = signal(true);
  error = signal<string | null>(null);
  isAuthenticated = signal(false);
  userLocation = signal<{ lat: number; lng: number } | null>(null);
  memberCommunityIds = signal<Set<string>>(new Set());
  expandingInProgress = signal<string | null>(null);

  /** Currently elected manager for the root locality. */
  communityManager = signal<CommunityManager | null>(null);
  /** Active election for the root locality, if any. */
  activeElection = signal<CommunityElection | null>(null);
  votingInProgress = signal(false);

  showCreateCommunityModal = signal(false);
  showCreateBusinessModal = signal(false);
  showElectionModal = signal(false);
  showClassifiedForm = signal(false);
  safetyReport = signal<{
    contentType: 'classified' | 'seller';
    contentId: string;
  } | null>(null);
  reportTargetPostId = signal<string | null>(null);
  postSaveStates = signal<Record<string, PostSaveState>>({});
  creatingCommunity = signal(false);
  creatingBusiness = signal(false);

  canPostClassified = computed(() => {
    const rootId = this.getRootLocalityId();
    return this.isAuthenticated() && !!rootId && this.isMember(rootId);
  });

  discussionPosts = computed(() =>
    this.posts().map((post): PostDto => {
      return {
        id: post.id,
        title: post.title,
        content: post.content,
        userId: post.authorUserId || '',
        profileId: post.authorProfileId || '',
        communityId: post.communityId,
        createdAt: new Date(post.createdAt),
      };
    })
  );

  postProfiles = computed(() =>
    this.posts().reduce<
      Record<string, { id: string; name: string; avatar: string }>
    >((profiles, post) => {
      if (!post.authorProfileId) return profiles;
      profiles[post.authorProfileId] = {
        id: post.authorProfileId,
        name: post.authorName,
        avatar: post.authorAvatar || CityComponent.fallbackProfileAvatar,
      };
      return profiles;
    }, {})
  );

  newCommunityName = '';
  newCommunityDescription = '';
  newCommunityIsPrivate = false;
  newCommunityJoinPolicy: 'public' | 'approval_required' | 'invite_only' =
    'public';
  newCommunityTags = '';
  /** Locality-type options users may choose when creating an interest community. */
  newCommunityType: 'neighborhood' | 'county' | 'region' = 'neighborhood';
  selectedBusinessTier: 'basic' | 'pro' | 'enterprise' = 'basic';
  businessTierOptions = [
    { value: 'basic', label: 'Basic — Free' },
    { value: 'pro', label: 'Pro — $29/month' },
    { value: 'enterprise', label: 'Enterprise — $99/month' },
  ];

  bannerPreview = signal<string | null>(null);
  logoPreview = signal<string | null>(null);
  bannerAssetId = signal<string | null>(null);
  logoAssetId = signal<string | null>(null);
  uploading = signal(false);

  async ngOnInit(): Promise<void> {
    this.authState.isAuthenticated$
      .pipe(takeUntil(this.destroy$))
      .subscribe((auth) => {
        this.isAuthenticated.set(auth);
      });

    if (isPlatformBrowser(this.platformId))
      this.zone.runOutsideAngular(() => {
        this.boundaryTimer = setInterval(
          () =>
            this.zone.run(() => {
              const id = this.city()?.id;
              if (id) void this.refreshDirectoryBoundary(id);
            }),
          60000
        );
      });
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    await this.loadCity(slug);
  }

  ngOnDestroy(): void {
    if (this.boundaryTimer) clearInterval(this.boundaryTimer);
    this.boundaryRequest++;
    this.destroy$.next();
    this.destroy$.complete();
  }

  async refreshDirectoryBoundary(id: string): Promise<void> {
    const generation = ++this.boundaryRequest;
    this.directoryBoundary.set({ status: 'unavailable' });
    let result: DirectoryBoundary;
    try {
      result = await this.communityService.getDirectoryBoundary(id);
    } catch {
      result = { status: 'unavailable' };
    }
    if (generation === this.boundaryRequest && this.city()?.id === id)
      this.directoryBoundary.set(result);
  }

  async loadLocalDirectoryPage(id: string, offset: number): Promise<void> {
    if (this.localDirectoryLoading()) return;

    const request = ++this.localDirectoryRequest;
    this.localDirectoryLoading.set(true);
    this.localDirectoryFailed.set(false);

    try {
      const page = await this.communityService.getLocalDirectoryListings(
        id,
        offset
      );
      if (request === this.localDirectoryRequest && this.city()?.id === id) {
        this.localDirectoryListings.update((previous) =>
          offset === 0 ? page.listings : [...previous, ...page.listings]
        );
        this.localDirectoryHasMore.set(page.hasMore);
        if (page.sourceFreshness || offset === 0) {
          this.localDirectorySourceFreshness.set(page.sourceFreshness ?? null);
        }
        if (page.coverage || offset === 0) {
          this.localDirectoryCoverage.set(page.coverage ?? null);
        }
      }
    } catch {
      // A failed read must not look like an empty town: surface it with a retry.
      if (request === this.localDirectoryRequest && this.city()?.id === id) {
        this.localDirectoryFailed.set(true);
      }
    } finally {
      if (request === this.localDirectoryRequest) {
        this.localDirectoryLoading.set(false);
      }
    }
  }

  retryLocalDirectory(): void {
    const id = this.city()?.id;
    if (id) void this.loadLocalDirectoryPage(id, 0);
  }

  navigateToBusinessDirectory(): void {
    const city = this.city();
    if (city) void this.router.navigate(['/city', city.slug, 'businesses']);
  }

  async loadCity(slug: string): Promise<void> {
    try {
      const cityData = await this.communityService.getCityBySlug(slug);

      if (!cityData) {
        this.error.set('Locality not found');
        this.loading.set(false);
        return;
      }

      this.city.set(cityData);
      void this.refreshDirectoryBoundary(cityData.id);
      this.localDirectoryListings.set([]);
      this.localDirectoryHasMore.set(false);
      this.localDirectorySourceFreshness.set(null);
      this.localDirectoryCoverage.set(null);
      this.localDirectoryFailed.set(false);
      this.localDirectoryRequest++;
      this.localDirectoryLoading.set(false);
      void this.loadLocalDirectoryPage(cityData.id, 0);
      this.updateMetaTags(cityData);

      const communitiesData = await this.communityService.getCommunitiesForCity(
        slug
      );
      this.communities.set(communitiesData);

      // Separate the root locality from user-created interest communities
      const rootLocality = this.getRootLocality(communitiesData);
      const interest = communitiesData.filter((c) => {
        if (rootLocality && c.id === rootLocality.id) return false;
        return true;
      });
      this.interestCommunities.set(interest);

      const postsData = await this.communityService.getPostsForRootCommunity(
        slug
      );
      this.posts.set(postsData);

      // Load manager & election info for the root locality (non-fatal)
      if (rootLocality) {
        try {
          const [manager, election] = await Promise.all([
            this.communityService.getCommunityManager(rootLocality.id),
            this.communityService.getActiveElection(rootLocality.id),
          ]);
          this.communityManager.set(manager);
          this.activeElection.set(election);
        } catch {
          // Non-fatal - manager/election info is optional
        }
      }

      // These optional services load in the browser. They must not hold the
      // initial town response while an unrelated service is unavailable.
      if (isPlatformBrowser(this.platformId)) {
        try {
          const allCommunityIds = communitiesData.map((c) => c.id);
          const businessesData = await this.paymentService.getCityBusinesses(
            cityData.id,
            allCommunityIds
          );
          this.businesses.set(businessesData);
        } catch {
          // Non-fatal - businesses are optional
        }
        if (rootLocality) {
          this.classifiedsLoading.set(true);
          try {
            const classifiedsData =
              await this.classifiedService.findByCommunity(rootLocality.id, {
                pageSize: 12,
              });
            this.classifieds.set(
              await this.enrichClassifiedSellerProfiles(
                classifiedsData.data ?? []
              )
            );
          } catch {
            // Non-fatal - classifieds are optional
          } finally {
            this.classifiedsLoading.set(false);
          }
        }
      }

      if (this.authState.isAuthenticated) {
        await this.loadMembershipStatus(communitiesData);
      }
    } catch {
      this.error.set('Failed to load city data');
    } finally {
      this.loading.set(false);
    }
  }

  private updateMetaTags(city: City): void {
    const fullTitle = `${city.name} - Towne Square`;
    this.title.setTitle(fullTitle);

    this.meta.updateTag({ name: 'description', content: city.description });
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({
      property: 'og:description',
      content: city.description,
    });
    this.meta.updateTag({ property: 'og:type', content: 'website' });

    if (city.imageUrl) {
      this.meta.updateTag({ property: 'og:image', content: city.imageUrl });
    }
  }

  private buildCommunityTree(
    communities: LocalCommunity[]
  ): CommunityTreeNode[] {
    const rootLocality = this.getRootLocality(communities);
    if (!rootLocality) return [];

    const subCommunities = communities.filter((c) => {
      if (c.id === rootLocality.id) return false;
      return c.parentId === rootLocality.id || !c.parentId;
    });

    const rootNode: CommunityTreeNode = {
      community: rootLocality,
      children: subCommunities.map((comm) => ({
        community: comm,
        children: [],
        isExpanded: false,
      })),
      isExpanded: true,
    };

    return [rootNode];
  }

  private async loadMembershipStatus(
    communities: LocalCommunity[]
  ): Promise<void> {
    const memberIds = new Set<string>();
    for (const community of communities) {
      try {
        const isMember = await this.communityService.isMember(community.id);
        if (isMember) {
          memberIds.add(community.id);
        }
      } catch {
        // Non-fatal
      }
    }
    this.memberCommunityIds.set(memberIds);
  }

  toggleExpand(communityId: string): void {
    this.expandingInProgress.set(communityId);
    setTimeout(() => {
      this.expandingInProgress.set(null);
    }, 0);
  }

  isMember(communityId: string): boolean {
    return this.memberCommunityIds().has(communityId);
  }

  promptSignIn(action: string): void {
    this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url, action },
    });
  }

  async joinCommunity(communityId: string): Promise<void> {
    if (!this.isAuthenticated()) {
      this.promptSignIn('join');
      return;
    }
    this.expandingInProgress.set(communityId);
    try {
      const membership = await this.communityService.joinCommunity(communityId);
      if (membership?.status === 'approved') {
        this.memberCommunityIds.update((ids) => {
          const newIds = new Set(ids);
          newIds.add(communityId);
          return newIds;
        });
        this.messageService.addMessage({
          content: 'You have joined the community!',
          type: 'success',
        });
      } else {
        this.messageService.addMessage({
          content: 'Your join request has been submitted for review.',
          type: 'info',
        });
      }
    } catch {
      this.messageService.addMessage({
        content: 'Failed to join the community. Please try again.',
        type: 'error',
      });
    } finally {
      this.expandingInProgress.set(null);
    }
  }

  navigateToCommunity(slug: string): void {
    this.router.navigate(['/c', slug]);
  }

  navigateToCity(slug: string): void {
    this.router.navigate(['/city', slug]);
  }

  navigateToPost(communitySlug: string): void {
    this.router.navigate(['/c', communitySlug]);
  }

  /**
   * Opens the post's community, unless the click came from an interactive
   * control inside the post (edit menu, editor, buttons, links).
   */
  onDiscussionPostClick(event: Event, post: PostDto): void {
    const target = event.target as Element | null;
    if (
      target?.closest?.(
        'button, a, input, textarea, select, [role="menu"], [role="menuitem"], .dropdown, [class*="dropdown"], .edit-form'
      )
    ) {
      return;
    }
    if (this.postSaveStates()[post.id]?.status === 'pending') return;
    const slug = this.posts().find((p) => p.id === post.id)?.communitySlug;
    if (slug) this.navigateToPost(slug);
  }

  getPostSaveState(id: string): PostSaveState {
    return this.postSaveStates()[id] || { status: 'idle', requestId: 0 };
  }

  private setPostSaveState(id: string, state: PostSaveState): void {
    this.postSaveStates.update((states) => ({ ...states, [id]: state }));
  }

  async updateDiscussionPost(
    id: string,
    changes: { title?: string; content?: string }
  ): Promise<void> {
    const previous = this.postSaveStates()[id];
    if (previous?.status === 'pending') return;
    const requestId = (previous?.requestId ?? 0) + 1;
    this.setPostSaveState(id, { status: 'pending', requestId });
    try {
      const updated = await this.communityService.updatePost(id, changes);
      this.posts.update((posts) =>
        posts.map((p) =>
          p.id === id
            ? {
                ...p,
                title: updated?.title ?? p.title,
                content: updated?.content ?? p.content,
              }
            : p
        )
      );
      this.setPostSaveState(id, { status: 'saved', requestId });
    } catch (err) {
      console.error('Failed to update post', err);
      const message =
        'Your post could not be saved. Your draft is still here; try again.';
      this.setPostSaveState(id, { status: 'error', requestId, error: message });
      this.messageService.addMessage({ content: message, type: 'error' });
    }
  }

  navigateToCities(): void {
    this.router.navigate(['/cities']);
  }

  openCreateCommunityModal(): void {
    if (!this.isAuthenticated()) {
      this.promptSignIn('create-community');
      return;
    }
    this.showCreateCommunityModal.set(true);
  }

  async createCommunity(): Promise<void> {
    const cityData = this.city();
    if (!cityData) return;

    if (!this.newCommunityName.trim()) {
      this.messageService.addMessage({
        content: 'Community name is required.',
        type: 'error',
      });
      return;
    }

    this.creatingCommunity.set(true);
    try {
      // Wait for any pending image uploads
      if (this.uploading()) {
        await new Promise<void>((resolve) => {
          const check = setInterval(() => {
            if (!this.uploading()) {
              clearInterval(check);
              resolve();
            }
          }, 200);
        });
      }

      const tags = this.newCommunityTags
        ? this.newCommunityTags
            .split(',')
            .map((t) => t.trim())
            .filter((t) => t)
        : [];

      const newCommunity = await this.communityService.createCommunity({
        name: this.newCommunityName.trim(),
        description: this.newCommunityDescription.trim(),
        parentId: cityData.id,
        localityType: this.newCommunityType,
        isPrivate: this.newCommunityIsPrivate,
        joinPolicy: this.newCommunityJoinPolicy,
        tags,
        bannerAssetId: this.bannerAssetId() || undefined,
        logoAssetId: this.logoAssetId() || undefined,
      });
      this.showCreateCommunityModal.set(false);
      this.messageService.addMessage({
        content: 'Community created successfully!',
        type: 'success',
      });
      this.resetCommunityForm();
      this.router.navigate(['/c', newCommunity.slug]);
    } catch {
      this.messageService.addMessage({
        content: 'Failed to create community. Please try again.',
        type: 'error',
      });
    } finally {
      this.creatingCommunity.set(false);
    }
  }

  private resetCommunityForm(): void {
    this.newCommunityName = '';
    this.newCommunityDescription = '';
    this.newCommunityIsPrivate = false;
    this.newCommunityJoinPolicy = 'public';
    this.newCommunityTags = '';
    this.newCommunityType = 'neighborhood';
    this.bannerPreview.set(null);
    this.logoPreview.set(null);
    this.bannerAssetId.set(null);
    this.logoAssetId.set(null);
  }

  async onBannerSelect(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files?.[0]) return;
    const file = input.files[0];
    this.bannerPreview.set(await this.fileToDataUrl(file));
    this.uploading.set(true);
    try {
      this.bannerAssetId.set(await this.uploadImage(file));
    } finally {
      this.uploading.set(false);
    }
  }

  async onLogoSelect(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files?.[0]) return;
    const file = input.files[0];
    this.logoPreview.set(await this.fileToDataUrl(file));
    this.uploading.set(true);
    try {
      this.logoAssetId.set(await this.uploadImage(file));
    } finally {
      this.uploading.set(false);
    }
  }

  removeBanner(): void {
    this.bannerPreview.set(null);
    this.bannerAssetId.set(null);
  }

  removeLogo(): void {
    this.logoPreview.set(null);
    this.logoAssetId.set(null);
  }

  private fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private async uploadImage(file: File): Promise<string> {
    const dataUrl = await this.fileToDataUrl(file);
    const ext = file.name.split('.').pop() || 'png';
    const profile = await firstValueFrom(
      this.http.get<{ id: string }>(`${this.apiBaseUrl}/profile/me`)
    );
    const assetDto: CreateAssetDto = {
      name: file.name,
      profileId: profile.id,
      type: 'image',
      content: dataUrl,
      fileExtension: ext,
    };
    const asset = await firstValueFrom(
      this.http.post<{ id: string }>(`${this.apiBaseUrl}/asset`, assetDto)
    );
    return asset.id;
  }

  openCreateBusinessModal(): void {
    if (!this.isAuthenticated()) {
      this.promptSignIn('create-business');
      return;
    }
    this.showCreateBusinessModal.set(true);
  }

  async createBusinessPage(): Promise<void> {
    const cityData = this.city();
    if (!cityData) return;

    this.creatingBusiness.set(true);
    try {
      const { checkoutUrl } = await this.paymentService.createBusinessPage(
        cityData.id,
        this.selectedBusinessTier
      );
      window.location.href = checkoutUrl;
    } catch {
      this.messageService.addMessage({
        content: 'Failed to start business page setup. Please try again.',
        type: 'error',
      });
    } finally {
      this.creatingBusiness.set(false);
    }
  }

  // ── Elections ────────────────────────────────────────────────────────────────

  openElectionModal(): void {
    if (!this.isAuthenticated()) {
      this.promptSignIn('election');
      return;
    }
    this.showElectionModal.set(true);
  }

  async selfNominate(): Promise<void> {
    const communities = this.communities();
    const rootLocality = this.getRootLocality(communities);
    if (!rootLocality) return;

    try {
      await this.communityService.nominateForManager(rootLocality.id);
      const election = await this.communityService.getActiveElection(
        rootLocality.id
      );
      this.activeElection.set(election);
      this.messageService.addMessage({
        content: 'You have been nominated as a candidate!',
        type: 'success',
      });
    } catch {
      this.messageService.addMessage({
        content: 'Nomination failed. Please try again.',
        type: 'error',
      });
    }
  }

  async voteForCandidate(candidateUserId: string): Promise<void> {
    const communities = this.communities();
    const rootLocality = this.getRootLocality(communities);
    if (!rootLocality) return;

    this.votingInProgress.set(true);
    try {
      const updatedElection = await this.communityService.voteForManager(
        rootLocality.id,
        candidateUserId
      );
      this.activeElection.set(updatedElection);
      this.messageService.addMessage({
        content: 'Your vote has been recorded!',
        type: 'success',
      });
    } catch {
      this.messageService.addMessage({
        content: 'Failed to cast vote. Please try again.',
        type: 'error',
      });
    } finally {
      this.votingInProgress.set(false);
    }
  }

  openClassifiedForm(): void {
    if (!this.isAuthenticated()) {
      this.promptSignIn('post-classified');
      return;
    }
    this.showClassifiedForm.set(true);
  }

  getRootLocalityId(): string | null {
    const rootLocality = this.getRootLocality(this.communities());
    return rootLocality?.id ?? null;
  }

  async onClassifiedSubmit(
    data: CreateClassifiedAdDto | UpdateClassifiedAdDto
  ): Promise<void> {
    try {
      const payload = data as CreateClassifiedAdDto;
      await firstValueFrom(
        this.http.post(`${this.apiBaseUrl}/classifieds`, {
          ...payload,
          appScope: 'local-hub',
        })
      );
      this.showClassifiedForm.set(false);
      this.messageService.addMessage({
        content: 'Your listing has been posted!',
        type: 'success',
      });
      await this.reloadClassifieds();
    } catch {
      this.messageService.addMessage({
        content: 'Failed to post listing. Please try again.',
        type: 'error',
      });
    }
  }

  async reportClassified(ad: ClassifiedAdDto): Promise<void> {
    this.safetyReport.set({ contentType: 'classified', contentId: ad.id });
  }

  reportDiscussionPost(post: PostDto): void {
    this.reportTargetPostId.set(post.id);
  }

  closeDiscussionReport(): void {
    this.reportTargetPostId.set(null);
  }

  getActingProfileId(): string {
    return this.authState.getActingProfileId();
  }

  async reportClassifiedSeller(ad: ClassifiedAdDto): Promise<void> {
    if (ad.profileId)
      this.safetyReport.set({ contentType: 'seller', contentId: ad.profileId });
  }

  async blockClassifiedSeller(ad: ClassifiedAdDto): Promise<void> {
    if (!ad.profileId || ad.profileId === this.authState.getActingProfileId())
      return;
    try {
      await firstValueFrom(
        this.http.post(`${this.apiBaseUrl}/privacy/block`, {
          blockedId: ad.profileId,
          reason: 'Blocked from Local Hub classifieds',
        })
      );
      this.messageService.addMessage({
        content: 'Seller blocked.',
        type: 'success',
      });
    } catch {
      this.messageService.addMessage({
        content: 'Could not block this seller.',
        type: 'error',
      });
    }
  }

  async submitClassifiedSafetyReport(
    report: SafetyReportSubmission
  ): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.apiBaseUrl}/privacy/report`, {
          ...report,
        })
      );
      this.safetyReport.set(null);
      this.messageService.addMessage({
        content: 'Report sent to Towne Square for human review.',
        type: 'success',
      });
    } catch {
      this.messageService.addMessage({
        content: 'Could not submit the report to Towne Square.',
        type: 'error',
      });
    }
  }

  onClassifiedCancel(): void {
    this.showClassifiedForm.set(false);
  }

  private async reloadClassifieds(): Promise<void> {
    const communities = this.communities();
    const rootLocality = this.getRootLocality(communities);
    if (!rootLocality) return;
    this.classifiedsLoading.set(true);
    try {
      const classifiedsData = await this.classifiedService.findByCommunity(
        rootLocality.id,
        { pageSize: 12 }
      );
      this.classifieds.set(
        await this.enrichClassifiedSellerProfiles(classifiedsData.data ?? [])
      );
    } finally {
      this.classifiedsLoading.set(false);
    }
  }

  private async enrichClassifiedSellerProfiles(
    ads: ClassifiedAdDto[]
  ): Promise<ClassifiedAdDto[]> {
    const profileIds = Array.from(
      new Set(ads.map((ad) => ad.profileId).filter(Boolean))
    );
    if (profileIds.length === 0) {
      return ads;
    }

    try {
      const profiles = await firstValueFrom(
        this.profiles.profileControllerGetProfilesByIds<ProfileDto[]>({
          ids: profileIds,
        })
      );
      const profileMap = new Map(
        profiles.map((profile) => [profile.id, profile])
      );

      return ads.map((ad) => {
        const profile = profileMap.get(ad.profileId);
        return {
          ...ad,
          sellerProfileName:
            ad.sellerProfileName || profile?.profileName || null,
          sellerProfilePic: ad.sellerProfilePic || profile?.profilePic || null,
        };
      });
    } catch {
      return ads;
    }
  }

  private getRootLocality(
    communities: LocalCommunity[]
  ): LocalCommunity | undefined {
    return communities.find(
      (community) =>
        !community.parentId && community.localityType !== 'neighborhood'
    );
  }

  /** Explicit, user-initiated only: the browser prompt is never raised on page load. */
  showMyLocation(): void {
    this.loadUserLocation();
  }

  private loadUserLocation(): void {
    if (
      !isPlatformBrowser(this.platformId) ||
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.userLocation.set({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      () => {
        this.userLocation.set(null);
      },
      {
        enableHighAccuracy: false,
        timeout: 5000,
        maximumAge: 300000,
      }
    );
  }
}
