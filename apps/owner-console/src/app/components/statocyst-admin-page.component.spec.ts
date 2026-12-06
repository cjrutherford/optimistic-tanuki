import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import { StatocystService } from '@optimistic-tanuki/statocyst-data-access';
import { StatocystAdminPageComponent } from './statocyst-admin-page.component';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';

const account = (over = {}) => ({
  id: 'a1',
  userId: 'u1',
  profileId: null,
  email: 'ann@example.com',
  displayName: 'Ann',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  lastSeenAt: '2026-01-02T00:00:00.000Z',
  ...over,
});
const device = (over = {}) => ({
  id: 'd1',
  accountId: 'a1',
  deviceKey: 'k',
  name: 'Pixel',
  platform: 'android',
  appVersion: '2.3.5',
  createdAt: '2026-01-01T00:00:00.000Z',
  lastSeenAt: '2026-01-02T00:00:00.000Z',
  revokedAt: null,
  ...over,
});

describe('StatocystAdminPageComponent', () => {
  let fixture: ComponentFixture<StatocystAdminPageComponent>;
  let component: StatocystAdminPageComponent;
  let api: {
    adminListAccounts: jest.Mock;
    adminGetAccount: jest.Mock;
    adminRevokeDevice: jest.Mock;
  };
  let confirmStub: OwnerConfirmStub;

  beforeEach(async () => {
    api = {
      adminListAccounts: jest.fn().mockResolvedValue({
        items: [account()],
        page: 1,
        pageSize: 25,
        total: 1,
      }),
      adminGetAccount: jest.fn().mockResolvedValue({
        account: account(),
        devices: [device()],
        libraries: [
          {
            serverId: 'srv',
            name: 'Home',
            urls: [{ url: 'https://jf.example.com', type: 'public' }],
            version: 2,
            deletedAt: null,
          },
        ],
      }),
      adminRevokeDevice: jest
        .fn()
        .mockResolvedValue(device({ revokedAt: '2026-02-01T00:00:00.000Z' })),
    };
    confirmStub = createOwnerConfirmStub({ confirmed: true });
    await TestBed.configureTestingModule({
      imports: [StatocystAdminPageComponent],
      providers: [
        { provide: StatocystService, useValue: api },
        { provide: OwnerConfirmService, useValue: confirmStub },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(StatocystAdminPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads accounts and searches from page one', async () => {
    expect(api.adminListAccounts).toHaveBeenCalledWith('', 1);
    component.page.set(3);
    component.onSearch('ann');
    expect(api.adminListAccounts).toHaveBeenLastCalledWith('ann', 1);
  });

  it('shows an error state when the list fails', async () => {
    api.adminListAccounts.mockRejectedValue(new Error('down'));
    await component.load();
    expect(component.loadError()).toBe('Accounts could not be loaded.');
  });

  it('opens an account and renders devices and library summaries', async () => {
    await component.open(account());
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Pixel');
    expect(text).toContain('Home');
    expect(text).toContain('https://jf.example.com');
    expect(api.adminGetAccount).toHaveBeenCalledWith('a1');
  });

  it('revokes only after confirmation', async () => {
    await component.open(account());
    confirmStub.confirm.mockResolvedValueOnce({ confirmed: false });
    await component.revoke('d1', 'Pixel');
    expect(api.adminRevokeDevice).not.toHaveBeenCalled();

    await component.revoke('d1', 'Pixel');
    expect(confirmStub.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({ destructive: true })
    );
    expect(api.adminRevokeDevice).toHaveBeenCalledWith('d1');
    expect(component.detail()?.devices[0].revokedAt).toBe(
      '2026-02-01T00:00:00.000Z'
    );
    expect(component.message()).toBe('Pixel was revoked.');
  });

  it('reports a failed revoke and keeps the device active', async () => {
    await component.open(account());
    api.adminRevokeDevice.mockRejectedValue(new Error('x'));
    await component.revoke('d1', 'Pixel');
    expect(component.detailError()).toBe('The device could not be revoked.');
    expect(component.detail()?.devices[0].revokedAt).toBeNull();
  });
});
