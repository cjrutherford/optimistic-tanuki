import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { Component, forwardRef } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { of, throwError } from 'rxjs';
import { MessageService } from '@optimistic-tanuki/message-ui';
import { CommunityMembersComponent } from './community-members.component';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  createOwnerConfirmStub,
  OwnerConfirmStub,
} from './owner-confirm.testing';
import { AuthService } from '../services/auth.service';
import { CommunityService } from '../services/community.service';

describe('CommunityMembersComponent', () => {
  let router: Router;
  let communityService: {
    getCommunity: jest.Mock;
    getCommunityMembers: jest.Mock;
    getCommunityManager: jest.Mock;
    appointManager: jest.Mock;
    revokeManager: jest.Mock;
    updateMemberRole: jest.Mock;
    removeMember: jest.Mock;
    inviteMember: jest.Mock;
    suspendMember: jest.Mock;
    reactivateMember: jest.Mock;
    approveMember: jest.Mock;
    rejectMember: jest.Mock;
    getMembershipAudit: jest.Mock;
  };
  let confirmStub: OwnerConfirmStub;
  let messageService: {
    addMessage: jest.Mock;
  };

  beforeEach(async () => {
    communityService = {
      getCommunity: jest
        .fn()
        .mockReturnValue(of({ id: 'community-1', ownerId: 'me' })),
      getCommunityMembers: jest.fn().mockReturnValue(
        of([
          {
            id: 'member-1',
            userId: 'user-1',
            profileId: 'profile-1',
            role: 'member',
            status: 'approved',
            joinedAt: new Date().toISOString(),
          },
        ])
      ),
      getCommunityManager: jest.fn().mockReturnValue(of(null)),
      appointManager: jest.fn().mockReturnValue(of({ profileId: 'profile-1' })),
      revokeManager: jest.fn().mockReturnValue(of(undefined)),
      updateMemberRole: jest.fn().mockReturnValue(of({})),
      removeMember: jest.fn().mockReturnValue(of(undefined)),
      inviteMember: jest.fn().mockReturnValue(of({})),
      suspendMember: jest.fn().mockReturnValue(of({})),
      reactivateMember: jest.fn().mockReturnValue(of({})),
      approveMember: jest.fn().mockReturnValue(of({})),
      rejectMember: jest.fn().mockReturnValue(of(undefined)),
      getMembershipAudit: jest.fn().mockReturnValue(
        of([
          {
            workspaceId: 'community-1',
            subjectId: 'profile-1',
            actorId: 'owner-1',
            actor: 'owner',
            action: 'suspend',
            from: 'active',
            to: 'suspended',
          },
        ])
      ),
    };

    messageService = {
      addMessage: jest.fn(),
    };
    confirmStub = createOwnerConfirmStub({ confirmed: true });

    TestBed.overrideComponent(CommunityMembersComponent, {
      set: {
        template: '<div></div>',
      },
    });

    await TestBed.configureTestingModule({
      imports: [CommunityMembersComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'community-1' }),
            },
          },
        },
        { provide: CommunityService, useValue: communityService },
        {
          provide: AuthService,
          useValue: { getSessionUser: () => ({ userId: 'me' }) },
        },
        { provide: MessageService, useValue: messageService },
        { provide: OwnerConfirmService, useValue: confirmStub },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    jest.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('loads manager state alongside community members', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    expect(communityService.getCommunityMembers).toHaveBeenCalledWith(
      'community-1'
    );
    expect(communityService.getCommunityManager).toHaveBeenCalledWith(
      'community-1'
    );
  });

  it('treats an unassigned manager as a normal empty state without an error toast', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.currentManager).toBeNull();
    expect(messageService.addMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Failed to load community manager.',
        type: 'error',
      })
    );
  });

  it('does not show an error toast when manager lookup returns not found', () => {
    communityService.getCommunityManager.mockReturnValue(
      throwError(() => ({ status: 404 }))
    );

    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.currentManager).toBeNull();
    expect(messageService.addMessage).not.toHaveBeenCalled();
  });

  it('appoints a community manager from the member governance surface', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;
    fixture.detectChanges();

    component.appointManager({
      userId: 'user-1',
      profileId: 'profile-1',
    });

    expect(communityService.appointManager).toHaveBeenCalledWith(
      'community-1',
      {
        userId: 'user-1',
        profileId: 'profile-1',
      }
    );
    expect(messageService.addMessage).toHaveBeenCalledWith({
      content: 'Community manager appointed successfully.',
      type: 'success',
    });
  });

  it('revokes the current community manager', () => {
    communityService.getCommunityManager.mockReturnValue(
      of({ userId: 'user-1', profileId: 'profile-1' })
    );

    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;
    fixture.detectChanges();

    component.revokeManager();

    expect(communityService.revokeManager).toHaveBeenCalledWith('community-1');
    expect(messageService.addMessage).toHaveBeenCalledWith({
      content: 'Community manager revoked successfully.',
      type: 'success',
    });
  });

  it('surfaces permission-aware manager appointment failures', () => {
    communityService.appointManager.mockReturnValue(
      throwError(() => ({
        error: {
          message: 'Permission denied: community.manage in app scope local-hub',
        },
      }))
    );

    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;
    fixture.detectChanges();

    component.appointManager({
      userId: 'user-1',
      profileId: 'profile-1',
    });

    expect(messageService.addMessage).toHaveBeenCalledWith({
      content: 'Permission denied: community.manage in app scope local-hub',
      type: 'error',
    });
  });

  it('normalizes lifecycle state and exposes only the permitted next action', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;

    expect(component.getLifecycleState({ status: 'approved' })).toBe('active');
    expect(component.getLifecycleAction({ status: 'approved' })).toBe(
      'suspend'
    );
    expect(component.getLifecycleAction({ status: 'suspended' })).toBe(
      'reactivate'
    );
    expect(component.getLifecycleAction({ status: 'revoked' })).toBeNull();
    expect(
      component.getLifecycleAction({ status: 'approved', role: 'owner' })
    ).toBeNull();
  });

  it('does not expose lifecycle mutations for the current community manager', () => {
    communityService.getCommunityManager.mockReturnValue(
      of({ userId: 'user-1', profileId: 'profile-1' })
    );

    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;
    fixture.detectChanges();

    expect(
      component.getLifecycleAction({
        status: 'approved',
        role: 'admin',
        profileId: 'profile-1',
      })
    ).toBeNull();
  });

  it('suspends an active member and reports success through the existing feedback surface', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;
    fixture.detectChanges();

    component.suspendMember({ id: 'member-1', status: 'approved' });

    expect(communityService.suspendMember).toHaveBeenCalledWith(
      'community-1',
      'member-1'
    );
    expect(messageService.addMessage).toHaveBeenCalledWith({
      content: 'Member suspended successfully.',
      type: 'success',
    });
  });

  it('does not offer or invoke a lifecycle mutation for a revoked member', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;

    component.suspendMember({ id: 'member-1', status: 'revoked' });
    component.reactivateMember({ id: 'member-1', status: 'revoked' });

    expect(communityService.suspendMember).not.toHaveBeenCalled();
    expect(communityService.reactivateMember).not.toHaveBeenCalled();
    expect(component.getLifecycleAction({ status: 'revoked' })).toBeNull();
  });

  it('approves a pending member and reloads', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    communityService.getCommunityMembers.mockClear();

    component.approveMember({ id: 'member-9', status: 'pending' as never });

    expect(communityService.approveMember).toHaveBeenCalledWith('member-9');
    expect(messageService.addMessage).toHaveBeenCalledWith({
      content: 'Member approved successfully.',
      type: 'success',
    });
    expect(communityService.getCommunityMembers).toHaveBeenCalled();
  });

  it('does not approve or reject a member who is not pending', async () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance;

    component.approveMember({ id: 'member-1', status: 'approved' as never });
    await component.rejectMember({
      id: 'member-1',
      status: 'approved' as never,
      profileId: 'profile-1',
    });

    expect(communityService.approveMember).not.toHaveBeenCalled();
    expect(communityService.rejectMember).not.toHaveBeenCalled();
  });

  it('reports a failed approval', () => {
    communityService.approveMember.mockReturnValue(
      throwError(() => ({ error: { message: 'nope' } }))
    );
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    fixture.componentInstance.approveMember({
      id: 'm',
      status: 'pending' as never,
    });

    expect(messageService.addMessage).toHaveBeenCalledWith({
      content: 'nope',
      type: 'error',
    });
  });

  it('rejects a pending member only after a confirm', async () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();
    const member = {
      id: 'member-9',
      status: 'pending' as never,
      profileId: 'p-9',
    };

    confirmStub.confirm.mockResolvedValueOnce({ confirmed: false });
    await fixture.componentInstance.rejectMember(member);
    expect(communityService.rejectMember).not.toHaveBeenCalled();

    await fixture.componentInstance.rejectMember(member);
    expect(communityService.rejectMember).toHaveBeenCalledWith('member-9');
  });

  it('loads a member-scoped audit reference into the existing surface', () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    const component = fixture.componentInstance as any;
    fixture.detectChanges();

    component.viewMembershipAudit({ id: 'member-1' });

    expect(communityService.getMembershipAudit).toHaveBeenCalledWith(
      'community-1',
      'member-1'
    );
    expect(component.auditMemberId).toBe('member-1');
    expect(component.membershipAudit).toEqual([
      expect.objectContaining({ action: 'suspend', to: 'suspended' }),
    ]);
  });

  it('removes a member only after a destructive confirm', async () => {
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    await fixture.componentInstance.removeMember({
      id: 'member-1',
      profileId: 'profile-1',
    } as never);

    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain', destructive: true })
    );
    expect(communityService.removeMember).toHaveBeenCalledWith(
      'community-1',
      'member-1'
    );
  });

  it('keeps the member when the confirm is declined', async () => {
    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    await fixture.componentInstance.removeMember({
      id: 'member-1',
      profileId: 'profile-1',
    } as never);

    expect(communityService.removeMember).not.toHaveBeenCalled();
  });

  it('shows a load error with retry instead of an empty list', () => {
    communityService.getCommunityMembers.mockReturnValue(
      throwError(() => ({ error: { message: 'boom' } }))
    );
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.loadError).toBe('boom');
    expect(fixture.componentInstance.loading).toBe(false);
  });
});

