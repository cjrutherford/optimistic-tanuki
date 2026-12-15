import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ConfigurationDto, PriceBreakdown } from '../services/hardware.service';

@Injectable({
  providedIn: 'root',
})
export class ConfiguratorStateService {
  private readonly draftKey = 'hai-system-configurator-draft';
  private readonly checkoutKey = 'hai-system-configurator-checkout';
  private readonly platformId = inject(PLATFORM_ID);

  readonly draft = signal<ConfigurationDto | null>(this.readDraft());
  readonly priceBreakdown = signal<PriceBreakdown | null>(null);
  constructor() {
    // A preview never needs a previous visitor's shipping address.
    if (this.isBrowser())
      try {
        localStorage.removeItem(this.checkoutKey);
      } catch {
        /* memory-only session */
      }
  }

  setDraft(draft: ConfigurationDto): void {
    this.draft.set(draft);
    if (this.isBrowser()) {
      try {
        localStorage.setItem(this.draftKey, JSON.stringify(draft));
      } catch {
        /* memory-only session */
      }
    }
  }

  patchDraft(patch: Partial<ConfigurationDto>): void {
    const next = {
      ...(this.draft() || {
        chassisId: '',
        chassisType: '',
        useCase: '',
        cpuId: '',
        ramId: '',
        storageIds: [],
      }),
      ...patch,
    };
    this.setDraft(next);
  }

  setPriceBreakdown(price: PriceBreakdown | null): void {
    this.priceBreakdown.set(price);
  }

  clear(): void {
    this.draft.set(null);
    this.priceBreakdown.set(null);

    if (this.isBrowser()) {
      try {
        localStorage.removeItem(this.draftKey);
      } catch {
        /* memory-only session */
      }
    }
  }

  private readDraft(): ConfigurationDto | null {
    if (!this.isBrowser()) {
      return null;
    }

    try {
      const d = JSON.parse(localStorage.getItem(this.draftKey) || 'null');
      if (
        !d ||
        typeof d.chassisId !== 'string' ||
        !Array.isArray(d.storageIds) ||
        !d.storageIds.every((id: unknown) => typeof id === 'string')
      )
        return null;
      return {
        chassisId: d.chassisId,
        chassisType: d.chassisType,
        useCase: d.useCase,
        cpuId: d.cpuId,
        ramId: d.ramId,
        storageIds: d.storageIds,
        gpuId: d.gpuId,
      };
    } catch {
      return null;
    }
  }

  private isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }
}
