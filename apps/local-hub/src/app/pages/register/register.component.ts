import { Component, OnInit, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import {
  OAuthProviderEvent,
  startAndroidOAuth,
  OAuthService,
  RegisterBlockComponent,
} from '@optimistic-tanuki/auth-ui';
import {
  RegisterSubmitType,
  submitTypeToRegisterRequest,
} from '@optimistic-tanuki/ui-models';
import { AuthenticationService } from '../../services/authentication.service';
import { AuthStateService } from '../../services/auth-state.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, RegisterBlockComponent],
  template: `
    <section class="auth-shell">
      <div class="auth-story">
        <p class="eyebrow">Towne Square</p>
        <h1>Create your account and start showing up where you live.</h1>
        <p class="lede">
          Register once to join city communities, neighborhood groups, and local
          conversations across the Towne Square network.
        </p>
        <div class="story-card">
          <img
            src="assets/ts.png"
            alt="Towne Square neighborhood illustration"
          />
          <div>
            <strong>Plug into the block.</strong>
            <span
              >Find nearby people, local listings, and conversations that feel
              grounded.</span
            >
          </div>
        </div>
      </div>
      <div class="auth-panel">
        <lib-register-block
          [ageGateEnabled]="true"
          [guardianResumeToken]="guardianResumeToken"
          registerHeader="Join Towne Square"
          callToAction="Create an account to join local communities."
          heroSource="assets/ts.png"
          (submitEvent)="onRegister($event)"
          [enabledOAuthProviders]="enabledOAuthProviders"
          (oauthProviderSelected)="onOAuthProvider($event)"
        ></lib-register-block>
        @if (error) {
        <p class="error-message" role="alert">{{ error }}</p>
        }
        <p class="login-link">
          Already have an account?
          <a href="/login">Sign in</a>
        </p>
      </div>
    </section>
  `,
  styles: [
    `
      .auth-story {
        display: grid;
        gap: 1rem;
        color: var(--foreground);
      }
      .eyebrow {
        margin: 0;
        font-size: 0.8rem;
        font-weight: 800;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--primary);
      }
      h1 {
        margin: 0;
        font-size: clamp(2.2rem, 5vw, 4.1rem);
        line-height: 0.96;
        letter-spacing: -0.04em;
      }
      .lede {
        margin: 0;
        line-height: 1.7;
        color: rgba(22, 49, 66, 0.78);
      }
      .story-card {
        display: grid;
        grid-template-columns: 5.5rem 1fr;
        gap: 1rem;
        align-items: center;
        padding: 1rem;
        border-radius: 1.2rem;
        background: rgba(255, 255, 255, 0.72);
        border: 1px solid rgba(22, 49, 66, 0.08);
        box-shadow: 0 18px 36px rgba(44, 91, 87, 0.1);
      }
      .story-card img {
        width: 100%;
        border-radius: 1rem;
        background: var(--surface);
      }
      .story-card div {
        display: grid;
        gap: 0.35rem;
      }
      .story-card strong {
        font-size: 1rem;
      }
      .story-card span {
        color: rgba(22, 49, 66, 0.74);
        line-height: 1.5;
      }
      .auth-panel {
        display: grid;
        gap: 0.9rem;
      }
      .error-message {
        color: var(--error);
        text-align: center;
        margin: 0;
      }
      .login-link {
        text-align: center;
        margin: 0;
        font-size: 0.9rem;
        a {
          color: var(--foreground);
          display: inline-flex;
          min-height: 44px;
          align-items: center;
          padding-inline: 8px;
          font-weight: 600;
          text-decoration: underline;
          &:hover {
            text-decoration: underline;
          }
        }
      }
    `,
  ],
})
export class RegisterComponent implements OnInit {
  private authService = inject(AuthenticationService);
  private authState = inject(AuthStateService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private oauthService = new OAuthService(this.http, '/api');

  error: string | null = null;
  enabledOAuthProviders: string[] = [];
  guardianResumeToken = '';
  private readonly platformId = inject(PLATFORM_ID);

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.guardianResumeToken =
        new URLSearchParams(location.hash.replace(/^#/, '')).get('token') || '';
      if (this.guardianResumeToken)
        history.replaceState(
          history.state,
          '',
          `${location.pathname}${location.search}`
        );
    }
    void this.loadOAuthConfig();
  }

  private async loadOAuthConfig(): Promise<void> {
    try {
      const config: any = await this.http.get('/api/oauth/config').toPromise();
      if (config) {
        this.oauthService.configureProviders(config);
        this.enabledOAuthProviders = this.oauthService.getEnabledProviders();
      }
    } catch {
      // Keep unverified OAuth providers hidden when configuration is unavailable.
    }
  }

  async onRegister(data: RegisterSubmitType): Promise<void> {
    this.error = null;
    if (data.password !== data.confirmation) {
      this.error = 'Passwords do not match.';
      return;
    }
    try {
      const response = await new Promise<any>((resolve, reject) => {
        this.authService.register(submitTypeToRegisterRequest(data)).subscribe({
          next: (result) => resolve(result),
          error: (err: unknown) => reject(err),
        });
      });
      if (data.guardianConsentRequest) {
        this.error =
          response?.data?.request?.sent === false
            ? "We couldn't send the permission email, and no account was created. Check the guardian address and try again."
            : 'Your guardian request is pending. No account or profile was created. A parent or guardian must record permission before you can register.';
        return;
      }
      this.router.navigate(['/login']);
    } catch {
      this.error = 'Registration failed. Please try again.';
    }
  }

  async onOAuthProvider(event: OAuthProviderEvent): Promise<void> {
    this.error = null;

    try {
      if (await startAndroidOAuth(this.http, 'local-hub', event)) return;
      const result = await this.oauthService.initiateOAuthLogin(
        event.provider,
        'local-hub',
        true,
        event.dateOfBirth,
        event.guardianResumeToken
      );

      if (result.success) {
        await this.authState.restoreSession();
        if (!this.authState.isAuthenticated) {
          this.error =
            'Sign-in could not restore your session. Please try again.';
          return;
        }
        await this.router.navigate(['/']);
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
          await this.authState.restoreSession();
          if (!this.authState.isAuthenticated) {
            this.error =
              'Sign-in could not restore your session. Please try again.';
            return;
          }
          await this.router.navigate(['/']);
          return;
        }

        this.error =
          regResult.error || 'OAuth registration failed. Please try again.';
      } else {
        this.error =
          result.error || 'OAuth registration failed. Please try again.';
      }
    } catch {
      this.error = 'OAuth registration failed. Please try again.';
    }
  }
}
