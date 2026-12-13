import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

// Unowned legacy keys stay untouched. A browser cannot establish who wrote them.
function key(exerciseId: string, profileId: string, offeringId: string) {
  return (
    'learning:challenge-code:v2:' +
    JSON.stringify([profileId, offeringId, exerciseId])
  );
}

@Injectable({ providedIn: 'root' })
export class CodeDraftStore {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** The saved draft, or null when there is none or storage is unavailable. */
  read(
    exerciseId: string,
    profileId?: string,
    offeringId?: string
  ): string | null {
    if (!this.isBrowser || !profileId || !offeringId) return null;
    try {
      return (
        globalThis.localStorage?.getItem(
          key(exerciseId, profileId, offeringId)
        ) ?? null
      );
    } catch {
      // Private browsing and blocked storage both throw. A missing draft is
      // not worth breaking the lesson over.
      return null;
    }
  }

  write(
    exerciseId: string,
    code: string,
    profileId?: string,
    offeringId?: string
  ): void {
    if (!this.isBrowser || !profileId || !offeringId) return;
    try {
      globalThis.localStorage?.setItem(
        key(exerciseId, profileId, offeringId),
        code
      );
    } catch {
      /* storage full or blocked; the lesson still works */
    }
  }

  clear(exerciseId: string, profileId?: string, offeringId?: string): void {
    if (!this.isBrowser || !profileId || !offeringId) return;
    try {
      globalThis.localStorage?.removeItem(
        key(exerciseId, profileId, offeringId)
      );
    } catch {
      /* nothing to do */
    }
  }
}