@Component({
  selector: 'otui-text-input',
  standalone: true,
  template: '',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TextInputStub),
      multi: true,
    },
  ],
})
class TextInputStub {
  writeValue(): void {
    /* stub */
  }
  registerOnChange(): void {
    /* stub */
  }
  registerOnTouched(): void {
    /* stub */
  }
}

describe('CommunityMembersComponent ownership', () => {
  const pendingMember = {
    id: 'member-9',
    userId: 'user-9',
    profileId: 'profile-9',
    role: 'member',
    status: 'pending',
    joinedAt: new Date().toISOString(),
  };
  let service: Record<string, jest.Mock>;

  const open = async (ownerId: string) => {
    service = {
      getCommunity: jest.fn().mockReturnValue(of({ id: 'c1', ownerId })),
      getCommunityMembers: jest.fn().mockReturnValue(of([pendingMember])),
      getCommunityManager: jest.fn().mockReturnValue(of(null)),
      approveMember: jest.fn().mockReturnValue(of({})),
      rejectMember: jest.fn().mockReturnValue(of(undefined)),
      suspendMember: jest.fn().mockReturnValue(of({})),
      updateMemberRole: jest.fn().mockReturnValue(of({})),
      revokeManager: jest.fn().mockReturnValue(of(undefined)),
    };
    await TestBed.configureTestingModule({
      imports: [CommunityMembersComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'c1' }) } },
        },
        { provide: CommunityService, useValue: service },
        { provide: MessageService, useValue: { addMessage: jest.fn() } },
        {
          provide: OwnerConfirmService,
          useValue: createOwnerConfirmStub({ confirmed: true }),
        },
        {
          provide: AuthService,
          useValue: { getSessionUser: () => ({ userId: 'me' }) },
        },
      ],
    }).compileComponents();
    TestBed.overrideComponent(CommunityMembersComponent, {
      remove: { imports: [TextInputComponent] },
      add: { imports: [TextInputStub] },
    });
    const fixture = TestBed.createComponent(CommunityMembersComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };
  const labels = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('otui-button')).map((b) =>
      b.textContent?.trim()
    );

  it('offers the owner Approve and Reject, not role changes, on a pending member', async () => {
    const fixture = await open('me');
    const found = labels(fixture.nativeElement);
    expect(found).toEqual(
      expect.arrayContaining(['Approve', 'Reject', 'View audit'])
    );
    expect(found).not.toContain('Make Admin');
  });

  it('shows the note and only View audit to a user who does not own it', async () => {
    const fixture = await open('someone-else');
    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.canManage).toBe(false);
    expect(el.querySelector('[data-testid="not-owner-note"]')).not.toBeNull();
    expect(labels(el)).toEqual(['Back to community', 'View audit']);
  });

  it('never calls the service for a mutation when the user does not own it', async () => {
    const fixture = await open('someone-else');
    const component = fixture.componentInstance;
    const pending = {
      id: 'member-9',
      status: 'pending' as never,
      profileId: 'p',
    };
    component.approveMember(pending);
    await component.rejectMember(pending);
    component.suspendMember({ ...pending, status: 'approved' as never });
    component.updateRole(pending as never, 'admin');
    component.revokeManager();
    expect(service['approveMember']).not.toHaveBeenCalled();
    expect(service['rejectMember']).not.toHaveBeenCalled();
    expect(service['suspendMember']).not.toHaveBeenCalled();
    expect(service['updateMemberRole']).not.toHaveBeenCalled();
    expect(service['revokeManager']).not.toHaveBeenCalled();
  });
});
