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
  ViewChild,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, RouterModule } from '@angular/router';
import { ThemeColors } from '@optimistic-tanuki/theme-lib';
import { Observable, Subscription, filter } from 'rxjs';
import { map, shareReplay, startWith } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';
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
  SocketChatService,
} from '@optimistic-tanuki/chat-ui';
import {
  NotificationBellComponent,
  NotificationService,
  Notification,
} from '@optimistic-tanuki/notification-ui';
import {
  ChatService,
  ChatConversation as AppChatConversation,
} from './chat.service';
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
        this.isAuthenticated.set(isAuthenticated);
        if (isAuthenticated) {
          this.selectedProfile.set(this.profileService.getCurrentUserProfile());
          this.loadNotifications();
        } else this.clearSessionViews();
        this.updateNavItems();
      },
    });

    this.socketChatService.onMessage((message) => {
      this.appendFloatingChatMessage(message);
    });

    // Subscribe to currentUrl$ to update active state
    this.currentUrl$.subscribe((url) => {
      this.currentPath.set(url);
      this.updateNavItems();
    });
  }

  ngOnDestroy() {
    if (this.urlSub) {
      this.urlSub.unsubscribe();
    }
  }

  @HostListener('window:ot:session-reset')
  clearSessionViews() {
    this.sessionViewGeneration++;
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
    }
  }

  async startChatWithUser(otherProfileId: string) {
    const currentProfile = this.profileService.getCurrentUserProfile();
    if (!currentProfile) {
      console.error('No current profile found');
      return;
    }

    try {
      const conversation = await this.chatService.startDirectChat(
        otherProfileId
      );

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

      const existingContact = this.chatContacts.find(
        (c) => c.id === conversation.id
      );
      if (!existingContact) {
        const profile = await this.fetchProfile(otherProfileId);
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

  handleFloatingMessageSubmitted(event: {
    conversationId: string;
    content: string;
  }): void {
    const senderId = this.selectedProfile()?.id;
    const conversation = this.chatConversations.find(
      (item) => item.id === event.conversationId
    );
    if (!senderId || !conversation) {
      return;
    }

    this.socketChatService.sendMessage({
      conversationId: event.conversationId,
      content: event.content,
      senderId,
      recipientId: conversation.participants.filter(
        (participantId) => participantId !== senderId
      ),
      type: 'chat',
    });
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
    const generation = this.sessionViewGeneration;
    const profile = this.profileService.getCurrentUserProfile();
    if (!profile) return;

    try {
      const conversations: AppChatConversation[] =
        await this.chatService.getConversations(profile.id);
      if (generation !== this.sessionViewGeneration) return;

      const allParticipantIds = new Set<string>();
      conversations.forEach((c) => {
        c.participants.forEach((p) => allParticipantIds.add(p));
      });

      const participantIds = Array.from(allParticipantIds);
      if (participantIds.length === 0) {
        this.chatContacts = [];
        this.chatConversations = this.mapConversations(conversations);
        this.chatInitialized.set(true);
        return;
      }

      const profiles = await this.fetchProfiles(participantIds);
      if (generation !== this.sessionViewGeneration) return;
      const profileMap = new Map(profiles.map((p) => [p.id, p]));

      this.chatContacts = conversations.map((conv) => {
        const otherParticipantId = conv.participants.find(
          (p) => p !== profile.id
        );
        const otherProfile = otherParticipantId
          ? profileMap.get(otherParticipantId)
          : null;

        return {
          id: conv.id,
          name: otherProfile?.profileName || conv.title || 'Unknown',
          profilePic: otherProfile?.profilePic,
        };
      });

      this.chatConversations = this.mapConversations(conversations);
      this.chatInitialized.set(true);
    } catch (err) {
      console.error('Failed to load chat data:', err);
    }
  }

  private mapConversations(
    conversations: AppChatConversation[]
  ): ChatConversation[] {
    return conversations.map((c) => ({
      id: c.id,
      participants: c.participants,
      messages: [],
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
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
      this.authState.logout();
      this.isAuthenticated.set(false);
      this.router.navigate(['/login']);
    } else {
      console.log('Navigating to login page...');
      this.router.navigate(['/login']);
    }
  }

  loadNotifications() {
    const profile = this.profileService.getCurrentUserProfile();
    if (!profile) return;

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
