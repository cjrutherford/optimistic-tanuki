import { OwnerAccessService } from '../services/owner-access.service';
import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError, Subject } from 'rxjs';
import { LeadStatus } from '@optimistic-tanuki/ui-models';

import { ContactLeadsManagementComponent } from './contact-leads-management.component';
import { ContactLeadsService } from '../services/contact-leads.service';
import { OperatorQueueService } from '../services/operator-queue.service';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';

describe('ContactLeadsManagementComponent', () => {
  const contactLeadsService = {
    getLeads: jest.fn(),
    updateLead: jest.fn(),
    respondToLead: jest.fn(),
  };
  const operatorQueueService = {
    getQueueByDomain: jest.fn(),
  };
  let storage: Record<string, string>;
  let confirmStub: OwnerConfirmStub;

  beforeEach(async () => {
    jest.clearAllMocks();
    storage = {};
    const storagePrototype = Object.getPrototypeOf(
      window.localStorage
    ) as Storage;
    jest
      .spyOn(storagePrototype, 'getItem')
      .mockImplementation((key: unknown) => storage[String(key)] ?? null);
    jest
      .spyOn(storagePrototype, 'setItem')
      .mockImplementation((key: unknown, value: unknown) => {
        storage[String(key)] = String(value);
      });
    contactLeadsService.getLeads.mockReturnValue(
      of([
        {
          id: 'lead-1',
          name: 'Acme Co',
          email: 'ops@acme.test',
          phone: '',
          company: 'Acme',
          appScope: 'business-site',
          status: LeadStatus.NEW,
          source: 'local',
          value: 0,
          notes: 'Requested onboarding support',
          isAutoDiscovered: false,
          createdAt: '2026-06-28T09:00:00.000Z',
          updatedAt: '2026-06-29T09:00:00.000Z',
          nextFollowUp: '2026-06-30',
          contactSubject: 'Need help launching',
          contactMessage: 'We need help getting our site live this week.',
          contactSourceLabel: 'Business Site Contact',
        },
        {
          id: 'lead-2',
          name: 'Northwind',
          email: 'hello@northwind.test',
          phone: '555-1000',
          company: 'Northwind',
          appScope: 'client-interface',
          status: LeadStatus.CONTACTED,
          source: 'referral',
          value: 1200,
          notes: 'Warm referral',
          assignedTo: 'ops-1',
          isAutoDiscovered: false,
          createdAt: '2026-07-02T09:00:00.000Z',
          updatedAt: '2026-07-03T09:00:00.000Z',
          lastRespondedAt: '2026-07-03T10:00:00.000Z',
          nextFollowUp: '2026-07-06',
          contactSubject: 'Pricing request',
          contactMessage: 'Can you share pricing?',
          contactSourceLabel: 'Client Interface Contact',
        },
      ])
    );
    contactLeadsService.updateLead.mockImplementation(
      (_id: string, dto: Record<string, unknown>) =>
        of({
          id: 'lead-1',
          name: 'Acme Co',
          email: 'ops@acme.test',
          phone: '',
          company: 'Acme',
          appScope: 'business-site',
          status: dto['status'] ?? LeadStatus.NEW,
          source: 'local',
          value: 0,
          notes: String(dto['notes'] ?? 'Requested onboarding support'),
          assignedTo: (dto['assignedTo'] as string | undefined) ?? 'ops-1',
          isAutoDiscovered: false,
          createdAt: '2026-06-28T09:00:00.000Z',
          updatedAt: '2026-07-04T09:00:00.000Z',
          nextFollowUp:
            (dto['nextFollowUp'] as string | undefined) ?? '2026-07-06',
          contactSubject: 'Need help launching',
          contactMessage: 'We need help getting our site live this week.',
          contactSourceLabel: 'Business Site Contact',
        })
    );
    contactLeadsService.respondToLead.mockReturnValue(
      of({
        lead: {
          id: 'lead-1',
          name: 'Acme Co',
          email: 'ops@acme.test',
          phone: '',
          company: 'Acme',
          appScope: 'business-site',
          status: LeadStatus.CONTACTED,
          source: 'local',
          value: 0,
          notes: 'Requested onboarding support',
          isAutoDiscovered: false,
          createdAt: '2026-06-28T09:00:00.000Z',
          updatedAt: '2026-07-04T09:00:00.000Z',
          lastRespondedAt: '2026-07-04T09:30:00.000Z',
          nextFollowUp: '2026-07-06',
          contactSubject: 'Need help launching',
          contactMessage: 'We need help getting our site live this week.',
          contactSourceLabel: 'Business Site Contact',
        },
        delivery: {
          success: true,
        },
      })
    );
    operatorQueueService.getQueueByDomain.mockReturnValue(
      of([
        {
          id: 'crm-leads-new',
          domain: 'CRM',
          kind: 'lead-first-response',
          severity: 'high',
          title: 'New leads need first response',
          detail: '1 lead is still marked new.',
          route: '/dashboard/contacts',
          status: 'pending',
          sourceTimestamp: '2026-07-01T09:00:00.000Z',
          tags: ['crm'],
        },
      ])
    );

    confirmStub = createOwnerConfirmStub();
    await TestBed.configureTestingModule({
      imports: [ContactLeadsManagementComponent, RouterTestingModule],
      providers: [
        { provide: OwnerAccessService, useValue: { can: () => true } },
        { provide: ContactLeadsService, useValue: contactLeadsService },
        { provide: OperatorQueueService, useValue: operatorQueueService },
        { provide: OwnerConfirmService, useValue: confirmStub },
      ],
    }).compileComponents();
  });

  it('renders the shared CRM queue on the leads workspace', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Lead work queue');
    expect(fixture.nativeElement.textContent).toContain(
      'New leads need first response'
    );
  });

  it('renders CRM workspace metrics, analytics, and sla-focused queue sections', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Overdue follow-up');
    expect(text).toContain('Source analytics');
    expect(text).toContain('Assignment queues');
    expect(fixture.componentInstance.tableLeads.map((l) => l.name)).toContain(
      'Acme Co'
    );
  });

  it('uses the server HAI deadline and first personal response to classify acknowledgment', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const lead = {
      ...component.leads[0],
      appScope: 'hai',
      dueAt: '2026-09-25T21:00:00.000Z',
      firstPersonalResponseAt: null,
    };
    expect(component.slaLabel(lead)).toBe('Overdue');
    expect(component.formatEastern(lead.dueAt)).toContain('EDT');
    expect(
      component.slaLabel({
        ...lead,
        firstPersonalResponseAt: '2026-09-25T20:55:00.000Z',
      })
    ).toBe('Met');
    expect(
      component.slaLabel({
        ...lead,
        firstPersonalResponseAt: '2026-09-25T21:05:00.000Z',
      })
    ).toBe('Missed');
    component.leads = [lead];
    expect(component.staleNewLeads()).toHaveLength(1);
  });

  it('applies and persists CRM view presets', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.applyViewPreset('stale');

    expect(component.activeViewPreset).toBe('stale');
    expect(component.filters.status).toBe(LeadStatus.NEW);
    expect(storage['owner-console.crm-workspace.view']).toBe('stale');
  });

  it('restores a saved CRM view preset from local storage', () => {
    storage['owner-console.crm-workspace.view'] = 'assigned';

    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.activeViewPreset).toBe('assigned');
    expect(component.queueFilter).toBe('assigned');
  });

  it('applies a response template to the selected lead', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.selectLead(component.leads[0]);
    component.applyResponseTemplate('first-touch');

    expect(component.responseModel.subject).toContain('Acme Co');
    expect(component.responseModel.message).toContain(
      'Thanks for reaching out'
    );
  });

  it('builds an interaction timeline for the selected lead', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.selectLead(component.leads[0]);

    expect(component.interactionTimeline().map((item) => item.kind)).toEqual([
      'created',
      'updated',
      'follow-up',
    ]);
  });

  it('has a plain page header and no hero banner', () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('ot-owner-page-header')).not.toBeNull();
    expect(el.querySelector('.hero')).toBeNull();
  });

  it('shows an error with Retry when leads fail to load, and no zero counts', () => {
    contactLeadsService.getLeads.mockReturnValue(throwError(() => new Error()));
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('ot-owner-state[kind="error"]')).not.toBeNull();
    expect(el.textContent).toContain('Retry');
    expect(el.querySelector('.stat-card strong')?.textContent?.trim()).toBe(
      '—'
    );

    contactLeadsService.getLeads.mockReturnValue(of([]));
    (
      el.querySelector('ot-owner-state[kind="error"] button') as HTMLElement
    ).click();

    expect(fixture.componentInstance.loadError).toBeNull();
    expect(contactLeadsService.getLeads).toHaveBeenCalledTimes(2);
  });

  it('shows an error, not an empty queue, when the CRM queue fails', () => {
    operatorQueueService.getQueueByDomain.mockReturnValue(
      throwError(() => new Error())
    );
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.queueError).toBe(
      'The CRM queue could not be loaded.'
    );
    expect(fixture.nativeElement.textContent).toContain(
      'The CRM queue could not be loaded.'
    );
  });

  it('confirms saving and replying with a plain confirmation, and does nothing on cancel', async () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.selectLead(component.leads[0]);
    contactLeadsService.updateLead.mockReturnValue(of(component.leads[0]));

    await component.saveLead();
    await component.respondToLead();

    expect(confirmStub.confirm).toHaveBeenCalledTimes(2);
    expect(confirmStub.confirm).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ level: 'plain' })
    );
    expect(confirmStub.confirm).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ level: 'plain' })
    );
    expect(contactLeadsService.respondToLead).toHaveBeenCalledTimes(1);

    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    contactLeadsService.updateLead.mockClear();
    contactLeadsService.respondToLead.mockClear();
    await component.saveLead();
    await component.respondToLead();

    expect(contactLeadsService.updateLead).not.toHaveBeenCalled();
    expect(contactLeadsService.respondToLead).not.toHaveBeenCalled();
  });

  it('reports a failed save instead of staying silent', async () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.selectLead(component.leads[0]);
    contactLeadsService.updateLead.mockReturnValue(
      throwError(() => ({ error: { message: 'Nope' } }))
    );

    await component.saveLead();

    expect(component.saveStatus).toBe('Nope');
  });
  it('prevents duplicate replies and unlocks after a failed send', async () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.selectLead(component.leads[0]);
    const pending = new Subject();
    contactLeadsService.respondToLead.mockClear().mockReturnValueOnce(pending);
    await Promise.all([component.respondToLead(), component.respondToLead()]);
    expect(contactLeadsService.respondToLead).toHaveBeenCalledTimes(1);
    pending.error(new Error('offline'));
    expect(component.busy).toBe(false);
    expect(component.responseStatus).toContain('Check the lead history');
    await component.respondToLead();
    expect(contactLeadsService.respondToLead).toHaveBeenCalledTimes(2);
  });

  it('blocks writes before confirmation for read-only access', async () => {
    const fixture = TestBed.createComponent(ContactLeadsManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.selectLead(component.leads[0]);
    jest.spyOn(component.access, 'can').mockReturnValue(false);
    await component.saveLead();
    await component.respondToLead();
    expect(confirmStub.confirm).not.toHaveBeenCalled();
  });
});
