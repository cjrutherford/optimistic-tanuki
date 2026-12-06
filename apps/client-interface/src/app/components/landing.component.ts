import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import { HaiSisterAppComponent } from '@optimistic-tanuki/hai-ui';
import { AuthStateService } from '../state/auth-state.service';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent, HaiSisterAppComponent],
  templateUrl: './landing.component.html',
  styleUrls: ['./landing.component.scss'],
})
export class LandingComponent implements OnInit {
  private router = inject(Router);
  private readonly authStateService = inject(AuthStateService);

  ngOnInit(): void {
    void this.restoreExistingSession();
  }

  private async restoreExistingSession(): Promise<void> {
    try {
      if (await this.authStateService.restoreSession()) {
        await this.router.navigate(['/feed']);
      }
    } catch {
      // The public landing page remains available when no browser session exists.
    }
  }

  navigateToLogin(): void {
    this.router.navigate(['/login']);
  }

  navigateToRegister(): void {
    this.router.navigate(['/register']);
  }

  scrollToWhatItsLike(): void {
    const section = document.getElementById('what-its-like');
    if (!section) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
