import { Injectable, inject } from '@angular/core';
import { AuthStateService } from './auth-state.service';

type Entry = { id: string; viewedAt: number };

@Injectable({ providedIn: 'root' })
export class WatchHistory {
  private readonly auth = inject(AuthStateService);
  private key() {
    const profile = this.auth.getDecodedTokenValue()?.profileId;
    return profile ? 'signal-house.history.' + profile : null;
  }
  read(): Entry[] | null {
    const key = this.key();
    if (!key) return null;
    try {
      const items = JSON.parse(sessionStorage.getItem(key) ?? 'null');
      return Array.isArray(items)
        ? items
            .filter(
              (row) =>
                typeof row?.id === 'string' &&
                /^[a-f0-9-]{36}$/.test(row.id) &&
                Number.isFinite(row.viewedAt)
            )
            .slice(0, 20)
        : null;
    } catch {
      return null;
    }
  }
  set(entries: Entry[] | null): boolean {
    const key = this.key();
    if (!key) return false;
    try {
      if (entries === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(entries));
      return true;
    } catch {
      return false;
    }
  }
  record(id: string) {
    const entries = this.read();
    if (entries)
      this.set(
        [
          { id, viewedAt: Date.now() },
          ...entries.filter((e) => e.id !== id),
        ].slice(0, 20)
      );
  }
}
