import {
  Component,
  computed,
  afterNextRender,
  ElementRef,
  HostListener,
  inject,
  Injector,
  signal,
  OnInit,
  OnDestroy,
  PLATFORM_ID,
  Inject,
  effect,
  untracked,
  ViewChild,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, RouterModule } from '@angular/router';
import { ThemeColors } from '@optimistic-tanuki/theme-lib';
import { Observable, Subscription, filter } from 'rxjs';
import { map, shareReplay, startWith } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';
import { AuthGuard } from './guards/auth.guard';
import { AuthStateService } from './state/auth-state.service';
import { ProfileContext } from './profile.context';
import { TitleService } from './title.service';
import {
  AppBarComponent,
  buildAppShellNavItems,
  NavSidebarComponent,
  NavItem,
} from '@optimistic-tanuki/navigation-ui';
import { Router } from '@angular/router';
import { ProfileService } from './profile.service';
import { ProfileDto } from '@optimistic-tanuki/ui-models';
import {
  ChatUiComponent,
  ChatContact,
  ChatConversation,
  ChatMessage,
  ChatMessageSubmission,
  SocketChatService,
} from '@optimistic-tanuki/chat-ui';
import {
  NotificationBellComponent,
  NotificationService,
  Notification,
} from '@optimistic-tanuki/notification-ui';
import { ChatService, toChatMessage } from './chat.service';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import {
  GlobalSearchComponent,
  SearchResult,
} from '@optimistic-tanuki/search-ui';
import {
  DevInfoComponent,
  PublicInfoFooterComponent,
} from '@optimistic-tanuki/common-ui';
import { HaiAboutTagComponent } from '@optimistic-tanuki/hai-ui';
import { MessageComponent } from '@optimistic-tanuki/message-ui';
import { PersonalitySceneComponent } from '@optimistic-tanuki/motion-ui';
import { PersonalityBackdropComponent } from '@optimistic-tanuki/theme-ui';
import { BugReportUiComponent } from '@optimistic-tanuki/bug-report-ui';

const AUTH_NAV_LINKS = [
  {
    label: 'Guardian controls',
    route: '/guardian',
    description: 'View linked teen accounts and manage delegated access',
  },
  {
    label: 'Workspace',
    description: 'Core social workflow',
    children: [
      {
        label: 'Feed',
        route: '/feed',
        description: 'Latest updates from your network',
        exact: true,
      },
      {
        label: 'Explore',
        route: '/explore',
        description: 'Find people, posts, and topics',
      },
      {
        label: 'Activity',
        route: '/activity',
        description: 'Review recent actions and progress',
      },
    ],
  },
  {
    label: 'Connection spaces',
    description: 'Scoped collaboration and discussion',
    children: [
      {
        label: 'Communities',
        route: '/communities',
        description: 'Member spaces and shared permissions',
      },
      {
        label: 'Forum',
        route: '/forum',
        description: 'Threaded discussions and longer-form topics',
      },
      {
        label: 'Messages',
        route: '/messages',
        description: 'Direct conversations and follow-up',
      },
    ],
  },
  {
    label: 'Account',
    description: 'Identity, alerts, and appearance',
    children: [
      {
        label: 'Notifications',
        route: '/notifications',
        description: 'Unread alerts and attention items',
      },
      {
        label: 'Settings',
        route: '/settings',
        description: 'Profile, privacy, and appearance',
      },
    ],
  },
] as const;

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    AppBarComponent,
    NavSidebarComponent,
    ChatUiComponent,
    NotificationBellComponent,
    GlobalSearchComponent,
    DevInfoComponent,
    PublicInfoFooterComponent,
    HaiAboutTagComponent,
    MessageComponent,
    PersonalitySceneComponent,
    PersonalityBackdropComponent,
    BugReportUiComponent,
  ],
})
export class AppComponent implements OnInit, OnDestroy {
  themeName = signal('light-theme');
  urlSub!: Subscription;

  public authState = inject(AuthStateService);
  public profileService = inject(ProfileService);
  public profileContext = inject(ProfileContext);
  private titleService = inject(TitleService);
  public currentUrl$!: Observable<string>;

