import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { ProcessingJob, VideoService } from '../services/video.service';
import { ProfileService } from '../services/profile.service';
import {
  ChannelDto,
  ChannelFeedDto,
  ProgramBlockDto,
  VideoDto,
} from '@optimistic-tanuki/ui-models';
import {
  ChannelHeaderComponent,
  VideoGridComponent,
} from '@optimistic-tanuki/video-ui';

@Component({
  selector: 'app-my-channel',
  standalone: true,
  imports: [
    CommonModule,
    ButtonComponent,
    StateMessageComponent,
    ChannelHeaderComponent,
    VideoGridComponent,
  ],
  template: `
    <div class="my-channel">
      <div class="channel-header-section" *ngIf="channel">
        <channel-header
          [channel]="channel"
          [showSubscription]="false"
        ></channel-header>
      </div>

      <div class="channel-content">
        <div class="channel-tabs">
          <button
            class="tab-button"
            [class.active]="activeTab === 'videos'"
            (click)="activeTab = 'videos'"
          >
            Videos ({{ videos.length }})
          </button>
          <button
            class="tab-button"
            [class.active]="activeTab === 'analytics'"
            (click)="activeTab = 'analytics'"
          >
            Analytics
          </button>
          <button
            class="tab-button"
            [class.active]="activeTab === 'programming'"
            (click)="activeTab = 'programming'"
          >
            Programming
          </button>
        </div>

        <div class="tab-content">
          <div *ngIf="activeTab === 'videos'" class="videos-tab">
            <div class="videos-header">
              <h2>Your Videos</h2>
              <button class="upload-button" (click)="goToUpload()">
                + Upload Video
              </button>
            </div>
            <otui-state-message
              *ngIf="statusError"
              tone="warning"
              [headline]="statusError"
            />
            <section *ngFor="let job of jobs" class="job" aria-live="polite">
              <otui-state-message
                [headline]="job.title"
                [tone]="job.processingStatus === 'failed' ? 'warning' : 'info'"
                [body]="
                  job.processingStatus === 'failed'
                    ? 'Processing failed. Retry if the service was interrupted. If it fails again, check the file before uploading another copy.'
                    : 'Preparing your video for playback.'
                "
              />
              <otui-button
                *ngIf="job.processingStatus === 'failed'"
                [disabled]="refreshing"
                (action)="refreshJobs(job.id)"
                >Retry processing</otui-button
              >
            </section>
            <otui-button
              *ngIf="jobs.length || statusError"
              [disabled]="refreshing"
              (action)="refreshJobs()"
              >Refresh status</otui-button
            >
            <video-grid
              [videos]="videos"
              (videoClick)="onVideoClick($event)"
            ></video-grid>
          </div>

          <div *ngIf="activeTab === 'analytics'" class="analytics-tab">
            <h2>Channel Analytics</h2>
            <div class="stats-grid">
              <div class="stat-card">
                <h3>Total Views</h3>
                <p class="stat-value">{{ getTotalViews() | number }}</p>
              </div>
              <div class="stat-card">
                <h3>Total Videos</h3>
                <p class="stat-value">{{ videos.length }}</p>
              </div>
              <div class="stat-card">
                <h3>Subscribers</h3>
                <p class="stat-value">
                  {{ channel?.subscriberCount ?? '—' }}
                </p>
              </div>
            </div>
          </div>

          <div *ngIf="activeTab === 'programming'" class="settings-tab">
            <h2>Programming Workspace</h2>
            <p *ngIf="feed">
              Feed mode: <strong>{{ feed.currentMode }}</strong> ({{
                feed.timezone
              }})
            </p>
            <p *ngIf="schedule.length > 0">
              Scheduled blocks: {{ schedule.length }}
            </p>
            <div class="workspace-actions">
              <button
                class="upload-button"
                (click)="scheduleFeaturedVideo()"
                [disabled]="videos.length === 0 || !channel"
              >
                Schedule Next Video
              </button>
              <button
                class="upload-button"
                *ngIf="feed?.currentMode !== 'live'"
                (click)="goLive()"
                [disabled]="!channel"
              >
                Go Live
              </button>
              <button
                class="create-button"
                *ngIf="feed?.currentMode === 'live'"
                (click)="endLive()"
                [disabled]="!channel"
              >
                End Live
              </button>
              <button
                class="tab-button active"
                *ngIf="channel"
                (click)="openPublicChannel()"
              >
                Open Public Channel
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="no-channel" *ngIf="!channel && !loading">
        <h2>You don't have a channel yet</h2>
        <p>Create a channel to start uploading videos</p>
        <button class="create-button" (click)="createChannel()">
          Create Channel
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      .my-channel {
        min-height: 100vh;
      }

      .channel-content {
        padding: 2rem;
        max-width: 1200px;
        margin: 0 auto;
      }

      .channel-tabs {
        display: flex;
        gap: 1rem;
        border-bottom: 1px solid #ddd;
        margin-bottom: 2rem;
      }

      .tab-button {
        padding: 0.75rem 1.5rem;
        border: none;
        background: none;
        cursor: pointer;
        font-size: 1rem;
        font-weight: 500;
        border-bottom: 2px solid transparent;
        transition: border-color 0.2s;
      }

      .tab-button.active {
        border-bottom-color: #2196f3;
        color: #2196f3;
      }

      .videos-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 1.5rem;
      }

      .videos-header h2 {
        margin: 0;
      }

      .upload-button,
      .create-button {
        padding: 0.75rem 1.5rem;
        border: none;
        border-radius: 4px;
        background: #2196f3;
        color: white;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }

      .upload-button:hover,
      .create-button:hover {
        background: #1976d2;
      }

      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 1.5rem;
        margin-top: 1.5rem;
      }

      .stat-card {
        padding: 1.5rem;
        border: 1px solid #ddd;
        border-radius: 8px;
      }

      .stat-card h3 {
        margin: 0 0 0.5rem 0;
        font-size: 0.875rem;
        opacity: 0.7;
      }

      .stat-value {
        margin: 0;
        font-size: 2rem;
        font-weight: 600;
      }

      .no-channel {
        padding: 4rem 2rem;
        text-align: center;
      }

      .no-channel h2 {
        margin: 0 0 1rem 0;
      }

      .no-channel p {
        margin: 0 0 2rem 0;
        opacity: 0.7;
      }

      .job {
        margin-block: 1rem;
      }

      .workspace-actions {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        margin-top: 1rem;
      }
    `,
  ],
})
export class MyChannelComponent implements OnInit {
  private readonly videoService = inject(VideoService);
  private readonly profileService = inject(ProfileService);
  private readonly router = inject(Router);

