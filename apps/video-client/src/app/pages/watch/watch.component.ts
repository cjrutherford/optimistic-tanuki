import { WatchHistory } from '../../state/watch-history';
import { ChannelMembership } from '../../state/channel-membership';
import { AuthStateService } from '../../state/auth-state.service';
import { ReportDialogComponent } from '@optimistic-tanuki/social-ui';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { VideoService } from '../../services/video.service';
import { VideoDto } from '@optimistic-tanuki/ui-models';
import {
  VideoPlayerComponent,
  ChannelHeaderComponent,
} from '@optimistic-tanuki/video-ui';
import { GlassFogComponent } from '@optimistic-tanuki/motion-ui';

@Component({
  selector: 'video-watch',
  standalone: true,
  providers: [ChannelMembership],
  imports: [
    ButtonComponent,
    ReportDialogComponent,
    StateMessageComponent,
    CommonModule,
    RouterLink,
    VideoPlayerComponent,
    ChannelHeaderComponent,
    GlassFogComponent,
  ],
  template: `
    <div class="watch-page">
      <div class="ambient-bg">
        <otui-glass-fog></otui-glass-fog>
      </div>

      <div class="watch-content">
        <div class="video-container" *ngIf="video">
          <lib-report-dialog
            *ngIf="reporting"
            contentType="video"
            [contentId]="video.id"
            (closeDialog)="reporting = false"
          />
          <video-player
            [videoUrl]="getVideoUrl(video.playbackAssetId)"
            [hlsUrl]="getHlsUrl(video.hlsManifestAssetId)"
            [title]="video.title"
            [description]="video.description"
            (playing)="onVideoPlay()"
          ></video-player>

          <div class="video-metadata">
            <div class="video-stats">
              <span>{{ video.viewCount | number }} views</span>
              <span class="separator">•</span>
              <span>{{ video.createdAt | date }}</span>
            </div>

            <div class="video-actions">
              <otui-button
                *ngIf="auth.isAuthenticated; else signIn"
                variant="text"
                (action)="reporting = true"
                >Report video</otui-button
              >
              <ng-template #signIn
                ><a routerLink="/login">Sign in to report</a></ng-template
              >
              <button
                class="action-button"
                aria-label="Like video"
                [attr.aria-pressed]="isLiked"
                [class.active]="isLiked"
                (click)="toggleLike()"
              >
                <span class="icon">👍</span>
                <span>{{ video.likeCount | number }}</span>
              </button>
              <button class="action-button" (click)="shareVideo()">
                <span class="icon">🔗</span>
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>

        <div class="channel-section" *ngIf="video?.channel">
          <channel-header
            [channel]="video!.channel!"
            [showSubscription]="membership.visible()"
            [subscribing]="membership.busy()"
            [isSubscribed]="membership.subscribed()"
            (subscribe)="membership.change(true)"
            (unsubscribe)="membership.change(false)"
          ></channel-header
          ><otui-state-message
            *ngIf="membership.error()"
            kind="error"
            [headline]="membership.error()"
          />
        </div>

        <otui-state-message
          *ngIf="loading"
          kind="loading"
          headline="Loading video…"
        />
        <otui-state-message
          *ngIf="error"
          kind="error"
          [headline]="error"
          body="Check the link or try again later."
        >
          <a slot="actions" routerLink="/">Browse videos</a>
        </otui-state-message>
      </div>
    </div>
  `,
  styles: [
    `
      .watch-page {
        position: relative;
        max-width: 1400px;
        margin: 0 auto;
        padding: 1.5rem;
      }

      .ambient-bg {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        opacity: 0.1;
        overflow: hidden;
      }

      .watch-content {
        position: relative;
        z-index: 1;
      }

      .video-container {
        margin-bottom: 2rem;
      }

      .video-metadata {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1.5rem;
        margin-bottom: 1rem;
        backdrop-filter: blur(16px);
        background: rgba(var(--background-rgb, 10, 10, 15), 0.7);
        border: 1px solid rgba(255, 255, 255, 0.06);
        border-radius: var(--personality-border-radius, 12px);
      }

      .video-stats {
        display: flex;
        gap: 0.5rem;
        color: rgba(var(--foreground-rgb, 232, 232, 236), 0.6);
        font-size: 0.875rem;
      }

      .separator {
        padding: 0 0.25rem;
      }

      .video-actions {
        display: flex;
        gap: 0.75rem;
      }

      .action-button {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.5rem 1rem;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 999px;
        background: rgba(var(--background-rgb, 10, 10, 15), 0.5);
        backdrop-filter: blur(8px);
        color: var(--foreground);
        cursor: pointer;
        font-size: 0.875rem;
        font-weight: 500;
        transition: all var(--animation-duration-fast, 0.15s)
          var(--animation-easing, ease);
      }

      .action-button:hover {
        background: rgba(var(--accent-rgb, 99, 102, 241), 0.15);
        border-color: rgba(var(--accent-rgb, 99, 102, 241), 0.3);
      }

      .action-button.active {
        background: rgba(var(--accent-rgb, 99, 102, 241), 0.2);
        border-color: rgba(var(--accent-rgb, 99, 102, 241), 0.4);
        color: var(--accent, #6366f1);
        box-shadow: 0 0 20px rgba(var(--accent-rgb, 99, 102, 241), 0.3);
      }

      .icon {
        font-size: 1.25rem;
      }

      .channel-section {
        margin-bottom: 2rem;
      }

      @media (max-width: 768px) {
        .watch-page {
          padding: 0.75rem;
        }
        .video-stats,
        .video-actions {
          flex-wrap: wrap;
        }
        .video-metadata {
          flex-direction: column;
          align-items: flex-start;
          gap: 1rem;
        }

        .video-actions {
          width: 100%;
          justify-content: flex-start;
        }
      }
    `,
  ],
})
export class WatchComponent implements OnInit {
  readonly auth = inject(AuthStateService);
  reporting = false;
  private readonly destroyRef = inject(DestroyRef);
  video: (VideoDto & { playbackAssetId: string }) | null = null;
  videoId: string | null = null;
  loading = false;
  error: string | null = null;
  isLiked = false;
  readonly membership = inject(ChannelMembership);
  private history = inject(WatchHistory);
  viewRecorded = false;