  private chatService = inject(ChatService);
  private socketChatService = inject(SocketChatService);
  private profiles = inject(OptomisitcTanukiAPIService);
  private notificationService = inject(NotificationService);
  private injector = inject(Injector);

  @ViewChild('chatLauncher')
  private chatLauncher?: ElementRef<HTMLButtonElement>;
  @ViewChild('chatPanel') private chatPanel?: ElementRef<HTMLElement>;

  constructor(
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
    // Authentication can precede the profile fetch on a fresh login.
    effect(() => {
      if (!this.isAuthenticated()) return;
      const profile = this.profileService.getCurrentUserProfile();
      untracked(() => {
        if (
          this.selectedProfile() &&
          this.selectedProfile()?.id !== profile?.id
        )
          this.clearSessionViews();
        this.selectedProfile.set(profile);
        if (profile && profile.id !== this.notificationProfileId)
          this.loadNotifications();
      });
    });
    effect(() => {
      this.notifications.set(this.notificationService.notifications());
      this.unreadCount.set(this.notificationService.unreadCount());
    });
  }

  title = 'client-interface';
  readonly haiAboutConfig = {
    appId: 'optimistic-tanuki',
    appName: 'Optimistic Tanuki',
    appTagline: 'Your people, conversations, and shared interests.',
    appDescription:
      'Optimistic Tanuki is an early-access place to share posts, connect with people, and join communities around your interests.',
    appUrl: '/',
    accountNotice:
      'Optimistic Tanuki and Towne Square use the same account credentials. Sign in separately in each app.',
  };
  readonly publicFooterTagline =
    'Built around people and the interests they share.';
  isNavExpanded = signal(false);
  isAuthenticated = signal(false);
  selectedProfile = signal<ProfileDto | null>(null);
  navItems = signal<NavItem[]>([]);
  currentPath = signal('/');

  chatContacts: ChatContact[] = [];
  chatConversations: ChatConversation[] = [];
  showChat = signal(false);
  chatEverOpened = signal(false);
  conversationToOpen = signal<{ id: string; requestId: number } | null>(null);
  private conversationOpenRequestId = 0;
  readonly chatConnection = signal<'connecting' | 'connected' | 'reconnecting'>(
    'connecting'
  );
  private chatDisposers: Array<() => void> = [];
  private chatLoad = 0;
  private pendingMessages: ChatMessage[] | null = null;
  private sessionViewGeneration = 0;
  chatInitialized = signal(false);
  isMobileViewport = signal(false);

  notifications = signal<Notification[]>([]);
  unreadCount = signal(0);
  workspaceSummary = computed(() => {
    if (!this.isAuthenticated()) {
      return null;
    }

    const url = this.currentPath();
    if (url.startsWith('/communities')) {
      return {
        eyebrow: 'Communities',
        title: 'Work inside scoped member spaces',
        description:
          'Use communities for audience-specific posting, permissions, and group context.',
      };
    }
    if (url.startsWith('/forum')) {
      return {
        eyebrow: 'Forum',
        title: 'Thread conversations that need more structure',
        description:
          'Use the forum for deeper discussions, durable topics, and referenceable decisions.',
      };
    }
    if (url.startsWith('/messages')) {
      return null;
    }
    if (url.startsWith('/settings') || url.startsWith('/notifications')) {
      return {
        eyebrow: 'Account',
        title: 'Keep identity and alerts in shape',
        description:
          'Profile, privacy, theme, and notifications stay together so account maintenance feels deliberate instead of scattered.',
      };
    }
    return {
      eyebrow: 'Feed',
      title: 'Start with the live network pulse',
      description:
        'The feed is the fastest way to catch up, then branch into communities, forum threads, or direct follow-up.',
    };
  });
  suppressFixedChatOverlays = computed(() => {
    const url = this.currentPath();
    if (url.startsWith('/messages')) {
      return true;
    }

    return this.isMobileViewport() && /^\/communities\/[^/]+\/chat/.test(url);
  });

