import { CustomerAuthService } from './services/customer-auth.service';
import { FieldFlowSyncService } from './services/field-flow-sync.service';
import { effect, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { StateMessageComponent } from '@optimistic-tanuki/common-ui';
import { RouterModule } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { BrandConfigService } from '@optimistic-tanuki/whitebox-brand-config';
import { FieldFlowApiService } from './services/field-flow-api.service';

@Component({
  imports: [RouterModule, HeaderComponent, StateMessageComponent],
  selector: 'flow-root',
  standalone: true,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  private readonly brandConfig = inject(BrandConfigService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly apiService = inject(FieldFlowApiService);

  private readonly auth = inject(CustomerAuthService);
  readonly sync = inject(FieldFlowSyncService);
  constructor() {
    effect(() => {
      const tenant = this.brandConfig.resolvedBrand()?.id;
      const user = this.auth.currentUser()?.userId;
      untracked(() => {
        this.sync.setCustomer(tenant, user);
        this.apiService.activeBooking?.set(null);
        this.apiService.currentJob?.set(null);
      });
    });
  }
  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.apiService.initializeTenant().subscribe({ error: () => undefined });
    }
  }

  get title(): string {
    return this.brandConfig.getAppTitle();
  }
}