  constructor(
    private route: ActivatedRoute,
    private videoService: VideoService
  ) {}

  ngOnInit() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
        switchMap((id) => {
          this.reporting = false;
          this.videoId = id;
          this.video = null;
          this.viewRecorded = this.isLiked = false;
          this.loading = true;
          this.error = null;
          return id
            ? this.videoService.getVideo(id).pipe(catchError(() => of(null)))
            : of(null);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((video) => {
        this.loading = false;
        const playbackAssetId = video?.playbackAssetId?.trim();
        if (
          !video ||
          video.id !== this.videoId ||
          video.processingStatus !== 'ready' ||
          !playbackAssetId
        ) {
          this.error = 'Video unavailable for playback';
          return;
        }
        this.video = { ...video, playbackAssetId };
        void this.membership.load(video.channel);
      });
  }

  getVideoUrl(assetId: string): string {
    return this.videoService.getVideoUrl(assetId);
  }

  getHlsUrl(assetId?: string): string | null {
    return this.videoService.getHlsUrl(assetId);
  }

  onVideoPlay() {
    const video = this.video;
    if (!video || this.viewRecorded) return;
    this.viewRecorded = true;
    this.history.record(video.id);
    this.videoService.incrementViewCount(video.id).subscribe({
      next: () => video.viewCount++,
      error: () => {
        if (this.video === video) this.viewRecorded = false;
      },
    });
  }

  toggleLike() {
    const video = this.video;
    if (!video) return;
    const liked = !this.isLiked;
    const request = liked
      ? this.videoService.likeVideo(video.id)
      : this.videoService.unlikeVideo(video.id);
    request.subscribe({
      next: () => {
        if (this.video !== video || this.isLiked === liked) return;
        this.isLiked = liked;
        video.likeCount += liked ? 1 : -1;
      },
      error: () => console.error('Failed to update video like'),
    });
  }

  shareVideo() {
    if (this.video) {
      const url = window.location.href;
      navigator.clipboard.writeText(url).then(
        () => alert('Link copied to clipboard!'),
        () => alert('Failed to copy link')
      );
    }
  }
}
