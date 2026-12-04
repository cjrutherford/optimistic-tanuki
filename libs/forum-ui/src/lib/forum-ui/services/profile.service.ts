import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthStateService } from './auth-state.service';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/profile-ui-data-access';

export interface UserProfile {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  email: string;
  avatar?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ForumAuthor {
  id: string;
  displayName: string;
  avatarUrl?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  private readonly profiles = inject(OptomisitcTanukiAPIService);

  constructor(private authState: AuthStateService) {}

  getCurrentUserProfile(): UserProfile | null {
    const user = this.authState.getCurrentUser();
    if (!user) return null;

    // Return a mock profile based on the current user token
    // In a real app, this would fetch from the profile service
    return {
      id: user.profileId || user.sub || '',
      userId: user.userId || user.sub || '',
      username: user.preferred_username || user.email || 'user',
      displayName: user.name || user.preferred_username || user.email || 'User',
      email: user.email || '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  private readonly authorCache = new Map<string, Promise<ForumAuthor | null>>();

  /**
   * Resolves author profiles for the given ids with one batched request for
   * the ids not seen before. Results (including misses) are cached per id, so
   * a thread with many replies by one author never refetches.
   */
  async resolveAuthors(
    profileIds: string[]
  ): Promise<Record<string, ForumAuthor | null>> {
    const ids = [...new Set(profileIds.filter((id) => !!id))];
    const missing = ids.filter((id) => !this.authorCache.has(id));
    if (missing.length > 0) {
      const batch = firstValueFrom(
        this.profiles.profileControllerGetProfilesByIds<
          { id: string; profileName?: string; profilePic?: string }[]
        >({ ids: missing })
      );
      for (const id of missing) {
        this.authorCache.set(
          id,
          batch
            .then((rows) => {
              const row = (rows ?? []).find((r) => r.id === id);
              return row
                ? {
                    id,
                    displayName: row.profileName || '',
                    avatarUrl: row.profilePic || undefined,
                  }
                : null;
            })
            .catch(() => {
              this.authorCache.delete(id);
              return null;
            })
        );
      }
    }
    const result: Record<string, ForumAuthor | null> = {};
    await Promise.all(
      ids.map(async (id) => {
        result[id] = (await this.authorCache.get(id)) ?? null;
      })
    );
    return result;
  }

  // NOTE: getUserProfile (GET /api/profile/users/:id) was removed — the
  // route never existed and nothing called it.

  async updateProfile(
    profileId: string,
    updates: Partial<UserProfile>
  ): Promise<UserProfile> {
    return firstValueFrom(
      this.profiles.profileControllerUpdateProfile<UserProfile>(
        profileId,
        updates
      )
    );
  }
}
