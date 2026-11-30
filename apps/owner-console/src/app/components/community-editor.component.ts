import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { CommonModule } from '@angular/common';
import {
  FormsModule,
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  CardComponent,
  HeadingComponent,
  ButtonComponent,
} from '@optimistic-tanuki/common-ui';
import {
  TextInputComponent,
  SelectComponent,
} from '@optimistic-tanuki/form-ui';
import { MessageService } from '@optimistic-tanuki/message-ui';
import {
  CommunityDto,
  CreateCommunityDto,
  UpdateCommunityDto,
  CommunityJoinPolicy,
  LocalityType,
} from '@optimistic-tanuki/ui-models';
import {
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { AuthService } from '../services/auth.service';
import { CommunityService } from '../services/community.service';
import {
  NOT_OWNER_NOTE,
  isCommunityOwner,
} from '../services/community-ownership';

@Component({
  selector: 'app-community-editor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    CardComponent,
    HeadingComponent,
    ButtonComponent,
    TextInputComponent,
    SelectComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './community-editor.component.html',
  styles: [
    `
      :host {
        display: block;
        padding: var(--spacing-md);
      }
      .not-owner-note {
        margin: 0 0 var(--spacing-md);
        padding: var(--spacing-sm);
        border: 1px solid var(--border-color);
        border-radius: var(--personality-card-radius, 8px);
      }
      .editor-container {
        max-width: 800px;
        margin: 0 auto;
      }
      form {
        display: flex;
        flex-direction: column;
        gap: var(--spacing-md);
      }
      .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--spacing-md);
      }
      .form-group {
        display: flex;
        flex-direction: column;
        gap: var(--spacing-xs);
      }
      .form-group label {
        font-weight: 500;
        color: var(--foreground, #111827);
      }
      .form-group input,
      .form-group select,
      .form-group textarea {
        padding: 8px 12px;
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius-sm);
        font-size: 14px;
        background: var(--surface, #ffffff);
        color: var(--foreground, #111827);
      }
      .form-group input:focus,
      .form-group select:focus,
      .form-group textarea:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 2px
          color-mix(in srgb, var(--accent, #2563eb) 22%, transparent);
      }
      .form-group textarea {
        min-height: 100px;
        resize: vertical;
      }
      .checkbox-group {
        display: flex;
        align-items: center;
        gap: var(--spacing-sm);
      }
      .checkbox-group input[type='checkbox'] {
        width: 18px;
        height: 18px;
      }
      .checkbox-field {
        display: flex;
        flex-direction: column;
        gap: var(--spacing-xs);
      }
      .checkbox-label {
        display: flex;
        align-items: center;
        gap: var(--spacing-sm);
        cursor: pointer;
        font-weight: 500;
        color: var(--foreground, #111827);
      }
      .checkbox-label input[type='checkbox'] {
        width: 18px;
        height: 18px;
        cursor: pointer;
      }
      .checkbox-hint {
        font-size: 12px;
        color: color-mix(in srgb, var(--foreground, #111827) 72%, transparent);
        margin: 0;
      }
      .form-actions {
        display: flex;
        gap: var(--spacing-sm);
        margin-top: var(--spacing-md);
      }
      .loading-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: color-mix(
          in srgb,
          var(--foreground, #111827) 36%,
          transparent
        );
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
      }
    `,
  ],
})
export class CommunityEditorComponent implements OnInit, OnDestroy {
  communityForm: FormGroup;
  isEditMode = false;
  communityId: string | null = null;
  loading = false;
  loadError: string | null = null;
  saving = false;
  private destroy$ = new Subject<void>();
  /** Editing someone else's community is read-only. */
  readOnly = false;
  readonly notOwnerNote = NOT_OWNER_NOTE;

  joinPolicyOptions = [
    { value: CommunityJoinPolicy.PUBLIC, label: 'Public' },
    {
      value: CommunityJoinPolicy.APPROVAL_REQUIRED,
      label: 'Approval Required',
    },
    { value: CommunityJoinPolicy.INVITE_ONLY, label: 'Invite Only' },
  ];

  localityTypeOptions = [
    { value: LocalityType.CITY, label: 'City' },
    { value: LocalityType.TOWN, label: 'Town' },
    { value: LocalityType.NEIGHBORHOOD, label: 'Neighborhood' },
    { value: LocalityType.COUNTY, label: 'County' },
    { value: LocalityType.REGION, label: 'Region' },
  ];

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private communityService: CommunityService,
    private messageService: MessageService,
    private auth: AuthService
  ) {
    this.communityForm = this.fb.group({
      name: ['', Validators.required],
      slug: [''],
      description: ['', Validators.required],
      isPrivate: [false],
      joinPolicy: [CommunityJoinPolicy.PUBLIC],
      localityType: [null],
      countryCode: [''],
      adminArea: [''],
      city: [''],
      population: [null],
      lat: [null],
      lng: [null],
      imageUrl: [''],
      timezone: [''],
    });
  }

  ngOnInit(): void {
    this.communityId = this.route.snapshot.paramMap.get('id');
    this.isEditMode = !!this.communityId;

    this.communityForm
      .get('name')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((name) => {
        if (name && !this.isEditMode) {
          this.communityForm.patchValue(
            { slug: this.generateSlug(name) },
            { emitEvent: false }
          );
        }
      });

    if (this.isEditMode && this.communityId) {
      this.loadCommunity(this.communityId);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  loadCommunity(id: string): void {
    this.loading = true;
    this.loadError = null;
    this.communityService.getCommunity(id).subscribe({
      next: (community) => {
        this.communityForm.patchValue(community);
        this.readOnly = !isCommunityOwner(
          community.ownerId,
          this.auth.getSessionUser()?.userId
        );
        if (this.readOnly) {
          this.communityForm.disable({ emitEvent: false });
        }
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.loadError =
          err?.error?.message ||
          'The community could not be loaded. Try again.';
        this.messageService.addMessage({
          content: err.error?.message || 'Failed to load community.',
          type: 'error',
        });
      },
    });
  }

  save(): void {
    if (this.readOnly) return;
    if (this.communityForm.invalid) {
      this.messageService.addMessage({
        content: 'Please fill in all required fields.',
        type: 'error',
      });
      return;
    }

    this.saving = true;
    const formData = this.communityForm.value;

    if (this.isEditMode && this.communityId) {
      const updateData: UpdateCommunityDto = formData;
      this.communityService
        .updateCommunity(this.communityId, updateData)
        .subscribe({
          next: () => {
            this.messageService.addMessage({
              content: 'Community updated successfully.',
              type: 'success',
            });
            this.router.navigate(['/dashboard/communities']);
          },
          error: (err) => {
            this.saving = false;
            this.messageService.addMessage({
              content: err.error?.message || 'Failed to update community.',
              type: 'error',
            });
          },
        });
    } else {
      const createData: CreateCommunityDto = formData;
      this.communityService.createCommunity(createData).subscribe({
        next: () => {
          this.messageService.addMessage({
            content: 'Community created successfully.',
            type: 'success',
          });
          this.router.navigate(['/dashboard/communities']);
        },
        error: (err) => {
          this.saving = false;
          this.messageService.addMessage({
            content: err.error?.message || 'Failed to create community.',
            type: 'error',
          });
        },
      });
    }
  }

  cancel(): void {
    this.router.navigate(['/dashboard/communities']);
  }
}
