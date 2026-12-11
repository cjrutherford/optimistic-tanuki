import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { CardComponent, ModalComponent } from '@optimistic-tanuki/common-ui';
import {
  TextInputComponent,
  ImageUploadComponent,
  TextAreaComponent,
} from '@optimistic-tanuki/form-ui';
import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import {
  ProfileDto,
  CreateProfileDto,
  UpdateProfileDto,
} from '@optimistic-tanuki/ui-models';
import { ProfilePhotoComponent } from './profile-photo/profile-photo.component';

@Component({
  selector: 'lib-profile-editor',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    TextInputComponent,
    TextAreaComponent,
    ImageUploadComponent,
    ButtonComponent,
    CardComponent,
  ],
  templateUrl: './profile-editor.component.html',
  styleUrls: ['./profile-editor.component.scss'],
})
export class ProfileEditorComponent implements OnChanges, OnDestroy {
  @Input() open = false;
  @Input() profile: ProfileDto | null = null;
  @Input() defaultName = '';
  /** Optional parent-managed save state for delegated editors. */
  @Input() externalSaveState: 'idle' | 'saving' | 'saved' | 'failed' | null =
    null;
  @Output() createProfile = new EventEmitter<CreateProfileDto>();
  @Output() updateProfile = new EventEmitter<UpdateProfileDto>();
  @Output() closeEditor = new EventEmitter<void>();

  profileForm!: FormGroup;
  isSaving = false;
  private pendingSave = false;
  private closeGeneration = 0;
  private destroyed = false;

  constructor(private fb: FormBuilder) {
    this.profileForm = this.fb.group({
      profileName: this.fb.control('', Validators.required),
      description: this.fb.control(''),
      profilePic: this.fb.control(''),
      coverPic: this.fb.control(''),
      bio: this.fb.control(''),
      location: this.fb.control(''),
      occupation: this.fb.control(''),
      interests: this.fb.control(''),
      skills: this.fb.control(''),
    });
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['open'] && !this.open) this.closeGeneration++;
    if (changes['externalSaveState'] && this.externalSaveState) {
      if (this.externalSaveState === 'saving') this.isSaving = true;
      if (this.externalSaveState === 'failed') {
        this.isSaving = false;
        this.pendingSave = false;
      }
      if (this.externalSaveState === 'saved') {
        this.isSaving = false;
        this.pendingSave = false;
        this.closeAfterInputCheck();
      }
    }
    if (changes['open'] && this.open) {
      this.loadProfileIntoForm();
    }
    if (changes['profile']) {
      if (this.open) {
        this.loadProfileIntoForm();
      }
      if (this.pendingSave) {
        this.pendingSave = false;
        this.isSaving = false;
        this.closeAfterInputCheck();
      }
    }
  }

  private loadProfileIntoForm() {
    if (this.profile) {
      this.profileForm.patchValue({
        profileName: this.profile.profileName || '',
        description: (this.profile as any).description || '',
        profilePic: this.profile.profilePic || '',
        coverPic: this.profile.coverPic || '',
        bio: (this.profile as any).bio || '',
        location: this.profile.location || '',
        occupation: this.profile.occupation || '',
        interests: this.profile.interests || '',
        skills: this.profile.skills || '',
      });
    } else {
      // If no profile provided, prefill the profileName with a default (e.g. user's name) if available
      this.profileForm.reset();
      if (this.defaultName && this.defaultName.length) {
        this.profileForm.get('profileName')?.setValue(this.defaultName);
      }
    }
  }

  onProfilePicUpload(base64: string) {
    this.profileForm.get('profilePic')?.setValue(base64);
  }

  onCoverPicUpload(base64: string) {
    this.profileForm.get('coverPic')?.setValue(base64);
  }

  save() {
    if (this.profileForm.valid) {
      this.isSaving = true;
      this.pendingSave = this.externalSaveState === null;
      const v = this.profileForm.value;
      if (this.profile) {
        const payload: UpdateProfileDto = {
          id: this.profile.id,
          name: v.profileName,
          description: v.description,
          profilePic: v.profilePic,
          coverPic: v.coverPic,
          bio: v.bio,
          location: v.location,
          occupation: v.occupation,
          interests: v.interests,
          skills: v.skills,
        } as any;
        this.updateProfile.emit(payload);
      } else {
        const payload: CreateProfileDto = {
          name: v.profileName,
          description: v.description,
          profilePic: v.profilePic,
          coverPic: v.coverPic,
          bio: v.bio,
          userId: '',
          location: v.location,
          occupation: v.occupation,
          interests: v.interests,
          skills: v.skills,
        } as any;
        this.createProfile.emit(payload);
      }
    }
  }

  close() {
    this.closeGeneration++;
    this.pendingSave = false;
    this.isSaving = false;
    this.closeEditor.emit();
  }

  private closeAfterInputCheck(): void {
    const generation = ++this.closeGeneration;
    queueMicrotask(() => {
      if (!this.destroyed && generation === this.closeGeneration) this.close();
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.closeGeneration++;
  }
}
