import { Component, AfterViewInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ThemeService } from '@optimistic-tanuki/theme-lib';
import {
  ButtonComponent,
  CardComponent,
  IconComponent,
  IconName,
} from '@optimistic-tanuki/common-ui';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, IconComponent, ButtonComponent, CardComponent],
  templateUrl: './landing.component.html',
  styleUrls: ['./landing.component.scss'],
})
export class LandingComponent implements AfterViewInit, OnDestroy {
  private router = inject(Router);
  private themeService = inject(ThemeService);
  private destroy$ = new Subject<void>();

  heroGradient = '';
  buttonGradient = '';
  accentColor = '';
  secondaryColor = '';

  features: { icon: IconName; title: string; description: string }[] = [
    {
      icon: 'compass',
      title: 'Plan the work',
      description:
        'Break a personal project into tasks and keep the next action visible.',
    },
    {
      icon: 'flame',
      title: 'Keep useful context',
      description:
        'Save notes and journal entries alongside the project they belong to.',
    },
    {
      icon: 'shield',
      title: 'Make time visible',
      description:
        'Use task timers and time entries to understand where effort goes.',
    },
    {
      icon: 'book',
      title: 'Notice project risks',
      description:
        'Track blockers and risks with the rest of the project plan.',
    },
  ];

  stats = [
    { value: 'Plan', label: 'Projects and priorities stay visible' },
    { value: 'Work', label: 'Tasks, notes, and timers stay connected' },
    { value: 'Adapt', label: 'Risks and changes stay reviewable' },
    { value: 'Ship', label: 'Progress stays clear enough to finish' },
  ];

  ngAfterViewInit() {
    this.updateGradients();
    this.subscribeToThemeChanges();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private subscribeToThemeChanges(): void {
    this.themeService.generatedTheme$
      .pipe(takeUntil(this.destroy$))
      .subscribe((theme) => {
        if (theme) {
          this.updateGradients();
        }
      });
  }

  private updateGradients(): void {
    this.heroGradient = this.themeService.getHeaderGradient();
    this.buttonGradient = this.themeService.getButtonGradient('primary');

    const theme = this.themeService['generatedTheme'].getValue();
    if (theme) {
      this.accentColor = theme.colors.primary;
      this.secondaryColor = theme.colors.secondary;
    } else {
      this.accentColor = '#ff6b35';
      this.secondaryColor = '#00d4ff';
    }
  }

  navigateToLogin(): void {
    this.router.navigate(['/login']);
  }

  navigateToRegister(): void {
    this.router.navigate(['/register']);
  }
}
