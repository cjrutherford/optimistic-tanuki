import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import type { ColDef } from '@optimistic-tanuki/ag-grid-ui';
import {
  OwnerConfirmService,
  OwnerDataTableComponent,
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import {
  StatocystAccount,
  StatocystAdminAccountDetail,
  StatocystService,
} from '@optimistic-tanuki/statocyst-data-access';

/**
 * Statocyst → accounts. Search the accounts, open one to see its devices and a
 * summary of its libraries (never the settings), and revoke a device after a
 * confirmation. The routes behind it are owner-only.
 */
@Component({
  selector: 'app-statocyst-admin-page',
  standalone: true,
  imports: [
    CommonModule,
    OwnerPageHeaderComponent,
    OwnerFilterBarComponent,
    OwnerDataTableComponent,
    OwnerStateComponent,
  ],
  templateUrl: './statocyst-admin-page.component.html',
  styleUrls: ['./statocyst-admin-page.component.scss'],
})
export class StatocystAdminPageComponent {
  private readonly statocyst = inject(StatocystService);
  private readonly confirm = inject(OwnerConfirmService);

  readonly columns: ColDef[] = [
    { headerName: 'Email', field: 'email', flex: 2, minWidth: 220 },
    { headerName: 'Name', field: 'displayName', flex: 1, minWidth: 140 },
    { headerName: 'Last seen', field: 'lastSeenAt', minWidth: 180 },
  ];

  readonly rows = signal<StatocystAccount[] | null>(null);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly loadError = signal<string | null>(null);
  readonly detail = signal<StatocystAdminAccountDetail | null>(null);
  readonly detailError = signal('');
  readonly message = signal('');
  readonly search = signal('');

  constructor() {
    void this.load();
  }

  get lastPage(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize()));
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    this.rows.set(null);
    try {
      const result = await this.statocyst.adminListAccounts(
        this.search(),
        this.page()
      );
      this.rows.set(result.items);
      this.total.set(result.total);
      this.pageSize.set(result.pageSize);
    } catch {
      this.loadError.set('Accounts could not be loaded.');
    }
  }

  onSearch(text: string): void {
    this.search.set(text);
    this.page.set(1);
    void this.load();
  }

  goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.lastPage));
    void this.load();
  }

  async open(account: StatocystAccount): Promise<void> {
    this.detailError.set('');
    this.message.set('');
    try {
      this.detail.set(await this.statocyst.adminGetAccount(account.id));
    } catch {
      this.detail.set(null);
      this.detailError.set('The account could not be loaded.');
    }
  }

  async revoke(deviceId: string, name: string): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Revoke device',
      body: `${name} will lose access to this account's sync until it registers again.`,
      confirmLabel: 'Revoke device',
      destructive: true,
    });
    if (!confirmed) return;
    this.detailError.set('');
    try {
      const revoked = await this.statocyst.adminRevokeDevice(deviceId);
      const current = this.detail();
      if (current) {
        this.detail.set({
          ...current,
          devices: current.devices.map((d) =>
            d.id === deviceId ? { ...d, revokedAt: revoked.revokedAt } : d
          ),
        });
      }
      this.message.set(`${name} was revoked.`);
    } catch {
      this.detailError.set('The device could not be revoked.');
    }
  }
}
