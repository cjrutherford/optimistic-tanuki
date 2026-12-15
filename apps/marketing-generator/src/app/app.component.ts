import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import { MarketingStateService } from './services/marketing-state.service';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { ThemeToggleComponent } from '@optimistic-tanuki/theme-ui';

@Component({
  selector: 'app-root',
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,

    ButtonComponent,
    StateMessageComponent,

    ThemeToggleComponent,
  ],
  template: `
    <div class="app-shell">
      @if(!studio){
      <header class="shell-header">
        <div class="topbar">
          <a class="brand" routerLink="/">
            <span class="brand-mark">SF</span>
            <span class="brand-copy">
              <strong>Signal Foundry</strong>
            </span>
          </a>

          <nav class="topnav">
            <a
              routerLink="/offers"
              [routerLinkActiveOptions]="{ exact: true }"
              routerLinkActive="active"
              >Campaigns</a
            >
            <a routerLink="/offers/new" routerLinkActive="active"
              >New campaign</a
            >
          </nav>
          <lib-theme-toggle />
        </div>
      </header>
      }

      <main [class.page-shell]="!studio">
        @if(!studio){@if(warning(); as message){<otui-state-message
          tone="warning"
          [headline]="message"
        />} }<router-outlet></router-outlet> @if(!studio){
        <section class="project-files" aria-label="Project files">
          <div>
            {{ workspaceStatus().currentWorkspaceName }} ·
            {{ workspaceStatus().storageLabel }}. Clearing site data deletes
            saved campaigns. Backups include the brief and saved versions.
          </div>
          <otui-button tone="neutral" (action)="backup()"
            >Back up current offer</otui-button
          >
          <otui-button tone="neutral" (action)="picker.click()"
            >Import a copy</otui-button
          >
          <input
            hidden
            #picker
            type="file"
            accept=".json,application/json"
            (change)="importFile(picker)"
          />
          <div role="status" aria-live="polite">
            @if (notice(); as message) {
            <otui-state-message [headline]="message" />
            }
          </div>
        </section>
        }
      </main>
    </div>
  `,
  styles: [
    `
      .project-files {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-bottom: 1rem;
        overflow-wrap: anywhere;
      }
      .project-files > div {
        flex-basis: 100%;
      }
      .app-shell {
        min-height: 100vh;
      }

      .shell-header {
        position: sticky;
        top: 0;
        z-index: 10;
        padding: 1rem 1rem 0;
        backdrop-filter: blur(18px);
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 78%,
          transparent
        );
      }

      .topbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        padding: 1rem 0.5rem 1rem;
        border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.12));
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 0.9rem;
        text-decoration: none;
      }

      .brand-mark {
        width: 2.75rem;
        height: 2.75rem;
        border-radius: var(--border-radius-md, 14px);
        display: grid;
        place-items: center;
        font-weight: 800;
        color: var(--background, #081018);
        background: var(
          --primary-gradient,
          linear-gradient(135deg, #d97706, #2563eb)
        );
      }

      .brand-copy {
        display: grid;
      }

      .brand-copy small {
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .topnav {
        display: flex;
        gap: 0.8rem;
        flex-wrap: wrap;
      }

      .topnav a {
        padding: 0.65rem 0.9rem;
        border-radius: 999px;
        text-decoration: none;
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      .topnav a.active,
      .topnav a:hover {
        color: var(--foreground, #f7f1e6);
        background: color-mix(in srgb, var(--foreground, #fff) 8%, transparent);
      }

      .brand:focus-visible,
      .topnav a:focus-visible {
        outline: 2px solid var(--primary, #d97706);
        outline-offset: 3px;
      }

      .page-shell {
        width: min(1280px, calc(100% - 2rem));
        margin: 0 auto;
        padding: 1.5rem 0 4rem;
      }

      .project-files {
        margin-top: 2rem;
        border-top: 1px solid var(--border);
        padding-block: 1rem;
      }
      .shell-header {
        position: static;
        padding: 0 1rem;
      }
      .topbar {
        max-width: 1280px;
        margin: auto;
        padding: 0.55rem 0;
      }
      .topnav {
        margin-left: auto;
      }
      @media (max-width: 680px) {
        .brand-mark {
          display: none;
        }
        .topbar,
        .topnav {
          gap: 0.25rem;
        }
        .topnav a {
          padding: 0.5rem 0.3rem;
          font-size: 0.85rem;
        }
        .brand-copy {
          font-size: 0.85rem;
        }
        .topbar {
          flex-wrap: wrap;
        }
        lib-theme-toggle {
          display: none;
        }
      }
    `,
  ],
})
export class AppComponent {
  private readonly state = inject(MarketingStateService);
  private readonly router = inject(Router);

  protected get studio() {
    return (
      this.router.routerState?.snapshot.root.firstChild?.data['studio'] === true
    );
  }
  protected readonly workspaceStatus = this.state.workspaceStatus;
  protected readonly warning = this.state.storageWarning ?? signal('');
  protected readonly notice = signal('');
  protected backup(): void {
    const url = URL.createObjectURL(
      new Blob([this.state.exportProject()], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'signal-foundry-project.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.notice.set(
      'Backup requested for ' +
        this.workspaceStatus().currentWorkspaceName +
        '. Keep the file private.'
    );
  }

  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const id = this.state.importProject(await file.text());
      this.notice.set(
        'Imported a separate copy. Existing projects are unchanged.'
      );
      await this.router.navigate(['/offers', id]);
    } catch {
      this.notice.set(
        'Could not read this project. Choose a Signal Foundry project backup, not a campaign export.'
      );
    }
  }
}