  get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  ngOnInit() {
    this.updateViewportState();

    this.currentUrl$ = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event: NavigationEnd) => event.urlAfterRedirects),
      startWith(this.router.url)
    );
    this.currentPath.set(this.router.url);

    this.authState.isAuthenticated$.subscribe({
      next: (isAuthenticated) => {
        const wasAuthenticated = this.isAuthenticated();
        this.isAuthenticated.set(isAuthenticated);
        if (!isAuthenticated) this.clearSessionViews();
        this.updateNavItems();

        if (
          wasAuthenticated &&
          !isAuthenticated &&
          this.router.routerState.snapshot.root.firstChild?.routeConfig?.canActivate?.includes(
            AuthGuard
          )
        ) {
          void this.router.navigate(['/login'], { replaceUrl: true });
        }
      },
    });

    this.chatDisposers.push(
      this.socketChatService.onMessage((message) => {
        this.pendingMessages?.push(message);
        this.appendFloatingChatMessage(message);
      }),
      this.socketChatService.onConnectionState((connected) => {
        const recovering = this.chatConnection() === 'reconnecting';
        this.chatConnection.set(
          connected
            ? 'connected'
            : this.chatConnection() === 'connecting'
            ? 'connecting'
            : 'reconnecting'
        );
        if (connected && recovering && this.chatEverOpened())
          void this.loadChatData();
      })
    );

    // Subscribe to currentUrl$ to update active state
    this.currentUrl$.subscribe((url) => {
      this.currentPath.set(url);
      this.updateNavItems();
    });
  }

  ngOnDestroy() {
    this.chatDisposers.forEach((dispose) => dispose());
    if (this.urlSub) {
      this.urlSub.unsubscribe();
    }
  }

  @HostListener('window:ot:session-reset')
  clearSessionViews() {
    this.notificationProfileId = undefined;
    this.notificationService.reset();
    this.sessionViewGeneration++;
    this.chatLoad++;
    this.pendingMessages = null;
    this.chatConnection.set('connecting');
    this.selectedProfile.set(null);
    this.chatContacts = [];
    this.chatConversations = [];
    this.showChat.set(false);
    this.chatEverOpened.set(false);
    this.chatInitialized.set(false);
    this.conversationToOpen.set(null);
    this.notifications.set([]);
    this.unreadCount.set(0);
    this.socketChatService.destroy();
  }

  @HostListener('window:resize')
  onResize() {
    this.updateViewportState();
  }

  updateNavItems() {
    this.navItems.set(
      buildAppShellNavItems({
        isAuthenticated: this.isAuthenticated(),
        currentUrl: this.currentPath(),
        navigate: (route) => this.navigateTo(route),
        authAction: () => this.loginOutButton(),
        links: [...AUTH_NAV_LINKS],
        guestLinks: [
          {
            label: 'Register',
            route: '/register',
            description: 'Create your network and profile',
            exact: true,
          },
        ],
      })
    );
  }

  toggleNav() {
    this.isNavExpanded.set(!this.isNavExpanded());
  }

  navigateTo(path: string) {
    console.log(`Navigating to ${path}`);
    this.router.navigate([path]);
    this.isNavExpanded.set(false);
  }

  toggleChat() {
    if (this.showChat()) {
      this.closeChat();
      return;
    }

    this.openFloatingChat();
  }

  closeChat() {
    if (!this.showChat()) return;

    this.showChat.set(false);
    afterNextRender(() => this.chatLauncher?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  private openFloatingChat() {
    this.chatEverOpened.set(true);
    this.showChat.set(true);
    afterNextRender(
      () => {
        if (this.showChat()) this.chatPanel?.nativeElement.focus();
      },
      { injector: this.injector }
    );

    if (!this.chatInitialized()) {
      void this.loadChatData();
    } else if (this.chatConnection() !== 'connected') {
      const profile = this.profileService.getCurrentUserProfile();
      if (profile && profile.id === this.selectedProfile()?.id)
        this.socketChatService.getConversations(profile.id);
    }
  }

  async startChatWithUser(otherProfileId: string) {
    const generation = this.sessionViewGeneration;
    const currentProfile = this.profileService.getCurrentUserProfile();
    if (!currentProfile) {
      console.error('No current profile found');
      return;
    }

    try {
      const conversation = await this.chatService.startDirectChat(
        otherProfileId
      );

      if (generation !== this.sessionViewGeneration) return;
      this.showChat.set(true);
      this.chatEverOpened.set(true);
      afterNextRender(
        () => {
          if (this.showChat()) this.chatPanel?.nativeElement.focus();
        },
        { injector: this.injector }
      );

      if (!this.chatInitialized()) {
        await this.loadChatData();
      }

      if (generation !== this.sessionViewGeneration) return;
      const existingContact = this.chatContacts.find(
        (c) => c.id === conversation.id
      );
      if (!existingContact) {
        const profile = await this.fetchProfile(otherProfileId);
        if (generation !== this.sessionViewGeneration) return;
        this.chatContacts = [
          ...this.chatContacts,
          {
            id: conversation.id,
            name: profile?.profileName || 'Unknown',
            profilePic: profile?.profilePic,
          },
        ];

        this.chatConversations = [
          ...this.chatConversations,
          {
            id: conversation.id,
            participants: conversation.participants,
            messages: [],
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
          },
        ];
      }

      this.openChat(conversation.id);
    } catch (err) {
      console.error('Failed to start chat:', err);
    }
  }

  async openChat(conversationId: string) {
    const contact = this.chatContacts.find((c) => c.id === conversationId);
    if (contact) {
      this.conversationToOpen.set({
        id: contact.id,
        requestId: ++this.conversationOpenRequestId,
      });
    }
  }

  async handleFloatingMessageSubmitted(
    event: ChatMessageSubmission & { conversationId: string }
  ) {
    const senderId = this.profileService.getCurrentUserProfile()?.id;
    const conversation = this.chatConversations.find(
      (item) => item.id === event.conversationId
    );
    if (
      !senderId ||
      senderId !== this.selectedProfile()?.id ||
      !conversation?.participants.includes(senderId)
    ) {
      event.settle(false);
      return;
    }
    const generation = this.sessionViewGeneration;
    const draft = {
      conversationId: conversation.id,
      content: event.content,
      senderId,
      recipientId: conversation.participants.filter((id) => id !== senderId),
      type: 'chat' as const,
    };
    try {
      const receipt = await this.socketChatService.sendDraftMessage(draft);
      if (!receipt.messageId || generation !== this.sessionViewGeneration) {
        event.settle(false);
        return;
      }
      // A retry can be acknowledged without another socket broadcast.
      this.appendFloatingChatMessage({
        ...draft,
        id: receipt.messageId,
        timestamp: new Date(),
      });
      event.settle(true);
    } catch {
      event.settle(false);
    }
  }

  private async fetchProfile(profileId: string): Promise<ProfileDto | null> {
    try {
      return await firstValueFrom(
        this.profiles.profileControllerGetProfileById<ProfileDto>(profileId)
      );
    } catch {
      return null;
    }
  }

  async loadChatData() {
    const profile = this.profileService.getCurrentUserProfile();
    if (!profile) return;
    if (this.selectedProfile() && this.selectedProfile()?.id !== profile.id)
      this.clearSessionViews();
    this.selectedProfile.set(profile);
    const load = ++this.chatLoad;
    const pending: ChatMessage[] = [];
    this.pendingMessages = pending;
    try {
      this.socketChatService.getConversations(profile.id);
      const conversations = await this.chatService.getConversations(profile.id);
      if (load !== this.chatLoad) return;
      if (!conversations.length) {
        this.chatContacts = [];
        this.chatConversations = [];
        this.chatInitialized.set(true);
        return;
      }
      const ids = [...new Set(conversations.flatMap((c) => c.participants))];
      const [profiles, histories] = await Promise.all([
        ids.length ? this.fetchProfiles(ids) : [],
        Promise.all(
          conversations.map(async (c) => {
            try {
              return (await this.chatService.getMessages(c.id)).map(
                toChatMessage
              );
            } catch {
              return [];
            }
          })
        ),
      ]);
      if (
        load !== this.chatLoad ||
        this.profileService.getCurrentUserProfile()?.id !== profile.id
      )
        return;
      const profileMap = new Map(profiles.map((p) => [p.id, p]));
      this.chatConversations = conversations.map((c, index) => {
        const previous = this.chatConversations.find(
          (item) => item.id === c.id
        );
        const messages = new Map(
          [
            ...histories[index],
            ...(previous?.messages ?? []),
            ...pending.filter((m) => m.conversationId === c.id),
          ].map((m) => [m.id, m])
        );
        return {
          id: c.id,
          participants: c.participants,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          messages: [...messages.values()].sort(
            (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
          ),
        };
      });
      this.chatContacts = conversations
        .filter((c) => c.participants.length)
        .map((conv) => {
          const other = conv.participants.find((id) => id !== profile.id);
          const peer = other ? profileMap.get(other) : undefined;
          return {
            id: conv.id,
            name: peer?.profileName || conv.title || 'Unknown',
            profilePic: peer?.profilePic,
          };
        });
      this.chatInitialized.set(true);
    } catch (err) {
      console.error('Failed to load chat data:', err);
    } finally {
      if (load === this.chatLoad) this.pendingMessages = null;
    }
  }

  private appendFloatingChatMessage(message: ChatMessage): void {
    this.chatConversations = this.chatConversations.map((conversation) => {
      if (
        conversation.id !== message.conversationId ||
        conversation.messages.some((existing) => existing.id === message.id)
      ) {
        return conversation;
      }

      return {
        ...conversation,
        messages: [...conversation.messages, message],
        updatedAt: message.timestamp,
      };
    });
  }

  private async fetchProfiles(profileIds: string[]): Promise<ProfileDto[]> {
    return firstValueFrom(
      this.profiles.profileControllerGetProfilesByIds<ProfileDto[]>({
        ids: profileIds,
      })
    ) as Promise<ProfileDto[]>;
  }

  loginOutButton() {
    if (this.isAuthenticated()) {
      console.log('Logging out...');
      // This tab owns the navigation. Other tabs react to the auth transition.
      this.isAuthenticated.set(false);
      this.authState.logout();
      this.router.navigate(['/login']);
    } else {
      console.log('Navigating to login page...');
      this.router.navigate(['/login']);
    }
  }

  private notificationProfileId?: string;

  loadNotifications() {
    const profile = this.profileService.getCurrentUserProfile();
    if (!profile) return;

    this.notificationProfileId = profile.id;
    this.notificationService.loadNotifications(profile.id);

    // Sync component signals with service signals
    this.notifications.set(this.notificationService.notifications());
    this.unreadCount.set(this.notificationService.unreadCount());
  }

  onNotificationClick(notification: Notification) {
    if (notification.type === 'message') {
      this.router.navigate(['/messages']);
    } else if (notification.actionUrl) {
      this.router.navigate([notification.actionUrl]);
    }
    if (!notification.isRead) {
      this.notificationService.markAsRead(notification.id).subscribe({
        error: (err: Error) =>
          console.error('Failed to mark notification as read:', err),
      });
    }
  }

  onMarkAllRead() {
    const profile = this.profileService.getCurrentUserProfile();
    if (!profile) return;

    this.notificationService.markAllAsRead(profile.id).subscribe({
      error: (err: Error) => console.error('Failed to mark all as read:', err),
    });
  }

  onSearchResultClick(result: SearchResult): void {
    if (result.type === 'user') {
      this.router.navigate(['/profile', result.id]);
    } else if (result.type === 'post') {
      this.router.navigate(['/feed/post', result.id]);
    } else if (result.type === 'community') {
      this.router.navigate(['/communities', result.id]);
    }
  }

  private updateViewportState() {
    if (!this.isBrowser || typeof window === 'undefined') {
      this.isMobileViewport.set(false);
      return;
    }

    this.isMobileViewport.set(window.innerWidth <= 640);
  }
}
