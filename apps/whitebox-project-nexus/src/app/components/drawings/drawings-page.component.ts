import {
  ButtonComponent,
  StateMessageComponent,
  BadgeComponent,
  DocumentDropZoneComponent,
} from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { DrawingManifestEntryDto } from '@optimistic-tanuki/models';
import { ProjectNexusApiService } from '../../services/project-nexus-api.service';

@Component({
  selector: 'nexus-drawings-page',
  standalone: true,
  imports: [
    ButtonComponent,
    StateMessageComponent,
    BadgeComponent,
    DocumentDropZoneComponent,
    TextInputComponent,
    CommonModule,
    RouterModule,
  ],
  template: `
    <div class="page-container">
      <p class="eyebrow">Blueprints and permits</p>
      <h1 class="page-title">Drawing sets</h1>

      <otui-state-message *ngIf="loadError" [headline]="loadError" />

      <section *ngIf="!loadError && !loading">
        <h2>Record a PDF revision</h2>
        <lib-text-input label="Drawing title" (valueChange)="title = $event" />
        <lib-text-input label="Revision" (valueChange)="version = $event" />
        <otui-document-drop-zone
          label="Choose drawing PDF"
          acceptedFormats=".pdf"
          [disabled]="busy"
          (fileSelected)="file = $event"
          (fileRejected)="file = null; notice = $event"
        />
        <otui-button
          [disabled]="
            busy || !file || title.trim().length < 3 || !version.trim()
          "
          (action)="revise()"
          >Record revision</otui-button
        >
        <otui-state-message *ngIf="notice" [headline]="notice" />
      </section>
      <div *ngIf="drawings.length > 0" class="table-responsive">
        <table class="manifest-table">
          <caption class="sr-only">
            Drawing sets with versions and subcontractor insurance status
          </caption>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Version</th>
              <th scope="col">SHA-256</th>
              <th scope="col">Insurance</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let drawing of drawings">
              <td class="cell-title">{{ drawing.title }}</td>
              <td>{{ drawing.version }}</td>
              <td class="cell-hash" [title]="drawing.sha256">
                {{ drawing.sha256.substring(0, 12) }}...
              </td>
              <td>
                <otui-badge>
                  {{ coiLabel(drawing) }}
                </otui-badge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <otui-state-message
        *ngIf="!loading && drawings.length === 0 && !loadError"
        headline="No drawing sets are published for this project yet."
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
        margin: 0 0 24px 0;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
      .table-responsive {
        overflow-x: auto;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
      }
      .manifest-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.9rem;
      }
      .manifest-table th,
      .manifest-table td {
        text-align: left;
        padding: 12px 16px;
        border-bottom: 1px solid var(--border);
      }
      .manifest-table th {
        color: var(--foreground-muted);
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .cell-title {
        font-weight: 600;
        color: var(--foreground);
      }
      .cell-hash {
        font-family: monospace;
        color: var(--foreground-muted);
      }
    `,
  ],
})
export class DrawingsPageComponent implements OnInit {
  projectId = '';
  drawings: DrawingManifestEntryDto[] = [];
  loading = true;
  loadError = '';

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

  coiLabel(drawing: DrawingManifestEntryDto): string {
    if (drawing.coiStatus === 'valid') {
      return 'Insured';
    }
    if (drawing.coiStatus === 'expired') {
      return 'Insurance expired';
    }
    if (drawing.coiStatus === 'missing') {
      return 'No certificate';
    }
    return 'Unverified';
  }

  file: File | null = null;
  busy = false;
  title = '';
  version = '';
  notice = '';
  revise() {
    if (!this.file || this.busy) return;
    this.busy = true;
    this.notice = 'Reading and scanning PDF…';
    const reader = new FileReader();
    reader.onerror = () => {
      this.busy = false;
      this.notice = 'PDF could not be read.';
    };
    reader.onload = () =>
      this.api
        .revise(
          this.projectId,
          this.title.trim(),
          this.version.trim(),
          String(reader.result).split(',')[1]
        )
        .subscribe({
          next: (r) => {
            this.busy = false;
            this.drawings = r.drawings;
            this.file = null;
            this.notice = 'Revision recorded.';
          },
          error: (e) => {
            this.busy = false;
            this.notice =
              e.status === 409
                ? 'File or revision already recorded.'
                : 'Revision unconfirmed. Check the PDF and connection.';
          },
        });
    reader.readAsDataURL(this.file);
  }
  private load() {
    this.api.getDrawings(this.projectId).subscribe({
      next: (manifest) => {
        this.loading = false;
        this.loadError = '';

        this.drawings = manifest.drawings ?? [];
      },
      error: () => {
        this.loading = false;
        if (this.drawings.length === 0) {
          this.loadError =
            'The drawing manifest is unavailable. Nothing is displayed.';
        } else {
          this.drawings = [];
          this.loadError = 'Access or connection lost. Reload to continue.';
        }
      },
    });
  }
}
