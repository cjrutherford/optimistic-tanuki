import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs/operators';
import { MarketingStateService } from './services/marketing-state.service';
import {
  AppBarComponent,
  NavItem,
  NavSidebarComponent,
} from '@optimistic-tanuki/navigation-ui';
import {
  ButtonComponent,
  StateMessageComponent,
  MetricTileComponent,
} from '@optimistic-tanuki/common-ui';
import { PersonalityBackdropComponent } from '@optimistic-tanuki/theme-ui';

@Component({
  selector: 'app-root',
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    AppBarComponent,
    NavSidebarComponent,
    ButtonComponent,
    StateMessageComponent,
    MetricTileComponent,
    PersonalityBackdropComponent,
  ],
  template: `
    <lib-personality-backdrop />
    <div class="app-shell">
      <header class="shell-header">
        <otui-app-bar
          appTitle="Signal Foundry"
          [showThemeToggle]="true"
          [useTile]="true"
          density="compact"
          menuIcon="☰"
          (menuToggle)="toggleMenu()"
        ></otui-app-bar>
        <otui-nav-sidebar
          [isOpen]="menuOpen()"
          [navItems]="navItems()"
          heading="Navigate Signal Foundry"
          (close)="menuOpen.set(false)"
        ></otui-nav-sidebar>

        <div class="topbar">
          <a class="brand" routerLink="/">
            <span class="brand-mark">SF</span>
            <span class="brand-copy">
              <strong>Signal Foundry</strong>
              <small
                >Offer-based bundle generation for founder-operators who need
                coordinated marketing assets in one place</small
              >
            </span>
          </a>

          <nav class="topnav">
            <a
              routerLink="/"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: true }"
            >
              Overview
            </a>
            <a routerLink="/offers" routerLinkActive="active">Offers</a>
            <a routerLink="/offers/new" routerLinkActive="active">New Offer</a>
          </nav>
        </div>
      </header>

      <section class="ops-strip">
        <article class="ops-intro ops-card ops-primary">
          <span class="eyebrow">Operator lane</span>
          <strong>{{ workspaceStatus().currentWorkspaceName }}</strong>
          <small>{{ workspaceStatus().storageLabel }}</small>
        </article>
        <otui-metric-tile
          label="Active Offers"
          [value]="workspaceStatus().workspaceCount"
          caption="offer workspaces"
        ></otui-metric-tile>
        <otui-metric-tile
          label="Saved Versions"
          [value]="workspaceStatus().currentVersionCount"
          caption="bundle revisions"
        ></otui-metric-tile>
        <otui-metric-tile
          label="Bundle Directions"
          [value]="workspaceStatus().conceptCount"
          caption="generated directions"
        ></otui-metric-tile>
      </section>

      <main class="page-shell">
        <section class="project-files" aria-label="Project files">
          <div>
            Projects stay in this browser. Clearing site data removes them.
            Backups include the brief and saved versions.
          </div>
          <otui-button (action)="backup()">Back up current offer</otui-button>
          <otui-button (action)="picker.click()">Import a copy</otui-button>
          <input
            hidden
            #picker
            type="file"
            accept=".json,application/json"
            (change)="importFile(picker)"
          />
          <div role="status" aria-live="polite">
            @if (warning(); as message) {
            <otui-state-message tone="warning" [headline]="message" />
            } @if (notice(); as message) {
            <otui-state-message [headline]="message" />
            }
          </div>
        </section>
        <router-outlet></router-outlet>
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

      .ops-strip {
        width: min(1280px, calc(100% - 2rem));
        margin: 1rem auto 0;
        display: grid;
        grid-template-columns: minmax(260px, 1.2fr) repeat(3, minmax(0, 1fr));
        gap: 0.85rem;
      }

      .ops-card {
        border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
        background: color-mix(
          in srgb,
          var(--surface, #10151c) 88%,
          transparent
        );
        border-radius: var(--border-radius-lg, 20px);
        padding: 1rem 1.1rem;
        box-shadow: var(--shadow-lg, 0 18px 60px rgba(0, 0, 0, 0.25));
        display: grid;
        gap: 0.2rem;
      }

      .ops-intro {
        align-content: center;
      }

      .ops-primary {
        background: radial-gradient(
            circle at top left,
            color-mix(in srgb, var(--primary, #d97706) 22%, transparent),
            transparent 55%
          ),
          color-mix(in srgb, var(--surface, #10151c) 90%, transparent);
      }

      .eyebrow {
        text-transform: uppercase;
        letter-spacing: 0.18em;
        color: var(--primary, #d97706);
        font-size: 0.72rem;
      }

      .ops-primary strong {
        font-size: 1.4rem;
        font-weight: 700;
      }

      .ops-card small,
      .ops-label {
        color: var(--muted, rgba(255, 255, 255, 0.72));
      }

      otui-metric-tile {
        display: block;
      }

      @media (max-width: 820px) {
        .topbar {
          flex-direction: column;
          align-items: flex-start;
        }

        .ops-strip {
          grid-template-columns: 1fr 1fr;
        }
      }

      @media (max-width: 580px) {
        .ops-strip {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class AppComponent {
  private readonly state = inject(MarketingStateService);
  private readonly router = inject(Router);
  protected readonly menuOpen = signal(false);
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

  private readonly currentUrl = signal(this.router.url);
  protected readonly navItems = computed<NavItem[]>(() => [
    {
      label: 'Overview',
      isActive: this.currentUrl() === '/',
      action: () => void this.router.navigateByUrl('/'),
    },
    {
      label: 'Create',
      isActive: this.currentUrl().startsWith('/create'),
      action: () => void this.router.navigateByUrl('/create'),
    },
    {
      label: 'Results',
      isActive: this.currentUrl().startsWith('/results'),
      action: () => void this.router.navigateByUrl('/results'),
    },
    {
      label: 'Offers',
      isActive: this.router.url.startsWith('/offers'),
      action: () => void this.router.navigateByUrl('/offers'),
    },
    {
      label: 'New Offer',
      isActive: this.router.url.startsWith('/offers/new'),
      action: () => void this.router.navigateByUrl('/offers/new'),
    },
  ]);

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.currentUrl.set(e.urlAfterRedirects));
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }
}
