import {
  Component,
  inject,
  signal,
  OnInit,
  OnDestroy,
  PLATFORM_ID,
  Inject,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, RouterModule } from '@angular/router';
import { Subject, filter } from 'rxjs';
import { map, startWith, takeUntil } from 'rxjs/operators';
import { Observable } from 'rxjs';
import {
  AppBarComponent,
  NavSidebarComponent,
  NavItem,
} from '@optimistic-tanuki/navigation-ui';
import { Router } from '@angular/router';
import {
  DevInfoComponent,
  PublicInfoFooterComponent,
} from '@optimistic-tanuki/common-ui';
import { HaiAboutTagComponent } from '@optimistic-tanuki/hai-ui';
import { MessageComponent } from '@optimistic-tanuki/message-ui';
import { AuthStateService } from './services/auth-state.service';
import { PersonalitySceneComponent } from '@optimistic-tanuki/motion-ui';
import { PersonalityBackdropComponent } from '@optimistic-tanuki/theme-ui';
import { BugReportUiComponent } from '@optimistic-tanuki/bug-report-ui';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    AppBarComponent,
    NavSidebarComponent,
    DevInfoComponent,
    PublicInfoFooterComponent,
    HaiAboutTagComponent,
    MessageComponent,
    PersonalitySceneComponent,
    PersonalityBackdropComponent,
    BugReportUiComponent,
  ],
})
export class AppComponent implements OnInit, OnDestroy {
  themeName = signal('light-theme');

  public authState = inject(AuthStateService);
  public currentUrl$!: Observable<string>;

  private destroy$ = new Subject<void>();

  isNavExpanded = signal(false);
  isAuthenticated = signal(false);
  navItems = signal<NavItem[]>([]);

  constructor(
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  title = 'Towne Square';
  readonly haiAboutConfig = {
    appId: 'towne-square',
    appName: 'Towne Square',
    appTagline: 'Connect around the places that matter to you.',
    appDescription:
      'Towne Square is an early-access place to explore localities and connect with people where you live, work, or visit.',
    appUrl: '/',
    accountNotice:
      'Optimistic Tanuki and Towne Square use the same account credentials. Sign in separately in each app.',
  };
  readonly publicFooterTagline = this.haiAboutConfig.appTagline;

  get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  ngOnInit() {
    this.currentUrl$ = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event: NavigationEnd) => event.urlAfterRedirects),
      startWith(this.router.url)
    );

    this.authState.isAuthenticated$
      .pipe(takeUntil(this.destroy$))
      .subscribe((isAuthenticated) => {
        const signedOut = this.isAuthenticated() && !isAuthenticated;
        this.isAuthenticated.set(isAuthenticated);
        if (signedOut && /^\/messages(?:[/?#;]|$)/.test(this.router.url)) {
          void this.router.navigate(['/login'], {
            replaceUrl: true,
            queryParams: { returnUrl: '/messages' },
          });
        }
        this.updateNavItems();
      });

    this.currentUrl$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateNavItems();
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  updateNavItems() {
    const currentUrl = this.router.url;
    if (this.isAuthenticated()) {
      this.navItems.set([
        {
          label: 'Cities',
          action: () => this.navigateTo('/cities'),
          isActive:
            currentUrl.startsWith('/cities') || currentUrl.startsWith('/city/'),
        },
        {
          label: 'Communities',
          action: () => this.navigateTo('/communities'),
          isActive:
            currentUrl.startsWith('/communities') ||
            currentUrl.startsWith('/c/'),
        },
        {
          label: 'Seller Dashboard',
          action: () => this.navigateTo('/seller-dashboard'),
          isActive: currentUrl.startsWith('/seller-dashboard'),
        },
        {
          label: 'Messages',
          action: () => this.navigateTo('/messages'),
          isActive: currentUrl.startsWith('/messages'),
        },
        {
          label: 'Account',
          action: () => this.navigateTo('/account'),
          isActive: currentUrl === '/account',
        },
        {
          label: 'Guardian controls',
          action: () => this.navigateTo('/guardian'),
          isActive: currentUrl.startsWith('/guardian'),
        },
        {
          label: 'Logout',
          action: () => this.logout(),
        },
      ]);
    } else {
      this.navItems.set([
        {
          label: 'Cities',
          action: () => this.navigateTo('/cities'),
          isActive:
            currentUrl.startsWith('/cities') || currentUrl.startsWith('/city/'),
        },
        {
          label: 'Communities',
          action: () => this.navigateTo('/communities'),
          isActive:
            currentUrl.startsWith('/communities') ||
            currentUrl.startsWith('/c/'),
        },
        {
          label: 'Login',
          action: () => this.navigateTo('/login'),
          isActive: currentUrl === '/login',
        },
        {
          label: 'Register',
          action: () => this.navigateTo('/register'),
          isActive: currentUrl === '/register',
        },
      ]);
    }
  }

  toggleNav() {
    this.isNavExpanded.set(!this.isNavExpanded());
  }

  navigateTo(path: string) {
    this.router.navigate([path]);
    this.isNavExpanded.set(false);
  }

  logout() {
    this.authState.logout();
    this.router.navigate(['/']);
  }
}
