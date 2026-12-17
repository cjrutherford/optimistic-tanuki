import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, ActivatedRoute, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { ManageGroupsComponent } from './manage-groups.component';
import { CommunityService } from '../services/community.service';

it('shows owner controls by profile and uses slugs in community navigation', async () => {
  const group = {
    id: 'uuid',
    name: 'Trial',
    slug: 'trial',
    ownerId: 'account',
    ownerProfileId: 'actor',
    memberCount: 1,
  };
  TestBed.configureTestingModule({
    imports: [ManageGroupsComponent],
    providers: [
      provideRouter([]),
      {
        provide: CommunityService,
        useValue: { getUserCommunities: async () => [group] },
      },
      {
        provide: ActivatedRoute,
        useValue: { data: of({ currentUserId: 'actor' }) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ManageGroupsComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const paths = fixture.debugElement
    .queryAll(By.directive(RouterLink))
    .map((link) => link.injector.get(RouterLink).urlTree?.toString());
  expect(paths).toEqual([
    '/communities/trial/posts',
    '/communities/manage/trial',
    '/communities/manage/trial/members',
  ]);
  expect(fixture.nativeElement.textContent).toContain('Delete');
  expect(fixture.nativeElement.textContent).not.toContain('Leave');
  expect(
    fixture.componentInstance.isOwner({
      ...group,
      ownerProfileId: 'other',
      ownerId: 'actor',
    } as any)
  ).toBe(false);
});
