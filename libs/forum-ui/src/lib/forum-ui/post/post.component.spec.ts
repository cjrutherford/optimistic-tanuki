import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ForumPostComponent } from './post.component';
import { ForumPostDto } from '../models';
import { CardComponent, ButtonComponent } from '@optimistic-tanuki/common-ui';

describe('ForumPostComponent', () => {
  let component: ForumPostComponent;
  let fixture: ComponentFixture<ForumPostComponent>;

  const mockPost: ForumPostDto = {
    id: '1',
    content: 'Test post content',
    userId: 'user1',
    profileId: 'profile1',
    threadId: 'thread1',
    createdAt: new Date(),
    updatedAt: new Date(),
    isEdited: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForumPostComponent, CardComponent, ButtonComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ForumPostComponent);
    component = fixture.componentInstance;
    component.post = mockPost;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display post content', () => {
    const compiled = fixture.nativeElement;
    expect(compiled.querySelector('.post-content').textContent).toContain(
      'Test post content'
    );
  });

  it('should show edited badge when post is edited', () => {
    component.post = { ...mockPost, isEdited: true };
    fixture.detectChanges();
    const badge = fixture.nativeElement.querySelector('.edited-badge');
    expect(badge).toBeTruthy();
  });

  it('should emit editClicked when edit button is clicked', () => {
    component.canEdit = true;
    fixture.detectChanges();
    jest.spyOn(component.editClicked, 'emit');
    component.onEdit();
    expect(component.editClicked.emit).toHaveBeenCalledWith(mockPost);
  });

  it('renders rich HTML content as markup, not raw tags', () => {
    component.post = {
      ...mockPost,
      content: '<p>Hello <strong>bold</strong></p>',
    };
    fixture.detectChanges();
    const body = fixture.nativeElement.querySelector('.post-body');
    expect(body.querySelector('strong')?.textContent).toBe('bold');
    expect(body.textContent).not.toContain('<strong>');
    expect(body.classList).not.toContain('plain-text');
  });

  it('strips script content through the Angular sanitizer', () => {
    component.post = {
      ...mockPost,
      content: '<p>ok</p><img src="x" onerror="alert(1)">',
    };
    fixture.detectChanges();
    const body = fixture.nativeElement.querySelector('.post-body');
    expect(body.innerHTML).not.toContain('onerror');
  });

  it('marks legacy plain text so newlines are preserved', () => {
    component.post = { ...mockPost, content: 'line one\nline two' };
    fixture.detectChanges();
    const body = fixture.nativeElement.querySelector('.post-body');
    expect(body.classList).toContain('plain-text');
    expect(body.textContent).toContain('line one\nline two');
  });

  it('shows the resolved author name and avatar', () => {
    component.author = { displayName: 'Ann Lee', avatarUrl: '/a.png' };
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.display-name')?.textContent).toContain('Ann Lee');
    expect(el.querySelector('.avatar-container img')?.getAttribute('src')).toBe(
      '/a.png'
    );
  });

  it('falls back to Unknown member with initials when no profile resolves', () => {
    component.post = { ...mockPost, profileId: '' };
    component.author = null;
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.display-name')?.textContent).toContain(
      'Unknown member'
    );
    expect(el.querySelector('.avatar-placeholder')?.textContent).toContain(
      'UM'
    );
  });
});
