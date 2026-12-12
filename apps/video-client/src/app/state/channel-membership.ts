import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChannelDto } from '@optimistic-tanuki/ui-models';
import { VideoService } from '../services/video.service';
import { AuthStateService } from './auth-state.service';

@Injectable()
export class ChannelMembership {
  private readonly auth = inject(AuthStateService);
  private readonly api = inject(VideoService);
  private channel?: ChannelDto;
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly subscribed = signal(false);
  readonly error = signal('');
  async load(channel?: ChannelDto) {
    this.channel = channel;
    this.visible.set(false);
    this.error.set('');
    this.busy.set(false);
    if (!channel) return;
    await this.auth.ensureSession();
    const viewer = this.auth.getDecodedTokenValue();
    if (
      !viewer?.profileId ||
      viewer.userId === channel.userId ||
      this.channel !== channel
    )
      return;
    try {
      const rows = await firstValueFrom(
        this.api.getUserSubscriptions(viewer.userId)
      );
      if (this.channel !== channel) return;
      this.subscribed.set(rows.some((r) => r.channelId === channel.id));
      this.visible.set(true);
    } catch {
      if (this.channel === channel)
        this.error.set(
          'Could not load your subscriptions. Reload to try again.'
        );
    }
  }
  async change(subscribe: boolean) {
    const viewer = this.auth.getDecodedTokenValue();
    const channel = this.channel;
    if (!viewer || !channel || !this.visible() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (subscribe)
        await firstValueFrom(
          this.api.subscribeToChannel({
            channelId: channel.id,
            userId: viewer.userId,
            profileId: viewer.profileId,
          })
        );
      else
        await firstValueFrom(
          this.api.unsubscribeFromChannel(channel.id, viewer.userId)
        );
      if (this.channel === channel) this.subscribed.set(subscribe);
    } catch {
      if (this.channel === channel)
        this.error.set('Could not update your subscription. Please try again.');
    } finally {
      if (this.channel === channel) this.busy.set(false);
    }
  }
}
