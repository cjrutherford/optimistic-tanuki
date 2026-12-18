import { PickerContext } from './picker-context';
import { ProfilePhotoComponent } from '@optimistic-tanuki/profile-ui';
import {
  Component,
  HostListener,
  signal,
  inject,
  OnDestroy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import { firstValueFrom } from 'rxjs';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/chat-ui-data-access';
import { OptomisitcTanukiAPIService as ProfileAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { AuthStateService } from '../../services/auth-state.service';
import { ProfileDto } from '@optimistic-tanuki/ui-models';

@Component({
  selector: 'app-new-message',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonComponent, ProfilePhotoComponent],
  template: `
    <div class="new-message-page">
      <div class="page-header">
        <button class="back-btn" (click)="goBack()">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <h1>New Message</h1>
      </div>

      <div class="search-section">
        <input
          type="text"
          [(ngModel)]="searchQuery"
          (ngModelChange)="onSearchChange($event)"
          placeholder="Search for people..."
          class="search-input"
        />
      </div>

      @if (searching()) {
      <div class="loading">Searching...</div>
      } @if (!searching() && searchResults().length > 0) {
      <div class="results">
        @for (user of searchResults(); track user.id) {
        <div class="user-result">
          <lib-profile-photo
            [src]="user.profilePic || ''"
            [name]="user.profileName || ''"
            [size]="48"
            aria-hidden="true"
          />
          <div class="user-info">
            <span class="name">{{ user.profileName }}</span>
            <span class="bio">{{
              user.appScope === 'local-hub' ? 'Towne Square' : 'Global profile'
            }}</span>
            @if (user.bio) {
            <span class="bio">{{ user.bio }}</span>
            }
          </div>
          <otui-button size="sm" emphasis="outline" (action)="viewProfile(user)"
            >View profile</otui-button
          >
          <otui-button size="sm" (action)="startChat(user)">{{
            existingPeers().has(user.id) ? 'Continue conversation' : 'Message'
          }}</otui-button>
        </div>
        }
      </div>
      } @if (!searching() && searchQuery && searchResults().length === 0 &&
      searched()) {
      <div class="no-results">No users found</div>
      }
    </div>
  `,
  styles: [
    `
      .new-message-page {
        max-width: 600px;
        margin: 0 auto;
        padding: 1rem;
      }

      .page-header {
        display: flex;
        align-items: center;
        gap: 1rem;
        margin-bottom: 1.5rem;

        h1 {
          font-size: 1.5rem;
          font-weight: 700;
          margin: 0;
        }
      }

      .back-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border: none;
        background: var(--surface);
        border-radius: 50%;
        cursor: pointer;
        transition: background 0.2s;

        svg {
          width: 20px;
          height: 20px;
        }

        &:hover {
          background: var(--hover-bg);
        }
      }

      .search-section {
        margin-bottom: 1.5rem;
      }

      .search-input {
        width: 100%;
        padding: 12px 16px;
        font-size: 1rem;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface);
        color: var(--foreground);
        outline: none;

        &:focus {
          border-color: var(--primary);
        }

        &::placeholder {
          color: var(--muted);
        }
      }

      .loading,
      .no-results {
        text-align: center;
        padding: 2rem;
        color: var(--muted);
      }

      .user-result {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
        padding: 12px;
        border-radius: 8px;
      }

      .user-info {
        flex: 1 1 140px;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .name {
        font-weight: 600;
        font-size: 1rem;
      }

      .bio {
        font-size: 0.875rem;
        color: var(--muted);
        max-width: 300px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
  ],
})
export class NewMessageComponent implements OnDestroy {
  private authStateService = inject(AuthStateService);

  private chat = inject(OptomisitcTanukiAPIService);
  private profiles = inject(ProfileAPIService);
  private router = inject(Router);

  searchQuery = '';
  searchResults = signal<ProfileDto[]>([]);
  existingPeers = signal(new Set<string>());
  private searchOwner?: string;
  searching = signal(false);
  searched = signal(false);

  private searchTimeout?: ReturnType<typeof setTimeout>;

  private generation = 0;
  constructor() {
    const query = PickerContext.consume(
      this.router,
      this.authStateService.getUserData()?.profileId
    );
    if (query) this.onSearchChange(query);
  }

  @HostListener('window:ot:session-reset')
  resetSearch() {
    this.onSearchChange('');
    this.searchOwner = undefined;
    this.existingPeers.set(new Set());
  }

  ngOnDestroy() {
    this.generation++;
    clearTimeout(this.searchTimeout);
  }

  onSearchChange(query: string): void {
    const generation = ++this.generation;
    this.searchQuery = query;
    this.searchResults.set([]);
    const term = query.trim().toLowerCase();

    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }

    if (term.length < 2) {
      this.searchResults.set([]);
      this.searching.set(false);
      this.searched.set(false);
      return;
    }

    this.searching.set(true);
    this.searchTimeout = setTimeout(async () => {
      try {
        const actor = this.authStateService.getUserData();
        if (!actor?.profileId) return;
        const profileId = actor.profileId;
        const [results, conversations] = await Promise.all([
          firstValueFrom(
            this.profiles.profileControllerGetDiscoverableProfiles<
              ProfileDto[]
            >()
          ),
          firstValueFrom(this.chat.chatControllerGetConversations()).catch(
            () => []
          ),
        ]);
        if (
          generation !== this.generation ||
          this.authStateService.getUserData()?.profileId !== actor.profileId
        )
          return;
        const peers = new Set(
          conversations
            .filter(
              (c) =>
                c.type === 'direct' &&
                !c.isDeleted &&
                c.participants.length === 2 &&
                c.participants.includes(profileId)
            )
            .flatMap((c) =>
              c.participants.filter((id) => id !== actor.profileId)
            )
        );
        this.existingPeers.set(peers);
        this.searchOwner = actor.profileId;
        // A person can have both a global and an app profile. Preserve the
        // existing conversation first, then prefer the local identity.
        const rank = (p: ProfileDto) =>
          (peers.has(p.id) ? 2 : 0) + (p.appScope === 'local-hub' ? 1 : 0);
        const choices = new Map<string, ProfileDto>();
        for (const profile of results) {
          if (
            !profile.id ||
            profile.id === actor.profileId ||
            (profile.userId && profile.userId === actor.userId) ||
            (profile.appScope != null &&
              !['local-hub', 'global'].includes(profile.appScope)) ||
            !profile.profileName?.toLowerCase().includes(term)
          )
            continue;
          const key = profile.userId
            ? 'account-' + profile.userId
            : 'profile-' + profile.id;
          const previous = choices.get(key);
          if (!previous || rank(profile) > rank(previous))
            choices.set(key, profile);
        }
        this.searchResults.set([...choices.values()]);
      } catch (err) {
        if (generation !== this.generation) return;
        console.error('Search failed:', err);
        this.searchResults.set([]);
      } finally {
        if (generation === this.generation) {
          this.searching.set(false);
          this.searched.set(true);
        }
      }
    }, 300);
  }

  viewProfile(user: ProfileDto) {
    const owner = this.authStateService.getUserData()?.profileId;
    if (
      !owner ||
      owner !== this.searchOwner ||
      !this.searchResults().includes(user)
    )
      return;
    this.router.navigate(['/profile', user.id], {
      info: new PickerContext(owner, user.id, this.searchQuery),
    });
  }

  async startChat(user: ProfileDto): Promise<void> {
    const currentProfileId = this.authStateService.getUserData()?.profileId;
    if (
      !currentProfileId ||
      currentProfileId !== this.searchOwner ||
      !this.searchResults().includes(user)
    )
      return;
    const generation = this.generation;

    try {
      const conversation = await firstValueFrom(
        // The gateway resolves participants itself from the recipient; the
        // old participantIds body was never read (and is now rejected).
        this.chat.chatControllerGetOrCreateDirectChat({
          recipientProfileId: user.id,
        })
      );
      if (
        generation !== this.generation ||
        currentProfileId !== this.authStateService.getUserData()?.profileId
      )
        return;
      this.router.navigate(['/messages'], {
        queryParams: { conversation: conversation.id },
      });
    } catch (err) {
      console.error('Failed to start chat:', err);
    }
  }

  goBack(): void {
    this.router.navigate(['/messages']);
  }
}
