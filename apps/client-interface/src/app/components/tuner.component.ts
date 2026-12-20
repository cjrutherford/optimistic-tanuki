import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';

interface ServerEntry {
  serverId: string;
  name: string;
  origin: string;
  owner: string;
  owned: boolean;
  listed: boolean;
  access?: 'private' | 'members' | 'public';
  connected: boolean;
  active: boolean;
  moderators: string[];
}
@Component({
  selector: 'app-tuner',
  standalone: true,
  imports: [FormsModule, ButtonComponent, TextInputComponent, RouterLink],
  styles: [
    `
      :host {
        display: block;
        max-width: 52rem;
        margin: auto;
        padding: clamp(1rem, 4vw, 3rem);
        overflow-wrap: anywhere;
      }
      section,
      article {
        padding-block: 1rem;
        border-block-start: 1px solid currentColor;
      }
      otui-button {
        display: inline-block;
        margin: 0.3rem 0.5rem 0.3rem 0;
      }
      code {
        user-select: all;
      }
      p {
        line-height: 1.55;
      }
      a {
        color: inherit;
      }
      .badge {
        border: 1px solid currentColor;
        border-radius: 1rem;
        padding: 0.1rem 0.5rem;
        font-size: 0.7em;
        vertical-align: middle;
      }
    `,
  ],
  template: `
    <a routerLink="/settings">Back to settings</a>
    <h1>Tuner Daemon</h1>
    <p role="status">{{ notice() }}</p>
    @if(origin&&challenge&&!registered()){
    <section>
      <h2>Register this server</h2>
      <p>
        Only continue if you started setup at <strong>{{ origin }}</strong
        >. OT will verify its installation key and apply the directory choice
        you made there. Your OT name appears on the sign-in screen.
      </p>
      <lib-text-input label="Server name" [(ngModel)]="name" [maxlength]="80" />
      <otui-button
        [disabled]="busy() || !name.trim()"
        (click)="save({ action: 'register', origin, challenge, name })"
        >Verify and register</otui-button
      >
    </section>
    } @if(registered();as entry){
    <h2>Finish setup on the server</h2>
    <p>
      Point TD_OT_KEY_FILE to the generated ot-installation.pem file. Set the
      values below, restart Tuner Daemon and sign in there to activate the
      connection.
    </p>
    <p>
      <code>TD_OT_SERVER_ID={{ entry.serverId }}</code
      ><br /><code>TD_PUBLIC_ORIGIN={{ entry.origin }}</code
      ><br /><code>TD_OT_ISSUER={{ entry.issuer }}</code
      ><br /><code>TD_OT_LISTED={{ entry.listed }}</code>
    </p>
    } @if(profile();as p){
    <section>
      <h2>Private recommendations</h2>
      <p>
        Your OT profile is {{ p.name }}. Owners can use your profile ID to
        appoint you as a moderator. <code>{{ p.profileId }}</code>
      </p>
      @for(choice of policies;track choice.id){
      <otui-button
        [disabled]="busy()"
        [variant]="choice.id === p.policy ? 'primary' : 'outlined'"
        (click)="save({ action: 'privacy', policy: choice.id })"
        >{{ choice.name }}</otui-button
      >
      }
    </section>
    }
    <h2>Connected servers</h2>
    <p>
      Disconnecting stops future sync and social access. The server keeps its
      last local copy. Saved recordings stay on the server.
    </p>
    @for(s of servers();track s.serverId){ @if(s.connected||s.owned){
    <article>
      <h3>
        {{ s.name }}
        @if(s.access==='public'){<small class="badge">Public</small>}
      </h3>
      <a [href]="s.origin" rel="noreferrer">{{ s.origin }}</a> · {{ s.owner }}
      <p>
        {{
          s.active
            ? s.listed
              ? 'Members directory'
              : 'Unlisted'
            : 'Waiting for first sign-in'
        }}
      </p>
      @if(s.connected){<otui-button
        variant="outlined"
        (click)="save({ action: 'disconnect', serverId: s.serverId })"
        >Disconnect</otui-button
      >} @if(s.owned){
      <p>
        Server ID <code>{{ s.serverId }}</code>
      </p>
      <otui-button
        variant="outlined"
        (click)="
          save({ action: 'listing', serverId: s.serverId, listed: !s.listed })
        "
        >{{ s.listed ? 'Make unlisted' : 'List for members' }}</otui-button
      >
      <lib-text-input
        label="Moderator profile ID"
        [(ngModel)]="moderators[s.serverId]"
      />
      <otui-button
        [disabled]="!moderators[s.serverId]"
        (click)="
          save({
            action: 'moderator',
            serverId: s.serverId,
            profileId: moderators[s.serverId],
            enabled: true
          })
        "
        >Appoint moderator</otui-button
      >
      @for(id of s.moderators;track id){
      <p>
        {{ id }}
        <otui-button
          variant="outlined"
          (click)="
            save({
              action: 'moderator',
              serverId: s.serverId,
              profileId: id,
              enabled: false
            })
          "
          >Remove moderator</otui-button
        >
      </p>
      } @if(confirmId===s.serverId){
      <p>Revocation disables access for all members of this installation.</p>
      <otui-button (click)="save({ action: 'revoke', serverId: s.serverId })"
        >Confirm revocation</otui-button
      >
      <otui-button variant="outlined" (click)="confirmId = ''"
        >Cancel</otui-button
      >
      }@else{<otui-button variant="outlined" (click)="confirmId = s.serverId"
        >Revoke installation</otui-button
      >} }
    </article>
    }}
    <h2>Members directory</h2>
    @for(s of servers();track s.serverId){ @if(s.active&&s.listed){
    <article>
      <a [href]="s.origin" rel="noreferrer">{{ s.name }}</a> ·
      {{ s.owner }} @if(s.access==='public'){<small class="badge">Public</small
      >}
      <p>{{ s.origin }}</p>
    </article>
    } }
  `,
})
export class TunerComponent {
  private http = inject(HttpClient);
  private url = inject(API_BASE_URL) + '/tuner/v1/settings';
  private query = inject(ActivatedRoute).snapshot.queryParamMap;
  origin = this.query.get('origin');
  challenge = this.query.get('challenge');
  name = '';
  confirmId = '';
  moderators: Record<string, string> = {};
  notice = signal('');
  busy = signal(false);
  servers = signal<ServerEntry[]>([]);
  registered = signal<(ServerEntry & { issuer: string }) | null>(null);
  profile = signal<{ policy: string; profileId: string; name: string } | null>(
    null
  );
  policies = [
    { id: 'following', name: 'People I follow' },
    { id: 'everyone', name: 'All OT members' },
    { id: 'nobody', name: 'Nobody' },
  ];
  ngOnInit() {
    void this.save({ action: 'list' });
  }
  private request(body: object) {
    return firstValueFrom(this.http.post<any>(this.url, body));
  }
  async save(body: { action: string; [key: string]: unknown }) {
    if (this.busy()) return;
    this.busy.set(true);
    this.notice.set('Working…');
    try {
      const result = await this.request(body);
      if (body.action === 'register') this.registered.set(result);
      this.servers.set(
        (body.action === 'list'
          ? result
          : await this.request({ action: 'list' })
        ).servers
      );
      this.profile.set(
        await this.request({ action: 'privacy' }).catch(() => null)
      );
      this.notice.set(body.action === 'list' ? '' : 'Settings saved.');
    } catch {
      this.notice.set(
        body.action === 'register'
          ? 'Verification failed. Start a fresh challenge from the server and check its public HTTPS address.'
          : 'Could not load or save Tuner settings. Please try again.'
      );
    } finally {
      this.busy.set(false);
    }
  }
}
