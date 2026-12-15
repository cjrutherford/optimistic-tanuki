import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import {
  LoginBlockComponent,
  OAuthProviderEvent,
  OAuthService,
} from '@optimistic-tanuki/auth-ui';
import { LoginType } from '@optimistic-tanuki/ui-models';
import { AuthStateService } from '../../auth-state.service';

/** Default hero image for the login page - uses existing asset */
const LOGIN_HERO_IMAGE = 'assets/digital-independence.png';

@Component({
  selector: 'dh-login-page',
  standalone: true,
  imports: [CommonModule, RouterModule, LoginBlockComponent],
  template: `
    <div class="login-page">
      <div *ngIf="error" class="error-banner">
        {{ error }}
      </div>

      <!--
        OAuth is switched off here. Clicking a provider button on this page
        does nothing at all: the click reaches the element, but no popup opens,
        no request is made, and no error is raised or shown. The gateway never
        sees an OAuth request from this app, so the failure is entirely in the
        browser and ahead of the network. Rather than leave a control that
        silently does nothing, stop offering it until the cause is found.
        Email and password, magic link and email verification are unaffected.
      -->
      <lib-login-block
        appId="digital-homestead"
        title="Digital Homestead"
        description="Sign in to access blog editing features"
        [heroSrc]="heroImage"
        heroAlt="Digital Homestead"
        [showOAuth]="false"
        (submitEvent)="onLogin($event)"
        (oauthProviderSelected)="onOAuthProvider($event)"
      ></lib-login-block>

      <div class="footer-links">
        <a routerLink="/">Back to Home</a>
      </div>
    </div>
  `,
  styles: [
    `
      .login-page {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 2rem;
        background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
      }

      .error-banner {
        background: #fee;
        border: 1px solid #fcc;
        color: #c00;
        padding: 0.75rem 1.5rem;
        border-radius: 4px;
        margin-bottom: 1rem;
        text-align: center;
        max-width: 400px;
        width: 100%;
      }

      .footer-links {
        margin-top: 1.5rem;
        text-align: center;
      }

      .footer-links a {
        color: var(--accent, #007acc);
        text-decoration: none;
      }

      .footer-links a:hover {
        text-decoration: underline;
      }
    `,
  ],
})
export class LoginPageComponent {
  private readonly destination =
    inject(ActivatedRoute).snapshot.queryParamMap.get('from') === 'forum'
      ? '/forum'
      : '/blog';
  private authState: AuthStateService = inject(AuthStateService);
  private http: HttpClient = inject(HttpClient);
  private router: Router = inject(Router);
  private oauthService = new OAuthService(this.http, '/api');

  /** Hero image URL for the login block */
  heroImage = LOGIN_HERO_IMAGE;

  error: string | null = null;

  constructor() {
    void this.loadOAuthConfig();
  }

  private async loadOAuthConfig(): Promise<void> {
    try {
      const config: any = await this.http.get('/api/oauth/config').toPromise();
      if (config) {
        this.oauthService.configureProviders(config);
      }
    } catch {
      // Keep default provider config when the endpoint is unavailable.
    }
  }

  /**
   * Handles login submission from the login-block component.
   * The login-block component uses 'email' field naming, which maps to
   * the username field in the authentication service. The gateway
   * authentication endpoint accepts either email or username in this field.
   */
  async onLogin(credentials: LoginType): Promise<void> {
    this.error = null;

    try {
      await this.authState.login({
        username: credentials.email,
        password: credentials.password,
      });

      this.router.navigate([this.destination]);
    } catch (err: any) {
      this.error =
        err?.message || 'Login failed. Please check your credentials.';
    }
  }

  async onOAuthProvider(event: OAuthProviderEvent): Promise<void> {
    this.error = null;

    try {
      const result = await this.oauthService.initiateOAuthLogin(
        event.provider,
        'digital-homestead',
        true
      );

      if (result.success && (result.token || result.session)) {
        if (result.token) this.authState.setToken(result.token);
        else if (!(await this.authState.restoreSession())) {
          this.error =
            'OAuth login could not restore your session. Please try again.';
          return;
        }
        await this.router.navigate([this.destination]);
        return;
      }

      if (result.needsRegistration && result.userData) {
        const names = result.userData.displayName.split(' ');
        const regResult = await this.oauthService.completeOAuthRegistration(
          result.userData.provider,
          result.userData.providerUserId,
          result.userData.email,
          names[0] || '',
          names.slice(1).join(' ') || '',
          ''
        );

        if (regResult.success) {
          if (regResult.token) this.authState.setToken(regResult.token);
          await this.authState.restoreSession();
          await this.router.navigate([this.destination]);
          return;
        }
      }

      this.error = result.error || 'OAuth login failed. Please try again.';
    } catch (err: any) {
      this.error = err?.message || 'OAuth login failed. Please try again.';
    }
  }
}
