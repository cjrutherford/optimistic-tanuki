import { WatchHistory } from '../state/watch-history';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { firstValueFrom } from 'rxjs';
import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { VideoService } from '../services/video.service';
import { VideoDto } from '@optimistic-tanuki/ui-models';
import { VideoCardComponent } from '@optimistic-tanuki/video-ui';

interface VideoViewHistory {
  video: VideoDto;
  viewedAt: Date;
}

@Component({
  selector: 'app-view-history',
  standalone: true,
  imports: [
    CommonModule,
    VideoCardComponent,
    ButtonComponent,
    StateMessageComponent,
  ],
  template: `
    <div class="view-history">
      <h1>Watch History</h1>
      <p>
        Keep up to 20 recent videos for this profile in this tab. Turning
        history off clears the list.
      </p>
      <otui-button (action)="toggle()">{{
        enabled ? 'Turn off and clear history' : 'Turn on watch history'
      }}</otui-button>
      <otui-state-message *ngIf="error" kind="error" [headline]="error" />
      <otui-state-message
        *ngIf="loading"
        kind="loading"
        headline="Loading watch history…"
      />
      <otui-state-message
        *ngIf="enabled && !loading && !history.length && !error"
        kind="empty"
        headline="No recent videos"
        body="Videos will appear here when you play them."
      />

      <div class="history-list" *ngIf="history.length > 0">
        <div *ngFor="let item of history" class="history-item">
          <video-card
            [video]="item.video"
            (cardClick)="onVideoClick($event)"
          ></video-card>
          <div class="watch-info">
            <span class="watched-date"
              >Watched {{ getTimeAgo(item.viewedAt) }}</span
            >
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .view-history {
        padding: 2rem;
        max-width: 1200px;
        margin: 0 auto;
      }

      h1 {
        margin: 0 0 2rem 0;
      }

      .history-list {
        margin-top: 1.5rem;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
        gap: 2rem 1rem;
      }

      .history-item {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }

      .watch-info {
        font-size: 0.75rem;
        opacity: 0.7;
      }

      .empty-state {
        text-align: center;
        padding: 4rem 2rem;
        opacity: 0.6;
      }
    `,
  ],
})
export class ViewHistoryComponent implements OnInit {
  private readonly videoService = inject(VideoService);
  private readonly router = inject(Router);

  history: VideoViewHistory[] = [];

  private store = inject(WatchHistory);
  enabled = false;
  loading = false;
  error = '';
  async ngOnInit() {
    const entries = this.store.read();
    this.enabled = !!entries;
    if (!entries) return;
    this.loading = true;
    let failed = false;
    const results = await Promise.all(
      entries.map(async (entry) => {
        try {
          const video = await firstValueFrom(
            this.videoService.getVideo(entry.id)
          );
          return { video, viewedAt: new Date(entry.viewedAt) };
        } catch (e) {
          if ((e as { status?: number }).status !== 404) failed = true;
          return null;
        }
      })
    );
    this.loading = false;
    if (!this.enabled) return;
    this.history = results.filter((item): item is VideoViewHistory => !!item);
    if (failed)
      this.error = 'Some videos could not be loaded. Reload to try again.';
  }
  toggle() {
    if (!this.store.set(this.enabled ? null : [])) {
      this.error =
        'Watch history needs tab storage. Check your browser settings.';
      return;
    }
    this.enabled = !this.enabled;
    this.history = [];
    this.error = '';
  }

  onVideoClick(video: VideoDto) {
    this.router.navigate(['/watch', video.id]);
  }

  getTimeAgo(date: Date): string {
    const now = new Date();
    const secondsAgo = Math.floor(
      (now.getTime() - new Date(date).getTime()) / 1000
    );

    if (secondsAgo < 60) return 'just now';
    if (secondsAgo < 3600) return `${Math.floor(secondsAgo / 60)} minutes ago`;
    if (secondsAgo < 86400) return `${Math.floor(secondsAgo / 3600)} hours ago`;
    if (secondsAgo < 604800)
      return `${Math.floor(secondsAgo / 86400)} days ago`;
    return `${Math.floor(secondsAgo / 604800)} weeks ago`;
  }
}
