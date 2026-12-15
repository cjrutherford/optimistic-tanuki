import { StateMessageComponent } from '@optimistic-tanuki/common-ui';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HOME_PATH } from '../owner-nav';
import { AuthService } from '../services/auth.service';
import { OwnerAccessService } from '../services/owner-access.service';

@Component({
  selector: 'app-no-access',
  standalone: true,
  imports: [RouterLink, StateMessageComponent],
  template: `
    <section class="no-access" aria-labelledby="no-access-title">
      @if (retry) {
      <otui-state-message
        kind="error"
        tone="warning"
        headline="We couldn't verify your access"
        body="Try again to reload your permissions."
      />
      <a class="home" [routerLink]="homePath">Retry access check</a>
      } @else if (missing) {
      <h1 id="no-access-title">
        You don't have access to {{ page || 'this page' }}
      </h1>
      <p>
        Your owner role is missing the <code>{{ missing }}</code> permission.
        Ask an existing owner to add it to your role.
      </p>
      <a class="home" [routerLink]="homePath">Back to Home</a>
      } @else {
      <h1 id="no-access-title">You don't have access to the owner console</h1>
      <p>
        You're signed in, but this account has no owner role. Ask an existing
        owner to grant access, or sign in with a different account.
      </p>
      }
      <button type="button" class="signout" (click)="signOut()">
        Sign out
      </button>
    </section>
  `,
  styles: [
    `
      :host {
        display: grid;
        min-height: 100vh;
        place-items: center;
        padding: 2rem;
      }

      .no-access {
        max-width: 32rem;
        padding: 2rem;
        border: 1px solid var(--border-color);
        border-radius: var(--personality-card-radius, 12px);
        background: var(--surface);
        color: var(--foreground);
        font-family: var(--font-body, inherit);
        font-size: var(--type-body, 1rem);
        line-height: var(--line-height, 1.5);
      }

      h1 {
        margin: 0 0 1rem;
        font-family: var(--font-heading, inherit);
        font-size: var(--type-h2, 1.5rem);
        line-height: var(--heading-line-height, 1.2);
      }

      p {
        margin: 0 0 1.5rem;
      }

      .signout {
        padding: 0.625rem 1.25rem;
        border: 1px solid var(--border-color);
        border-radius: var(--personality-input-radius, 8px);
        background: var(--primary);
        color: var(--primary-text, var(--foreground));
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }

      .home {
        margin-right: 1rem;
        color: var(--primary-text, var(--primary));
      }

      .signout:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
      }
    `,
  ],
})
export class NoAccessComponent {
  private readonly auth = inject(AuthService);
  private readonly access = inject(OwnerAccessService);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

  readonly retry = this.params.get('retry') === '1';
  readonly homePath = HOME_PATH;
  /** Permission the page needs, when the owner was sent here by a page guard. */
  readonly missing = this.params.get('missing');
  readonly page = this.params.get('from');

  signOut(): void {
    this.access.reset();
    this.auth.logout();
  }
}
