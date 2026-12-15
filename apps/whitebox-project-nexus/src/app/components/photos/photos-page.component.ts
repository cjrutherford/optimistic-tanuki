import {
  ButtonComponent,
  CardComponent,
  StateMessageComponent,
  BadgeComponent,
  DocumentDropZoneComponent,
} from '@optimistic-tanuki/common-ui';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { InspectionPhotoResponseDto } from '@optimistic-tanuki/models';
import { ProjectNexusApiService } from '../../services/project-nexus-api.service';

@Component({
  selector: 'nexus-photos-page',
  standalone: true,
  imports: [
    ButtonComponent,
    CardComponent,
    StateMessageComponent,
    BadgeComponent,
    DocumentDropZoneComponent,
    CommonModule,
    FormsModule,
    RouterModule,
  ],
  template: `
    <div class="page-container">
      <p class="eyebrow">Jobsite evidence locker</p>
      <h1 class="page-title">Inspection photos</h1>
      <p class="page-lead">
        Photos may contain GPS coordinates visible to your project team. Upload
        a JPEG or PNG while connected.
      </p>
      <otui-card class="upload-card">
        <div class="input-row">
          <otui-document-drop-zone
            label="Upload inspection photo"
            acceptedFormats=".jpg,.jpeg,.png"
            (fileSelected)="
              selectedFile = $event; uploadError = ''; uploadStatus = ''
            "
            (fileRejected)="selectedFile = null; uploadError = $event"
            [disabled]="isUploading"
          />
          <otui-button
            type="button"
            [disabled]="!selectedFile || isUploading"
            (action)="uploadSelected()"
          >
            <span *ngIf="!isUploading">Seal photo</span>
            <span *ngIf="isUploading">Sealing...</span>
          </otui-button>
        </div>
        <otui-state-message *ngIf="uploadError" [headline]="uploadError" />
        <otui-state-message *ngIf="uploadStatus" [headline]="uploadStatus" />
      </otui-card>

      <otui-state-message *ngIf="loadError" [headline]="loadError" />

      <div *ngIf="photos.length > 0" class="photo-grid">
        <otui-card *ngFor="let photo of photos" class="photo-card">
          <div class="photo-name">{{ photo.fileName }}</div>
          <div class="photo-hash" [title]="photo.sha256">
            SHA-256 {{ photo.sha256.substring(0, 16) }}...
          </div>
          <div class="photo-meta">
            <otui-badge>
              {{ photo.antivirusStatus }}
            </otui-badge>
            <otui-badge *ngIf="photo.gps">
              {{ photo.gps.latitude.toFixed(5) }},
              {{ photo.gps.longitude.toFixed(5) }}
            </otui-badge>
            <span *ngIf="!photo.gps" class="gps-missing">
              No location on file
            </span>
          </div>
        </otui-card>
      </div>

      <otui-state-message
        *ngIf="!loading && photos.length === 0 && !loadError"
        headline="No inspection photos are sealed for this project yet."
      />
    </div>
  `,
  styles: [
    `
      .page-container {
        max-width: 1100px;
        margin: 40px auto;
        padding: 0 24px;
      }
      .eyebrow {
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 0.75rem;
        color: var(--accent);
        margin: 0 0 8px 0;
      }
      .page-title {
        font-size: 2rem;
        font-weight: 800;
        color: var(--foreground);
        margin: 0 0 10px 0;
      }
      .page-lead {
        color: var(--foreground-muted);
        line-height: 1.6;
        margin: 0 0 24px 0;
        max-width: 640px;
      }
      .upload-card {
        display: block;
        min-width: 0;
        overflow-wrap: anywhere;
        margin-bottom: 24px;
        max-width: 640px;
      }
      .input-row {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        align-items: center;
      }
      .photo-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 14px;
      }
      @media (max-width: 800px) {
        .photo-grid {
          grid-template-columns: 1fr 1fr;
        }
      }
      @media (max-width: 500px) {
        .photo-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      .photo-card {
        display: block;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .photo-name {
        font-weight: 600;
        color: var(--foreground);
        margin-bottom: 4px;
      }
      .photo-hash {
        font-family: monospace;
        font-size: 0.75rem;
        color: var(--foreground-muted);
        margin-bottom: 8px;
      }
      .photo-meta {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 0.75rem;
      }
      .gps-missing {
        color: var(--foreground-muted);
      }
    `,
  ],
})
export class PhotosPageComponent implements OnInit {
  projectId = '';
  photos: InspectionPhotoResponseDto[] = [];
  loading = true;
  loadError = '';
  uploadError = '';
  uploadStatus = '';
  isUploading = false;
  selectedFile: File | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly api: ProjectNexusApiService
  ) {}

  ngOnInit(): void {
    this.projectId = this.route.snapshot.paramMap.get('id')?.trim() ?? '';
    if (!this.projectId) {
      this.loading = false;
      this.loadError = 'A project ID is required.';
      return;
    }
    void this.load();
  }

  uploadSelected(): void {
    if (!this.selectedFile || this.isUploading) {
      return;
    }
    this.uploadError = '';
    this.uploadStatus = '';
    this.isUploading = true;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result ?? '').split(',')[1] ?? '';
      if (!base64) {
        this.isUploading = false;
        this.uploadError = 'The selected file could not be read.';
        return;
      }
      const fileName = this.selectedFile?.name ?? 'photo.jpg';
      this.api
        .uploadInspectionPhoto(this.projectId, {
          projectId: this.projectId,
          fileName,
          mimeType: this.selectedFile?.type || 'image/jpeg',
          fileBase64: base64,
        })
        .subscribe({
          next: (photo) => {
            this.isUploading = false;
            this.selectedFile = null;
            this.uploadStatus = `Sealed ${photo.fileName} with SHA-256 proof.`;
            this.photos = [photo, ...this.photos];
          },
          error: (error: unknown) => {
            this.isUploading = false;
            const message =
              typeof error === 'object' &&
              error !== null &&
              'error' in error &&
              typeof (error as { error?: { message?: unknown } }).error
                ?.message === 'string'
                ? String(
                    (error as { error: { message: string } }).error.message
                  )
                : 'The photo could not be sealed. Nothing was stored.';
            this.uploadError = message;
          },
        });
    };
    reader.onerror = () => {
      this.isUploading = false;
      this.uploadError = 'The selected file could not be read.';
    };
    reader.readAsDataURL(this.selectedFile);
  }

  private load() {
    this.api.photos(this.projectId).subscribe({
      next: (rows) => {
        this.photos = rows;
        this.loading = false;
      },
      error: () => {
        this.photos = [];
        this.loading = false;
        this.loadError =
          'Inspection history unavailable. Check your access and connection.';
      },
    });
  }
}
