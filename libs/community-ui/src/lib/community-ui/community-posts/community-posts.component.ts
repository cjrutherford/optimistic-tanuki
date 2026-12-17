import { Component, Input, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';

import { Variantable, VariantOptions } from '@optimistic-tanuki/common-ui';
import {
  ThemeColors,
  ThemeVariableService,
} from '@optimistic-tanuki/theme-lib';
import {
  ComposeComponent,
  PostComponent,
  PostData,
  PostDto,
  PostProfileStub,
  PostSaveState,
  ReportDialogComponent,
} from '@optimistic-tanuki/social-ui';
import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import { CommunityService } from '../services/community.service';
import { CommunityDto } from '../models';
import {
  OptomisitcTanukiAPIService as SocialAPIService,
  VoteDto,
} from '@optimistic-tanuki/social-data-access';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'lib-community-posts',
  standalone: true,
  providers: [ThemeVariableService],
  imports: [
    CommonModule,
    ComposeComponent,
    PostComponent,
    ButtonComponent,
    ReportDialogComponent,
  ],
  host: {
    '[class.theme]': 'theme',
    '[style.--local-background]': 'background',
    '[style.--local-foreground]': 'foreground',
    '[style.--local-accent]': 'accent',
    '[style.--local-complement]': 'complement',
    '[style.--local-border-color]': 'borderColor',
  },
  templateUrl: './community-posts.component.html',
  styleUrls: ['./community-posts.component.scss'],
})
export class CommunityPostsComponent extends Variantable {
  private readonly communityService = inject(CommunityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly social = inject(SocialAPIService);

  override theme: 'light' | 'dark' = 'light';
  override background = 'var(--background, #ffffff)';
  override foreground = 'var(--foreground, #212121)';
  override accent = 'var(--primary, #3f51b5)';
  override complement = 'var(--secondary, #c0af4b)';
  override borderColor = 'var(--secondary, #c0af4b)';
  override borderGradient = 'var(--gradient-secondary)';

  community = signal<CommunityDto | null>(null);
  posts = signal<PostDto[]>([]);
  reportTargetPostId = signal<string | null>(null);
  postSaveStates = signal<Record<string, PostSaveState>>({});
  profiles = signal<{ [key: string]: PostProfileStub }>({});
  loading = signal(true);
  error = signal<string | null>(null);
  activeTab = signal<'posts' | 'create' | 'manage'>('posts');
  isOwnerOrManager = signal(false);
  readonly communityAudienceOptions = [
    { label: 'Community members', value: 'community' as const },
    { label: 'Public', value: 'public' as const },
  ];

  userVotes = signal<{ [postId: string]: number }>({});
  voteCounts = signal<{ [postId: string]: number }>({});
  userReactions = signal<{ [postId: string]: number }>({});
  reactionCounts = signal<{ [postId: string]: { [value: number]: number } }>(
    {}
  );
  @Input() showCommunityHeader = true;
  @Input() showNavigation = true;
  @Input() showComposer = false;
  @Input() canCreatePosts = true;

  setActiveTab(tab: 'posts' | 'create' | 'manage') {
    this.activeTab.set(tab);
  }

  reportPost(post: PostDto): void {
    this.reportTargetPostId.set(post.id);
  }

  getPostSaveState(id: string): PostSaveState {
    return this.postSaveStates()[id] || { status: 'idle', requestId: 0 };
  }

  private setPostSaveState(id: string, state: PostSaveState): void {
    this.postSaveStates.update((states) => ({ ...states, [id]: state }));
  }

  async updatePost(
    id: string,
    changes: { title?: string; content?: string }
  ): Promise<PostDto | undefined> {
    const previous = this.postSaveStates()[id];
    if (previous?.status === 'pending') return undefined;
    const requestId = (previous?.requestId ?? 0) + 1;
    this.setPostSaveState(id, { status: 'pending', requestId });

    try {
      const updated = await this.communityService.updatePost(id, changes);
      this.posts.update((posts) =>
        posts.map((post) => (post.id === id ? { ...post, ...updated } : post))
      );
      this.setPostSaveState(id, { status: 'saved', requestId });
      return updated;
    } catch (err) {
      console.error('Error updating post:', err);
      // The list-level error() replaces the whole feed (and would destroy the
      // open editor), so the failure is shown inside the post's own editor.
      this.setPostSaveState(id, {
        status: 'error',
        requestId,
        error:
          'Your post could not be saved. Your draft is still here; try again.',
      });
      return undefined;
    }
  }

  closeReportDialog(): void {
    this.reportTargetPostId.set(null);
  }

  goToManage() {
    const communitySlug = this.route.snapshot.paramMap.get('communitySlug');
    if (communitySlug) {
      this.router.navigate(['/communities/manage', communitySlug, 'members']);
    }
  }

  goToChat() {
    const communitySlug = this.route.snapshot.paramMap.get('communitySlug');
    if (communitySlug) {
      this.router.navigate(['/communities', communitySlug, 'chat']);
    }
  }

  onStartChat(profileId: string) {
    if (profileId === this.currentProfileId) {
      return;
    }
    this.router.navigate(['/chat/dm', profileId]);
  }

  currentUserId = '';
  currentProfileId = '';
  currentProfileName = '';
  currentProfileAvatar = '';

  variant!: string;
  backgroundFilter!: string;
  borderWidth!: string;
  borderRadius!: string;
  borderStyle!: string;
  backgroundGradient!: string;
  svgPattern!: string;
  glowFilter!: string;
  gradientType!: string;
  gradientStops!: string;
  gradientColors!: string;
  animation!: string;
  hoverBoxShadow!: string;
  hoverGradient!: string;
  hoverGlowFilter!: string;
  insetShadow!: string;
  bodyGradient!: string;
  backgroundPattern!: string;

  override applyVariant(colors: ThemeColors, options?: VariantOptions): void {
    this.variant = options?.variant || 'default';
    this.background = colors.background;
    this.foreground = colors.foreground;
    this.accent = colors.accent;
    this.complement = colors.complementary;
    this.borderColor = colors.complementary;
    this.borderGradient =
      this.theme === 'dark'
        ? colors.complementaryGradients?.['dark']
        : colors.complementaryGradients?.['light'];
  }

  override ngOnInit(): void {
    super.ngOnInit();

    const communitySlug = this.route.snapshot.paramMap.get('communitySlug');
    if (!communitySlug) {
      this.error.set('Community not found');
      this.loading.set(false);
      return;
    }

    // Load profile and community independently so a 401 on profile/me
    // (anonymous users) never blocks the public community data fetch.
    this.loadCurrentProfile();
    this.loadCommunityBySlug(communitySlug);
  }

  override ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private async loadCurrentProfile() {
    try {
      const profile = await this.communityService.getCurrentUserProfile();
      this.currentUserId = profile.userId;
      this.currentProfileId = profile.id;
      this.currentProfileName = profile.profileName;
      this.currentProfileAvatar = profile.profilePic;
      this.refreshOwnershipState();
    } catch (err) {
      console.error('Error loading current profile:', err);
    }
  }

  private async loadCommunityBySlug(slug: string) {
    try {
      const community = await this.communityService.findBySlug(slug);
      if (community) {
        const bannerUrl = community.bannerAssetId
          ? `/api/asset/${community.bannerAssetId}`
          : community.bannerUrl;
        const logoUrl = community.logoAssetId
          ? `/api/asset/${community.logoAssetId}`
          : community.logoUrl;
        const communityWithUrls = {
          ...community,
          bannerUrl,
          logoUrl,
        };
        this.community.set(communityWithUrls);
        this.refreshOwnershipState();

        await this.loadPosts(community.id);
      } else {
        this.error.set('Community not found');
        this.loading.set(false);
      }
    } catch (err) {
      console.error('Error loading community:', err);
      this.error.set('Failed to load community');
      this.loading.set(false);
    }
  }

  private async loadCommunity(id: string) {
    try {
      const community = await this.communityService.findOne(id);
      if (community) {
        const bannerUrl = community.bannerAssetId
          ? `/api/asset/${community.bannerAssetId}`
          : community.bannerUrl;
        const logoUrl = community.logoAssetId
          ? `/api/asset/${community.logoAssetId}`
          : community.logoUrl;
        const communityWithUrls = {
          ...community,
          bannerUrl,
          logoUrl,
        };
        this.community.set(communityWithUrls);
        this.refreshOwnershipState();
      }
    } catch (err) {
      console.error('Error loading community:', err);
      this.error.set('Failed to load community');
    }
  }

  private async loadPosts(communityId: string) {
    try {
      const posts = await this.communityService.getCommunityPosts(communityId);
      this.posts.set(posts);
      await this.loadProfiles(posts);
      await this.loadReactionData(posts);
    } catch (err) {
      console.error('Error loading posts:', err);
      this.error.set('Failed to load posts');
    } finally {
      this.loading.set(false);
    }
  }

  private isCurrentUserOwnerOrManager(community: CommunityDto): boolean {
    const identifiers = new Set(
      [this.currentProfileId, this.currentUserId].filter(Boolean) as string[]
    );

    return (
      identifiers.has(community.ownerId) ||
      identifiers.has(community.ownerProfileId) ||
      (community.ownerIds ?? []).some((id) => identifiers.has(id))
    );
  }

  private refreshOwnershipState(): void {
    const community = this.community();
    if (!community) {
      return;
    }

    this.isOwnerOrManager.set(this.isCurrentUserOwnerOrManager(community));
  }

  private async loadReactionData(posts: PostDto[]) {
    for (const post of posts) {
      try {
        const reactions = await firstValueFrom(
          this.social.socialControllerGetReactionsByPost(post.id)
        );
        this.reactionCounts.update((counts) => ({
          ...counts,
          [post.id]: reactions.reduce(
            (acc: { [value: number]: number }, r: any) => {
              acc[r.value] = (acc[r.value] || 0) + 1;
              return acc;
            },
            {}
          ),
        }));
      } catch (err) {
        console.error('Error loading reactions for post:', post.id, err);
      }

      if (this.currentProfileId) {
        try {
          const userReaction = await firstValueFrom(
            this.social.socialControllerGetUserReaction(post.id)
          );
          if (userReaction) {
            this.userReactions.update((reactions) => ({
              ...reactions,
              [post.id]: userReaction.value,
            }));
          }
        } catch (err) {
          console.error('Error loading user reaction for post:', post.id, err);
        }

        try {
          const votes = await firstValueFrom(
            // findVotes (array) — the old GET vote/:id returns a single
            // VoteDto, so counts never accumulated.
            this.social.socialControllerFindVotes<VoteDto[]>({
              postId: post.id,
            })
          );
          this.voteCounts.update((counts) => ({
            ...counts,
            [post.id]: votes.reduce(
              (sum: number, v: any) => sum + (v.value || 0),
              0
            ),
          }));

          const userVote = votes.find(
            (v: any) => v.profileId === this.currentProfileId
          );
          if (userVote) {
            this.userVotes.update((votes) => ({
              ...votes,
              [post.id]: userVote.value,
            }));
          }
        } catch (err) {
          console.error('Error loading votes for post:', post.id, err);
        }
      }
    }
  }

  private async loadProfiles(posts: PostDto[]) {
    const profileIds = [
      ...new Set(
        posts.flatMap((p) => [
          p.profileId,
          ...(p.comments ?? []).map((c) => c.profileId),
        ])
      ),
    ];
    if (profileIds.length === 0) return;

    try {
      const profiles = await this.communityService.getProfilesByIds(profileIds);
      const profileMap: { [key: string]: PostProfileStub } = {};
      profiles.forEach((profile: any) => {
        profileMap[profile.id] = {
          id: profile.id,
          name: profile.profileName,
          avatar: profile.profilePic,
        };
      });
      this.profiles.set(profileMap);
    } catch (err) {
      console.error('Error loading profiles:', err);
    }
  }

  async createdPost(postData: PostData) {
    const { title, content, attachments, visibility } = postData;
    const community = this.community();

    if (!this.currentProfileId) {
      this.error.set('No profile found');
      return;
    }

    if (!community) {
      this.error.set('No community found');
      return;
    }

    const attachmentIds = attachments?.map((a: any) => a.id || a.assetId);

    try {
      const newPost = await this.communityService.createPost({
        title,
        content,
        profileId: this.currentProfileId,
        communityId: community.id,
        attachmentIds,
        visibility,
      });

      const postWithProfile: PostDto = {
        ...newPost,
        profileId: this.currentProfileId,
        userId: this.currentUserId,
        createdAt: new Date(),
      };

      const updatedPosts = [postWithProfile, ...this.posts()];
      this.posts.set(updatedPosts);

      this.profiles.update((p) => ({
        ...p,
        [this.currentProfileId]: {
          id: this.currentProfileId,
          name: this.currentProfileName,
          avatar: this.currentProfileAvatar,
        },
      }));

      this.activeTab.set('posts');
    } catch (err: any) {
      this.error.set(err.message || 'Failed to create post');
      console.error('Error creating post:', err);
    }
  }

  onVoteChanged(event: { postId: string; value: number }) {
    if (!this.currentProfileId) {
      console.error('No profile found for voting');
      return;
    }

    firstValueFrom(
      this.social.socialControllerVote({
        postId: event.postId,
        value: event.value as -1 | 0 | 1,
        profileId: this.currentProfileId,
      })
    )
      .then(() => {
        this.userVotes.update((votes) => ({
          ...votes,
          [event.postId]: event.value,
        }));
        this.voteCounts.update((counts) => {
          const currentCount = counts[event.postId] || 0;
          const currentVote = this.userVotes()[event.postId] || 0;
          let newCount = currentCount;
          if (currentVote === 0 && event.value !== 0) {
            newCount = currentCount + 1;
          } else if (currentVote !== 0 && event.value === 0) {
            newCount = Math.max(0, currentCount - 1);
          }
          return { ...counts, [event.postId]: newCount };
        });
      })
      .catch((err) => console.error('Error voting:', err));
  }

  onReactionChanged(event: { postId: string; value: number }) {
    if (!this.currentProfileId) {
      console.error('No profile found for reacting');
      return;
    }

    firstValueFrom(
      this.social.socialControllerReaction({
        postId: event.postId,
        value: event.value as 1 | 2 | 3 | 4 | 5 | 6,
        profileId: this.currentProfileId,
      })
    )
      .then(() => {
        const currentReaction = this.userReactions()[event.postId] || 0;
        const newReaction = currentReaction === event.value ? 0 : event.value;

        this.userReactions.update((reactions) => ({
          ...reactions,
          [event.postId]: newReaction,
        }));

        this.reactionCounts.update((counts) => {
          const postCounts = counts[event.postId] || {};
          const currentCount = postCounts[event.value] || 0;
          let newCounts = { ...postCounts };

          if (currentReaction === event.value) {
            newCounts[event.value] = Math.max(0, currentCount - 1);
          } else {
            if (currentReaction > 0) {
              newCounts[currentReaction] = Math.max(
                0,
                (postCounts[currentReaction] || 1) - 1
              );
            }
            newCounts[event.value] = currentCount + 1;
          }

          return { ...counts, [event.postId]: newCounts };
        });
      })
      .catch((err) => console.error('Error reacting:', err));
  }

  getUserVote(postId: string): number {
    return this.userVotes()[postId] || 0;
  }

  getVoteCount(postId: string): number {
    return this.voteCounts()[postId] || 0;
  }

  getUserReaction(postId: string): number {
    return this.userReactions()[postId] || 0;
  }

  getReactionCounts(postId: string): { [value: number]: number } {
    return this.reactionCounts()[postId] || {};
  }

  getShareUrl(postId: string): string {
    const comm = this.community();
    if (!comm) return '';
    const slug =
      comm.slug ||
      (comm.name ? comm.name.toLowerCase().replace(/\s+/g, '-') : '');
    return `/c/${slug}/post/${postId}`;
  }

  onCommentAdded(event: {
    postId: string;
    content: string;
    profileId: string;
    parentId?: string;
  }) {
    if (!event.profileId) {
      console.error('No profile found for commenting');
      return;
    }

    firstValueFrom(
      this.social.socialControllerComment({
        postId: event.postId,
        content: event.content,
        profileId: event.profileId,
        parentId: event.parentId,
      })
    )
      .then(() => {
        this.loadPosts(this.community()!.id);
      })
      .catch((err) => console.error('Error adding comment:', err));
  }
}
