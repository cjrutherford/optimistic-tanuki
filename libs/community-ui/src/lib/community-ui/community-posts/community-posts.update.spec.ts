import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { OptomisitcTanukiAPIService as SocialAPIService } from '@optimistic-tanuki/social-data-access';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { PostComponent } from '@optimistic-tanuki/social-ui';
import { CommunityPostsComponent } from './community-posts.component';
import { CommunityService } from '../services/community.service';

interface CommunityServiceDouble {
  getCurrentUserProfile: () => Promise<unknown>;
  findBySlug: () => Promise<unknown>;
  getCommunityPosts: () => Promise<unknown[]>;
  getProfilesByIds: () => Promise<unknown[]>;
  updatePost: jest.Mock;
}

describe('CommunityPostsComponent post editing', () => {
  let fixture: ComponentFixture<CommunityPostsComponent>;
  let service: CommunityServiceDouble;
  const postFixture = {
    id: 'community-post-1',
    profileId: 'selected-profile-1',
    userId: 'account-1',
    title: 'A post',
    content: 'Body',
    comments: [
      {
        id: 'reply',
        profileId: 'selected-profile-1',
        content: 'Saved reply',
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
  };

  beforeEach(async () => {
    service = {
      getCurrentUserProfile: async () => ({
        id: 'selected-profile-1',
        userId: 'account-1',
        profileName: 'Selected profile',
        profilePic: '',
      }),
      findBySlug: async () => ({
        id: 'community-1',
        name: 'Community',
        ownerId: 'account-owner',
        ownerProfileId: 'profile-owner',
        ownerIds: [],
      }),
      getCommunityPosts: async () => [postFixture],
      getProfilesByIds: async () => [
        { id: 'selected-profile-1', profileName: 'Me', profilePic: '' },
      ],
      updatePost: jest.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [
        CommunityPostsComponent,
        RouterTestingModule,
        HttpClientTestingModule,
      ],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'community-slug' } } },
        },
        { provide: CommunityService, useValue: service },
        {
          provide: SocialAPIService,
          useValue: {
            socialControllerGetReactionsByPost: () => of([]),
            socialControllerGetUserReaction: () => of(null),
            socialControllerFindVotes: () => of([]),
          },
        },
        { provide: API_BASE_URL, useValue: 'http://localhost:3000' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CommunityPostsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  const postComponent = () =>
    fixture.debugElement.query(By.directive(PostComponent))
      .componentInstance as PostComponent;

  it('passes saved comments and their authors through to the post', () => {
    expect(postComponent().comments).toEqual(postFixture.comments);
    expect(postComponent().availableProfiles['selected-profile-1'].name).toBe(
      'Me'
    );
  });

  it('persists an edit emitted by the post, replaces it and closes the editor', async () => {
    service.updatePost.mockResolvedValue({
      ...postFixture,
      title: 'Edited',
      content: 'New body',
    });
    const post = postComponent();
    post.startEdit();
    post.editTitle = 'Edited';
    post.editContent = 'New body';
    post.saveEdit();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(service.updatePost).toHaveBeenCalledWith('community-post-1', {
      title: 'Edited',
      content: 'New body',
    });
    const component = fixture.componentInstance;
    expect(component.posts()[0].title).toBe('Edited');
    expect(component.getPostSaveState('community-post-1').status).toBe('saved');
    expect(postComponent().isEditing).toBe(false);
  });

  it('keeps the editor open and shows an error when saving fails', async () => {
    service.updatePost.mockRejectedValue(new Error('forbidden'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const post = postComponent();
    post.startEdit();
    post.editTitle = 'Edited';
    post.saveEdit();
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.posts()[0].title).toBe('A post');
    expect(component.getPostSaveState('community-post-1').status).toBe('error');
    expect(component.error()).toBeNull();
    expect(postComponent().isEditing).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.edit-save-error')
    ).not.toBeNull();
  });
});