  channel: ChannelDto | null = null;
  videos: VideoDto[] = [];
  feed: ChannelFeedDto | null = null;
  schedule: ProgramBlockDto[] = [];
  activeTab: 'videos' | 'analytics' | 'programming' = 'videos';
  loading = true;

  jobs: ProcessingJob[] = [];
  refreshing = false;
  statusError = '';
  async refreshJobs(retryId?: string) {
    if (this.refreshing || !this.channel) return;
    this.refreshing = true;
    this.statusError = '';
    try {
      if (retryId)
        await firstValueFrom(this.videoService.retryProcessing(retryId));
      const { jobs } = await firstValueFrom(
        this.videoService.getProcessingJobs()
      );
      this.jobs = jobs.filter((job) => job.processingStatus !== 'ready');
      this.videos = await this.videoService.getChannelVideos(this.channel.id);
    } catch {
      this.statusError = 'Could not update processing status. Try refreshing.';
    } finally {
      this.refreshing = false;
    }
  }

  async ngOnInit() {
    try {
      const profile = this.profileService.getCurrentUserProfile();
      if (profile) {
        const channels = await firstValueFrom(
          this.videoService.getUserChannels(profile.userId)
        );
        const owned = channels.find(
          (channel) => channel.profileId === profile.id
        );
        if (owned) {
          this.channel = owned;
          this.videoService.getChannelSubscribers(owned.id).subscribe({
            next: (rows) => (owned.subscriberCount = rows.length),
            error: () => (owned.subscriberCount = undefined),
          });
          await this.refreshJobs();
          const slugOrId = this.channel.communitySlug ?? this.channel.id;
          this.feed = await firstValueFrom(
            this.videoService.getChannelFeed(slugOrId)
          );
          this.schedule = await firstValueFrom(
            this.videoService.getChannelSchedule(slugOrId)
          );
        }
      }
    } catch (error) {
      console.error('Error loading channel:', error);
    } finally {
      this.loading = false;
    }
  }

  async createChannel() {
    const profile = this.profileService.getCurrentUserProfile();
    if (!profile) {
      this.router.navigate(['/login']);
      return;
    }

    try {
      this.channel = await this.videoService.createChannel({
        profileId: profile.id,
        userId: profile.userId,
        name: `${profile.profileName}'s Channel`,
        description: 'My video channel',
        communitySlug: profile.profileName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-'),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      this.feed = await firstValueFrom(
        this.videoService.getChannelFeed(
          this.channel.communitySlug ?? this.channel.id
        )
      );
      this.schedule = [];
    } catch (error) {
      console.error('Error creating channel:', error);
    }
  }

  onVideoClick(video: VideoDto) {
    this.router.navigate(['/watch', video.id]);
  }

  goToUpload() {
    this.router.navigate(['/upload']);
  }

  async scheduleFeaturedVideo() {
    if (!this.channel || this.videos.length === 0) {
      return;
    }

    const nextVideo = this.videos[0];
    const start = new Date();
    start.setHours(start.getHours() + 1, 0, 0, 0);
    const end = new Date(
      start.getTime() + Math.max(nextVideo.durationSeconds ?? 1800, 1800) * 1000
    );
    const slugOrId = this.channel.communitySlug ?? this.channel.id;

    await firstValueFrom(
      this.videoService.createProgramBlock(slugOrId, {
        communityId: this.channel.communityId,
        channelId: this.channel.id,
        videoId: nextVideo.id,
        blockType: 'prerecorded',
        title: nextVideo.title,
        description: nextVideo.description,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
      })
    );

    this.schedule = await firstValueFrom(
      this.videoService.getChannelSchedule(slugOrId)
    );
  }

  async goLive() {
    const profile = this.profileService.getCurrentUserProfile();
    if (!this.channel || !profile) {
      return;
    }

    const slugOrId = this.channel.communitySlug ?? this.channel.id;
    this.feed = await firstValueFrom(
      this.videoService.startLiveSession(slugOrId, {
        communityId: this.channel.communityId,
        channelId: this.channel.id,
        startedByUserId: profile.userId,
        startedByProfileId: profile.id,
        title: `${this.channel.name} Live`,
      })
    ).then(() => firstValueFrom(this.videoService.getChannelFeed(slugOrId)));
  }

  async endLive() {
    if (!this.channel) {
      return;
    }

    const slugOrId = this.channel.communitySlug ?? this.channel.id;
    await firstValueFrom(this.videoService.stopLiveSession(slugOrId));
    this.feed = await firstValueFrom(
      this.videoService.getChannelFeed(slugOrId)
    );
  }

  openPublicChannel() {
    if (!this.channel) {
      return;
    }
    this.router.navigate(['/c', this.channel.communitySlug ?? this.channel.id]);
  }

  getTotalViews(): number {
    return this.videos.reduce((sum, video) => sum + (video.viewCount || 0), 0);
  }
}
