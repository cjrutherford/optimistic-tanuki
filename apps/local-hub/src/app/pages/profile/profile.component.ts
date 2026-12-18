import { PickerContext } from '../new-message/picker-context';
import { OptomisitcTanukiAPIService as ChatAPIService } from '@optimistic-tanuki/chat-ui-data-access';
import {
  ButtonComponent,
  ErrorStateComponent,
} from '@optimistic-tanuki/common-ui';
import {
  Component,
  HostListener,
  inject,
  signal,
  OnInit,
  OnDestroy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, NavigationStart, Router } from '@angular/router';
import { Subject, firstValueFrom } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { OptomisitcTanukiAPIService as ProfileAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { ProfileDto } from '@optimistic-tanuki/ui-models';
import { AuthStateService } from '../../services/auth-state.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ButtonComponent, ErrorStateComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
})
export class ProfileComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private chat = inject(ChatAPIService);
  private picker = PickerContext.current(this.router);
  private readonly origin =
    this.router.getCurrentNavigation()?.previousNavigation?.id;
  private generation = 0;
  opening = signal(false);
  chatError = signal(false);
  private profiles = inject(ProfileAPIService);
  private authState = inject(AuthStateService);
  private destroy$ = new Subject<void>();

  profile = signal<ProfileDto | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  isOwnProfile = signal(false);

  @HostListener('window:ot:session-reset')
  clearPicker() {
    this.picker?.clear();
    this.picker = undefined;
  }

  ngOnInit(): void {
    const origin = this.origin;
    if (this.picker) {
      this.router.events.pipe(takeUntil(this.destroy$)).subscribe((event) => {
        if (!(event instanceof NavigationStart) || !this.picker) return;
        // Angular keeps only the immediately preceding navigation. Bind its
        // private info to the exact history entry that opened this profile.
        if (
          event.navigationTrigger === 'popstate' &&
          origin !== undefined &&
          event.restoredState?.navigationId === origin &&
          event.url === '/messages/new'
        ) {
          this.picker.allowReturn(event.id);
        } else if (PickerContext.current(this.router) !== this.picker) {
          this.clearPicker();
        }
      });
    }
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const id = params.get('id')?.trim() ?? '';
      if (this.picker?.recipient !== id) this.clearPicker();
      this.loadProfile(id);
    });
  }

  ngOnDestroy(): void {
    this.generation++;
    this.destroy$.next();
    this.destroy$.complete();
  }

  async loadProfile(id: string): Promise<void> {
    this.profile.set(null);
    this.error.set(null);
    this.loading.set(true);
    this.isOwnProfile.set(false);
    const generation = ++this.generation;
    this.opening.set(false);
    this.chatError.set(false);
    try {
      const profile = id
        ? await firstValueFrom(
            this.profiles.profileControllerGetProfileById<ProfileDto>(id)
          )
        : await firstValueFrom(
            this.profiles.profileControllerGetCurrentProfile<ProfileDto>()
          );
      if (generation !== this.generation) return;
      if (id && profile.id !== id) throw new Error('Profile mismatch');
      this.profile.set(profile);
      const actingId = this.authState.getActingProfileId();
      this.isOwnProfile.set(!!actingId && profile?.id === actingId);
    } catch {
      if (generation !== this.generation) return;
      this.error.set('Could not load this profile. Please try again.');
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  goBack(): void {
    if (
      this.picker &&
      this.picker.owner === this.authState.getActingProfileId()
    ) {
      this.router.navigate(['/messages/new'], { info: this.picker });
      return;
    }
    this.router.navigate([
      this.route.snapshot?.queryParamMap.get('from') === 'account'
        ? '/account'
        : '/',
    ]);
  }

  async contactSeller(): Promise<void> {
    const profile = this.profile();
    const actor = this.authState.getUserData();
    if (!profile?.id || this.opening()) return;
    if (!actor) {
      await this.router.navigate(['/login'], {
        queryParams: {
          returnUrl: this.router
            .createUrlTree(['/profile', profile.id])
            .toString(),
        },
      });
      return;
    }
    if (
      !actor.profileId ||
      actor.profileId === profile.id ||
      (profile.userId && actor.userId === profile.userId) ||
      (profile.appScope != null &&
        !['global', 'local-hub'].includes(profile.appScope)) ||
      (this.picker && this.picker.owner !== actor.profileId)
    ) {
      this.chatError.set(true);
      return;
    }

    const generation = this.generation;
    const current = () =>
      generation === this.generation &&
      this.authState.getUserData()?.profileId === actor.profileId;
    this.opening.set(true);
    this.chatError.set(false);
    try {
      const conversation = await firstValueFrom(
        this.chat.chatControllerGetOrCreateDirectChat({
          recipientProfileId: profile.id,
        })
      );
      if (current())
        await this.router.navigate(['/messages'], {
          queryParams: { conversation: conversation.id },
        });
    } catch {
      if (current()) this.chatError.set(true);
    } finally {
      if (generation === this.generation) this.opening.set(false);
    }
  }
}
