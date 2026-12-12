import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ProfileDto } from '@optimistic-tanuki/ui-models';
import { ProfileEditorComponent } from './profile-editor.component';

@Component({
  standalone: true,
  imports: [ProfileEditorComponent],
  template:
    '<lib-profile-editor [open]="open" [profile]="profile" (closeEditor)="open = false" />',
})
class EditorHost {
  open = true;
  profile: ProfileDto | null = null;
}

test('a saved profile closes the parent editor after the input-check phase', async () => {
  await TestBed.configureTestingModule({
    imports: [EditorHost],
  }).compileComponents();
  const fixture = TestBed.createComponent(EditorHost);
  fixture.detectChanges();
  const editor = fixture.debugElement.query(
    By.directive(ProfileEditorComponent)
  ).componentInstance as ProfileEditorComponent;
  editor.profileForm.patchValue({ profileName: 'Saved profile' });
  editor.save();
  fixture.componentInstance.profile = {
    id: 'profile-1',
    userId: 'user-1',
    profileName: 'Saved profile',
  } as ProfileDto;
  expect(() => fixture.detectChanges()).not.toThrow();
  await Promise.resolve();
  fixture.detectChanges();
  expect(fixture.componentInstance.open).toBe(false);
});
