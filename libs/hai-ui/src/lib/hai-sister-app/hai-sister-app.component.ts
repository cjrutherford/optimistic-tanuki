import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { HaiAppDirectoryService } from '../hai-types/hai-app-directory.service';

let nextId = 0;

/**
 * A "see our sister app" panel. The link follows the registry for the current
 * environment and falls back to `fallbackUrl` until (or unless) it resolves.
 */
@Component({
  selector: 'hai-sister-app',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hai-sister-app.component.html',
  styleUrl: './hai-sister-app.component.scss',
})
export class HaiSisterAppComponent {
  private readonly directory = inject(HaiAppDirectoryService);

  readonly appId = input.required<string>();
  readonly fallbackUrl = input.required<string>();
  readonly heading = input('');
  readonly body = input('');
  readonly ctaLabel = input('');
  readonly note = input<string | undefined>(undefined);

  readonly headingId = `hai-sister-app-heading-${nextId++}`;

  private readonly registryUrl = toSignal(
    toObservable(this.appId).pipe(
      switchMap((id) => this.directory.getPublicAppUrl(id))
    ),
    { initialValue: undefined }
  );

  readonly href = computed(() => this.registryUrl() || this.fallbackUrl());
}
