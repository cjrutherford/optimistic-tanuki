import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  loginFeedback,
  LoginBlockComponent,
  type LoginChallenge,
  OAuthProviderEvent,
  startAndroidOAuth,
  OAuthService,
} from '@optimistic-tanuki/auth-ui';
import { LoginType } from '@optimistic-tanuki/ui-models';
import { AuthStateService } from '../../services/auth-state.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, LoginBlockComponent, RouterModule],
  template: `
    <section class="auth-shell">
      <!-- <div class="auth-story">
        <p class="eyebrow">Towne Square</p>
        <h1>Your city, your people, your next block-level update.</h1>
        <p class="lede">
          Sign in to join neighborhood conversations, browse local communities,
          and take part in the civic pulse around you.
        </p>
        <div class="story-card">
          <img
            src="assets/ts.png"
            alt="Towne Square neighborhood illustration"
          />
          <div>
            <strong>Live local.</strong>
            <span
              >Jump back into communities, events, classifieds, and city
              posts.</span
            >
          </div>
        </div>
      </div> -->
      <div class="auth-panel">
        <lib-login-block
          appId="local-hub"
          [ageGateEnabled]="true"
          [challenge]="challenge"
          [errorMessage]="error || ''"
          title="Welcome to Towne Square"
          description="Sign in to join communities and connect with your neighbors."
          heroSrc="assets/ts.png"
          heroAlt="Towne Square neighborhood illustration"
          (submitEvent)="onLogin($event)"
          [enabledOAuthProviders]="enabledOAuthProviders"
          (oauthProviderSelected)="onOAuthProvider($event)"
        ></lib-login-block>
        <p class="register-link">
          Don't have an account?
          <a routerLink="/register">Create one</a>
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
      .register-link {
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
export class LoginComponent {
  private authState = inject(AuthStateService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private oauthService = new OAuthService(this.http, '/api');

  challenge: LoginChallenge | null = null;
  error: string | null = null;
  enabledOAuthProviders: string[] = [];

  constructor() {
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

  async onLogin(credentials: LoginType): Promise<void> {
    this.error = null;
    try {
      const result = await this.authState.login(credentials);
      if (result === 'pending' || result === 'pending-undelivered') {
        this.error =
          result === 'pending'
            ? 'A parent or guardian permission request was sent. Sign in again after they approve it.'
            : 'The guardian permission email could not be sent. Check the guardian address and try again.';
        return;
      }
      const returnUrl =
        this.route.snapshot.queryParamMap.get('returnUrl') || '/';
      this.router.navigateByUrl(returnUrl);
    } catch (error) {
      const feedback = loginFeedback(error);
      this.challenge = feedback.code;
      this.error = feedback.message;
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
        event.dateOfBirth
      );

      if (result.success) {
        await this.authState.restoreSession();
        if (!this.authState.isAuthenticated) {
          this.error =
            'Sign-in could not restore your session. Please try again.';
          return;
        }
        const returnUrl =
          this.route.snapshot.queryParamMap.get('returnUrl') || '/';
        await this.router.navigateByUrl(returnUrl);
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
          const returnUrl =
            this.route.snapshot.queryParamMap.get('returnUrl') || '/';
          await this.router.navigateByUrl(returnUrl);
          return;
        }

        this.error = regResult.error || 'OAuth login failed. Please try again.';
      } else {
        this.error = result.error || 'OAuth login failed. Please try again.';
      }
    } catch {
      this.error = 'OAuth login failed. Please try again.';
    }
  }
}
