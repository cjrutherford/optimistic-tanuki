import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import {
  OwnerConfirmService,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { AppConfigService } from '../../services/app-config.service';
import { AppConfiguration } from '@optimistic-tanuki/app-config-models';
import {
  IconComponent,
  ButtonComponent,
  CardComponent,
} from '@optimistic-tanuki/common-ui';

@Component({
  selector: 'app-config-list',
  standalone: true,
  imports: [
    CommonModule,
    ButtonComponent,
    CardComponent,
    IconComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
    RouterModule,
  ],
  template: `
    <div class="app-config-list">
      <ot-owner-page-header
        title="App configs"
        description="Each app's pages, routes and features. Open one to change it, copy it to start a new one, or remove one you no longer use."
      >
        <otui-button
          ot-actions
          [disabled]="needsWorkspace"
          (action)="createNew()"
        >
          <otui-icon name="add"></otui-icon>
          Create config
        </otui-button>
      </ot-owner-page-header>

      @if (statusMessage) {
      <div class="status-banner success" role="status">{{ statusMessage }}</div>
      } @if (error && !loadFailed) {
      <div class="error status-banner" role="alert">{{ error }}</div>
      } @if (needsWorkspace) {
      <ot-owner-state
        kind="empty"
        message="Choose a workspace to manage its app configurations."
        actionLabel="Choose workspace"
        (action)="chooseWorkspace()"
      />
      } @else if (loadFailed) {
      <ot-owner-state
        kind="error"
        [message]="error ?? 'Configurations could not be loaded.'"
        (retry)="loadConfigurations()"
      />
      } @else if (loading) {
      <ot-owner-state kind="loading" message="Loading configurations…" />
      } @else { @if (configurations.length === 0) {
      <ot-owner-state
        kind="empty"
        message="No app configs yet. Create the first one to get started."
        actionLabel="Create config"
        (action)="createNew()"
      />
      } @else {
      <div class="config-grid">
        @for (config of configurations; track config.id) {
        <otui-card class="config-card">
          <div class="config-header">
            <h3>{{ config.name }}</h3>
            <span
              class="status-badge"
              [class.active]="config.release?.status === 'published'"
            >
              {{ releaseStatusLabel(config) }}
            </span>
          </div>

          @if (config.description) {
          <p class="config-description">{{ config.description }}</p>
          }

          <div class="config-meta">
            @if (config.domain) {
            <div class="meta-item">
              <otui-icon name="language"></otui-icon>
              <span>{{ config.domain }}</span>
            </div>
            }
            <div class="meta-item">
              <otui-icon name="view-quilt"></otui-icon>
              <span>{{ config.landingPage.sections.length }} sections</span>
            </div>
            <div class="meta-item">
              <otui-icon name="route"></otui-icon>
              <span>{{ config.routes.length }} routes</span>
            </div>
            @if (config.release?.publishedVersion) {
            <div class="meta-item">
              <otui-icon name="history"></otui-icon>
              <span>Published v{{ config.release?.publishedVersion }}</span>
            </div>
            } @if (config.release?.previewUrl) {
            <div class="meta-item">
              <otui-icon name="language"></otui-icon>
              <a
                class="preview-link"
                [href]="config.release?.previewUrl"
                target="_blank"
                rel="noreferrer"
              >
                Preview site
              </a>
            </div>
            }
          </div>

          <div class="config-features">
            @if (config.features.social?.enabled) {
            <span class="feature-badge">Social</span>
            } @if (config.features.tasks?.enabled) {
            <span class="feature-badge">Tasks</span>
            } @if (config.features.blogging?.enabled) {
            <span class="feature-badge">Blogging</span>
            } @if (config.features.projectPlanning?.enabled) {
            <span class="feature-badge">Projects</span>
            }
          </div>

          <div class="config-actions">
            <button
              class="action-btn"
              (click)="editConfiguration(config.id)"
              title="Edit"
            >
              <otui-icon name="edit"></otui-icon>
            </button>
            <button
              class="action-btn"
              (click)="duplicateConfiguration(config)"
              title="Duplicate"
            >
              <otui-icon name="content-copy"></otui-icon>
            </button>
            <button
              class="action-btn danger"
              (click)="deleteConfiguration(config)"
              title="Delete"
            >
              <otui-icon name="delete"></otui-icon>
            </button>
          </div>
        </otui-card>
        }
      </div>
      } }
    </div>
  `,
  styles: [
    `
      .app-config-list {
        display: grid;
        gap: 1.25rem;
        padding: 1.5rem;
        color: var(--foreground);
      }

      .status-banner {
        padding: 0.9rem 1rem;
        border-radius: var(--personality-card-radius, var(--border-radius-md));
        border: 1px solid var(--border);
        font-size: var(--type-small, 0.95rem);
        font-weight: 600;
      }

      .status-banner.success {
        border-color: var(--success);
      }

      .status-banner.error {
        border-color: var(--danger);
        color: var(--danger);
      }

      .config-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
        gap: 1.5rem;
      }

      .config-card {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }

      .config-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
      }

      .config-header h3 {
        margin: 0;
        font-size: 1.25rem;
      }

      .status-badge {
        padding: 0.25rem 0.75rem;
        border-radius: 12px;
        font-size: 0.75rem;
        font-weight: 600;
        background-color: color-mix(
          in srgb,
          var(--foreground, #111827) 22%,
          var(--surface, #ffffff)
        );
        color: var(--foreground, #111827);
      }

      .status-badge.active {
        background-color: var(--success, #28a745);
        color: var(--on-primary, var(--primary-foreground));
      }

      .config-description {
        color: var(--foreground-secondary, #666);
        font-size: 0.9rem;
        margin: 0;
      }

      .config-meta {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }

      .meta-item {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--foreground-secondary, #666);
      }

      .preview-link {
        color: inherit;
      }

      .meta-item mat-icon {
        font-size: 1rem;
        width: 1rem;
        height: 1rem;
      }

      .config-features {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      .feature-badge {
        padding: 0.25rem 0.75rem;
        border-radius: 4px;
        font-size: 0.75rem;
        background-color: var(--accent, var(--primary));
        color: var(--on-primary, var(--primary-foreground));
      }

      .config-actions {
        display: flex;
        gap: 0.5rem;
        padding-top: 1rem;
        border-top: 1px solid var(--border-color, #e0e0e0);
      }

      .action-btn {
        flex: 1;
        padding: 0.5rem;
        border: 1px solid var(--border-color, #e0e0e0);
        background: var(--surface, #ffffff);
        color: var(--foreground, #111827);
        border-radius: 4px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s;
      }

      .action-btn:hover {
        background-color: color-mix(
          in srgb,
          var(--foreground, #111827) 8%,
          var(--surface, #ffffff)
        );
      }

      .action-btn.danger:hover {
        background-color: var(--danger, #dc3545);
        color: var(--on-primary, var(--primary-foreground));
        border-color: var(--danger, #dc3545);
      }

      .action-btn mat-icon {
        font-size: 1.25rem;
        width: 1.25rem;
        height: 1.25rem;
      }
    `,
  ],
})
export class AppConfigListComponent implements OnInit {
  configurations: AppConfiguration[] = [];
  loading = false;
  error: string | null = null;
  loadFailed = false;
  statusMessage = '';

  private readonly confirm = inject(OwnerConfirmService);

  constructor(
    private appConfigService: AppConfigService,
    private router: Router
  ) {}

  get needsWorkspace() {
    return this.appConfigService.workspaceSlug === null;
  }
  chooseWorkspace() {
    this.router.navigate(['/dashboard/business-sites']);
  }
  ngOnInit(): void {
    this.loadConfigurations();
  }

  loadConfigurations(options?: { preserveStatus?: boolean }): void {
    this.loading = true;
    this.error = null;
    this.loadFailed = false;
    if (!options?.preserveStatus) {
      this.statusMessage = '';
    }
    this.appConfigService.getConfigurations().subscribe({
      next: (configs) => {
        this.configurations = configs;
        this.loading = false;
      },
      error: (err) => {
        this.loadFailed = true;
        this.error = `Failed to load configurations: ${this.describeError(
          err
        )}`;
        this.loading = false;
      },
    });
  }

  createNew(): void {
    this.router.navigate(['/dashboard/app-config/designer'], {
      queryParamsHandling: 'preserve',
    });
  }

  editConfiguration(id: string): void {
    this.router.navigate(['/dashboard/app-config/designer', id], {
      queryParamsHandling: 'preserve',
    });
  }

  releaseStatusLabel(config: AppConfiguration): string {
    const status = config.release?.status;

    if (status === 'published') {
      return 'Published';
    }

    if (status === 'changes-pending') {
      return 'Changes Pending';
    }

    if (status === 'draft') {
      return 'Draft';
    }

    return config.active ? 'Active' : 'Inactive';
  }

  duplicateConfiguration(config: AppConfiguration): void {
    this.error = null;
    this.statusMessage = '';
    const newConfig = {
      ...config,
      name: `${config.name} (Copy)`,
      domain: undefined, // Clear domain to avoid conflicts
      release: undefined,
    };
    delete (newConfig as any).id;
    delete (newConfig as any).createdAt;
    delete (newConfig as any).updatedAt;

    this.appConfigService.createConfiguration(newConfig).subscribe({
      next: () => {
        this.statusMessage =
          'Configuration duplicated. The new draft is ready in the list.';
        this.loadConfigurations({ preserveStatus: true });
      },
      error: (err) => {
        this.error = `Failed to duplicate configuration: ${this.describeError(
          err
        )}`;
      },
    });
  }

  async deleteConfiguration(config: AppConfiguration): Promise<void> {
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Delete app config',
      body: `Delete "${config.name}"? This cannot be undone.`,
      confirmLabel: 'Delete config',
      destructive: true,
    });
    if (!confirmed) return;
    this.appConfigService.deleteConfiguration(config.id).subscribe({
      next: () => {
        this.statusMessage = `"${config.name}" was removed from the configuration list.`;
        this.loadConfigurations({ preserveStatus: true });
      },
      error: (err) => {
        this.error = `Failed to delete configuration: ${this.describeError(
          err
        )}`;
      },
    });
  }

  private describeError(err: unknown): string {
    if (err instanceof Error && err.message) {
      return err.message;
    }

    if (
      typeof err === 'object' &&
      err !== null &&
      'message' in err &&
      typeof err.message === 'string'
    ) {
      return err.message;
    }

    if (
      typeof err === 'object' &&
      err !== null &&
      'statusText' in err &&
      typeof err.statusText === 'string'
    ) {
      return err.statusText;
    }

    return 'Unknown error';
  }
}
