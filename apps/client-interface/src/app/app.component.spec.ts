import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, NO_ERRORS_SCHEMA, PLATFORM_ID } from '@angular/core';
import { By } from '@angular/platform-browser';
import { AppComponent } from './app.component';
import { AuthGuard } from './guards/auth.guard';
import { Router, RouterModule } from '@angular/router';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ThemeService } from '@optimistic-tanuki/theme-lib';
import { AuthStateService } from './state/auth-state.service';
import { ProfileService } from './profile.service';
import { ProfileContext } from './profile.context';
import { TitleService } from './title.service';
import { ChatService } from './chat.service';
import { ChatUiComponent, SocketChatService } from '@optimistic-tanuki/chat-ui';
import { NotificationService } from '@optimistic-tanuki/notification-ui';
import { BehaviorSubject, of, throwError } from 'rxjs';

const themeColors = {
  background: '#0b1020',
  foreground: '#f5f7fb',
  accent: '#4fd1c5',
  complementary: '#7dd3fc',
  tertiary: '#8b5cf6',
  success: '#22c55e',
  danger: '#ef4444',
  warning: '#f59e0b',
  complementaryGradients: {
    light: 'linear-gradient(#7dd3fc, #4fd1c5)',
    dark: 'linear-gradient(#4fd1c5, #7dd3fc)',
  },
};

const generatedTheme = {
  colors: {
    background: '#0b1020',
    foreground: '#f5f7fb',
    primary: '#4fd1c5',
    secondary: '#7dd3fc',
    border: '#1f2a44',
  },
  fonts: {
    heading: { family: 'IBM Plex Sans' },
    body: { family: 'IBM Plex Sans' },
    mono: { family: 'IBM Plex Mono' },
  },
  personality: {
    animations: {
      easing: 'ease',
      duration: {
        fast: '150ms',
        normal: '300ms',
      },
    },
  },
};

const personality = { id: 'control-center', name: 'Control Center' };

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, RouterModule.forRoot([])],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://localhost:3000' },
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: ThemeService,
          useValue: {
            themeColors$: of(themeColors),
            generatedTheme$: of(generatedTheme),
            personality$: of(personality),
            theme$: jest.fn().mockReturnValue(of('dark')),
            getTheme: jest.fn().mockReturnValue('dark'),
            getAccentColor: jest.fn().mockReturnValue('#4fd1c5'),
            getCurrentPersonality: jest.fn().mockReturnValue(personality),
            setTheme: jest.fn(),
            setPersonality: jest.fn(),
            setPrimaryColor: jest.fn(),
          },
        },
        {
          provide: AuthStateService,
          useValue: {
            isAuthenticated$: of(false),
            logout: jest.fn(),
          },
        },
        {
          provide: ProfileService,
          useValue: {
            getCurrentUserProfile: jest.fn().mockReturnValue(null),
          },
        },
        {
          provide: ProfileContext,
          useValue: {},
        },
        {
          provide: TitleService,
          useValue: {},
        },
        {
          provide: ChatService,
          useValue: {},
        },
        {
          provide: SocketChatService,
          useValue: {
            sendDraftMessage: jest
              .fn()
              .mockResolvedValue({ success: true, messageId: 'saved' }),
            getConversations: jest.fn(),
            onConnectionState: jest.fn(() => jest.fn()),
            destroy: jest.fn(),
            onMessage: jest.fn(() => jest.fn()),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            notifications: jest.fn().mockReturnValue([]),
            unreadCount: jest.fn().mockReturnValue(0),
            reset: jest.fn(),
            loadNotifications: jest.fn(),
            markAsRead: jest.fn().mockReturnValue(of(void 0)),
            markAllAsRead: jest.fn().mockReturnValue(of(void 0)),
          },
        },
      ],
    }).compileComponents();
  });

  it('should render title', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled).toBeTruthy();
  });

  it(`should have as title 'client-interface'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('client-interface');
  });

  it('leaves the personality to the app theme defaults', () => {
    const themeService = TestBed.inject(ThemeService) as unknown as {
      setPersonality: jest.Mock;
    };
    themeService.setPersonality.mockClear();

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    expect(themeService.setPersonality).not.toHaveBeenCalled();
  });

  it('renders the personality scene motion background shell', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.motion-background')).toBeTruthy();
    expect(compiled.querySelector('otui-personality-scene')).toBeTruthy();
  });

  it('suppresses fixed bottom overlays on dedicated mobile chat routes', () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 390,
    });

    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    fixture.detectChanges();

    app.isAuthenticated.set(true);
    app.currentPath.set('/messages');
    app.onResize();

    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(app.workspaceSummary()).toBeNull();
    expect(app.suppressFixedChatOverlays()).toBe(true);
    expect(compiled.querySelector('.chat-floating-button')).toBeNull();
    expect(compiled.querySelector('hai-about-tag')).toBeNull();

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalWidth,
    });
  });

  it('shows the HAI control to signed-out visitors', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.componentInstance.isAuthenticated.set(false);
    fixture.componentInstance.currentPath.set('/');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('hai-about-tag')).not.toBeNull();
  });

  it('suppresses fixed chat overlays on the desktop messages workspace', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    fixture.detectChanges();

    app.isAuthenticated.set(true);
    app.currentPath.set('/messages');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(app.suppressFixedChatOverlays()).toBe(true);
    expect(compiled.querySelector('.chat-floating-button')).toBeNull();
    expect(compiled.querySelector('hai-about-tag')).toBeNull();
  });

  it('sends floating-chat messages through the authenticated shared chat socket', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    const socketChatService = TestBed.inject(SocketChatService) as unknown as {
      sendDraftMessage: jest.Mock;
    };
    jest
      .mocked(TestBed.inject(ProfileService).getCurrentUserProfile)
      .mockReturnValue({ id: 'profile-1' } as never);
    app.selectedProfile.set({ id: 'profile-1' } as any);
    app.chatConversations = [
      {
        id: 'conversation-1',
        participants: ['profile-1', 'profile-2'],
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const settle = jest.fn();
    await app.handleFloatingMessageSubmitted({
      settle,
      conversationId: 'conversation-1',
      content: 'hello',
    });

    expect(settle).toHaveBeenCalledWith(true);
    expect(app.chatConversations[0].messages[0].id).toBe('saved');
    expect(socketChatService.sendDraftMessage).toHaveBeenCalledWith({
      conversationId: 'conversation-1',
      content: 'hello',
      senderId: 'profile-1',
      recipientId: ['profile-2'],
      type: 'chat',
    });
  });
});

describe('AppComponent behaviour', () => {
  let fixture: ComponentFixture<AppComponent>;
  let app: AppComponent;
  let httpMock: HttpTestingController;
  let isAuthenticated$: BehaviorSubject<boolean>;
  let onMessage: (message: unknown) => void;
  let authState: {
    isAuthenticated$: BehaviorSubject<boolean>;
    logout: jest.Mock;
  };
  let profileService: { getCurrentUserProfile: jest.Mock };
  let chatService: {
    getMessages: jest.Mock;
    getConversations: jest.Mock;
    startDirectChat: jest.Mock;
  };
  let socketChatService: {
    destroy: jest.Mock;
    getConversations: jest.Mock;
    onConnectionState: jest.Mock;
    sendDraftMessage: jest.Mock;
    onMessage: jest.Mock;
  };
  let notificationService: {
    notifications: jest.Mock;
    unreadCount: jest.Mock;
    reset: jest.Mock;
    loadNotifications: jest.Mock;
    markAsRead: jest.Mock;
    markAllAsRead: jest.Mock;
  };
  let navigate: jest.SpyInstance;
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  const conversation = (id: string, participants: string[]) => ({
    id,
    title: `Conversation ${id}`,
    type: 'direct' as const,
    participants,
    isDeleted: false,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    isAuthenticated$ = new BehaviorSubject<boolean>(false);
    authState = { isAuthenticated$, logout: jest.fn() };
    profileService = {
      getCurrentUserProfile: jest.fn().mockReturnValue({ id: 'profile-1' }),
    };
    chatService = {
      getMessages: jest.fn().mockResolvedValue([]),
      getConversations: jest.fn().mockResolvedValue([]),
      startDirectChat: jest.fn(),
    };
    socketChatService = {
      destroy: jest.fn(),
      sendDraftMessage: jest
        .fn()
        .mockResolvedValue({ success: true, messageId: 'saved' }),
      getConversations: jest.fn(),
      onConnectionState: jest.fn(() => jest.fn()),
      onMessage: jest.fn((cb: (message: unknown) => void) => {
        onMessage = cb;
        return jest.fn();
      }),
    };
    notificationService = {
      notifications: jest.fn().mockReturnValue([]),
      unreadCount: jest.fn().mockReturnValue(0),
      reset: jest.fn(),
      loadNotifications: jest.fn(),
      markAsRead: jest.fn().mockReturnValue(of(void 0)),
      markAllAsRead: jest.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [AppComponent, RouterModule.forRoot([])],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://localhost:3000' },
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: ThemeService,
          useValue: {
            themeColors$: of(themeColors),
            generatedTheme$: of(generatedTheme),
            personality$: of(personality),
            theme$: jest.fn().mockReturnValue(of('dark')),
            getTheme: jest.fn().mockReturnValue('dark'),
            getAccentColor: jest.fn().mockReturnValue('#4fd1c5'),
            getCurrentPersonality: jest.fn().mockReturnValue(personality),
            setTheme: jest.fn(),
            setPersonality: jest.fn(),
            setPrimaryColor: jest.fn(),
          },
        },
        { provide: AuthStateService, useValue: authState },
        { provide: ProfileService, useValue: profileService },
        { provide: ProfileContext, useValue: {} },
        { provide: TitleService, useValue: {} },
        { provide: ChatService, useValue: chatService },
        { provide: SocketChatService, useValue: socketChatService },
        { provide: NotificationService, useValue: notificationService },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    navigate = jest
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    fixture = TestBed.createComponent(AppComponent);
    app = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  describe('workspaceSummary', () => {
    it('is null while signed out', () => {
      expect(app.workspaceSummary()).toBeNull();
    });

    it.each([
      ['/communities', 'Communities'],
      ['/communities/abc', 'Communities'],
      ['/forum', 'Forum'],
      ['/settings', 'Account'],
      ['/notifications', 'Account'],
      ['/feed', 'Feed'],
      ['/anything-else', 'Feed'],
    ])('describes %s as %s', (url, eyebrow) => {
      app.isAuthenticated.set(true);
      app.currentPath.set(url);
      expect(app.workspaceSummary()?.eyebrow).toBe(eyebrow);
    });

    it('is null on the messages workspace', () => {
      app.isAuthenticated.set(true);
      app.currentPath.set('/messages');
      expect(app.workspaceSummary()).toBeNull();
    });
  });

  describe('suppressFixedChatOverlays', () => {
    it('is false on a desktop community chat route', () => {
      app.isMobileViewport.set(false);
      app.currentPath.set('/communities/abc/chat');
      expect(app.suppressFixedChatOverlays()).toBe(false);
    });

    it('is true on a mobile community chat route', () => {
      app.isMobileViewport.set(true);
      app.currentPath.set('/communities/abc/chat');
      expect(app.suppressFixedChatOverlays()).toBe(true);
    });
  });

  describe('authentication stream', () => {
    async function openProtectedPage(path: string) {
      const router = TestBed.inject(Router);
      router.resetConfig([
        { path: 'messages', canActivate: [AuthGuard], children: [] },
        { path: 'notifications', canActivate: [AuthGuard], children: [] },
      ]);
      isAuthenticated$.next(true);
      await router.navigateByUrl(path);
      navigate.mockClear();
    }

    it.each(['/messages?thread=private', '/notifications'])(
      'redirects to login without route query after remote logout from %s',
      async (path) => {
        await openProtectedPage(path);

        isAuthenticated$.next(false);

        expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
        expect(navigate).toHaveBeenCalledTimes(1);
      }
    );

    it('does not redirect from public routes or initial signed-out bootstrap', () => {
      isAuthenticated$.next(false);
      app.currentPath.set('/login?returnUrl=%2Fmessages');
      isAuthenticated$.next(true);
      navigate.mockClear();

      isAuthenticated$.next(false);

      expect(navigate).not.toHaveBeenCalled();
    });

    it('does not duplicate the local logout navigation', async () => {
      await openProtectedPage('/messages');
      authState.logout.mockImplementation(() => isAuthenticated$.next(false));

      app.loginOutButton();

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });

    it('follows delayed profile selection once per identity and stops on logout', () => {
      const profile = signal<{ id: string } | null>(null);
      profileService.getCurrentUserProfile.mockImplementation(profile);
      isAuthenticated$.next(true);
      fixture.detectChanges();
      expect(notificationService.loadNotifications).not.toHaveBeenCalled();
      for (const id of ['first', 'first', 'second']) {
        profile.set({ id });
        fixture.detectChanges();
      }
      expect(notificationService.loadNotifications.mock.calls).toEqual([
        ['first'],
        ['second'],
      ]);
      notificationService.reset.mockClear();
      isAuthenticated$.next(false);
      profile.set({ id: 'late' });
      fixture.detectChanges();
      expect(notificationService.reset).toHaveBeenCalled();
      expect(app.selectedProfile()).toBeNull();
      expect(notificationService.loadNotifications).toHaveBeenCalledTimes(2);
    });

    it('loads the selected profile and notifications once authenticated', () => {
      isAuthenticated$.next(true);
      fixture.detectChanges();

      expect(app.isAuthenticated()).toBe(true);
      expect(app.selectedProfile()).toEqual({ id: 'profile-1' });
      expect(notificationService.loadNotifications).toHaveBeenCalledWith(
        'profile-1'
      );
      expect(app.navItems().length).toBeGreaterThan(0);
    });
  });

  describe('navigation', () => {
    it('toggles the nav open and closed', () => {
      expect(app.isNavExpanded()).toBe(false);
      app.toggleNav();
      expect(app.isNavExpanded()).toBe(true);
      app.toggleNav();
      expect(app.isNavExpanded()).toBe(false);
    });

    it('navigates and collapses the nav', () => {
      app.isNavExpanded.set(true);
      app.navigateTo('/feed');
      expect(navigate).toHaveBeenCalledWith(['/feed']);
      expect(app.isNavExpanded()).toBe(false);
    });

    it('logs out and returns to login when authenticated', () => {
      app.isAuthenticated.set(true);
      app.loginOutButton();
      expect(authState.logout).toHaveBeenCalled();
      expect(app.isAuthenticated()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });

    it('just goes to login when signed out', () => {
      app.loginOutButton();
      expect(authState.logout).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });

    it.each([
      ['user', ['/profile', 'x']],
      ['post', ['/feed/post', 'x']],
      ['community', ['/communities', 'x']],
    ])('routes a %s search result', (type, expected) => {
      app.onSearchResultClick({ type, id: 'x' } as never);
      expect(navigate).toHaveBeenCalledWith(expected);
    });

    it('ignores an unroutable search result', () => {
      navigate.mockClear();
      app.onSearchResultClick({ type: 'other', id: 'x' } as never);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('unsubscribes the url subscription on destroy', () => {
      const unsubscribe = jest.fn();
      (app as unknown as { urlSub: { unsubscribe: jest.Mock } }).urlSub = {
        unsubscribe,
      };
      app.ngOnDestroy();
      expect(unsubscribe).toHaveBeenCalled();
    });
  });

  describe('viewport', () => {
    it('tracks a narrow viewport on resize', () => {
      const original = window.innerWidth;
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: 390,
      });
      app.onResize();
      expect(app.isMobileViewport()).toBe(true);

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: 1280,
      });
      app.onResize();
      expect(app.isMobileViewport()).toBe(false);

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: original,
      });
    });
  });

  describe('chat', () => {
    it('exposes the launcher as a named disclosure and focuses a named chat region', async () => {
      app.isAuthenticated.set(true);
      fixture.detectChanges();

      const launcher = fixture.nativeElement.querySelector(
        '.chat-floating-button'
      ) as HTMLButtonElement;

      expect(launcher.tagName).toBe('BUTTON');
      expect(launcher.getAttribute('aria-label')).toBe('Messages');
      expect(launcher.getAttribute('aria-expanded')).toBe('false');
      expect(launcher.getAttribute('aria-controls')).toBe(
        'floating-chat-panel'
      );

      launcher.focus();
      launcher.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector(
        '#floating-chat-panel'
      ) as HTMLElement;
      expect(launcher.getAttribute('aria-expanded')).toBe('true');
      expect(panel.getAttribute('role')).toBe('region');
      expect(panel.getAttribute('aria-labelledby')).toBe('floating-chat-title');
      expect(panel.querySelector('#floating-chat-title')?.textContent).toBe(
        'Messages'
      );
      expect(document.activeElement).toBe(panel);
      expect(
        panel.querySelector('button[aria-label="Close messages"]')
      ).toBeTruthy();
    });

    it('closes the modeless chat region with Escape and restores launcher focus', async () => {
      app.isAuthenticated.set(true);
      fixture.detectChanges();

      const launcher = fixture.nativeElement.querySelector(
        '.chat-floating-button'
      ) as HTMLButtonElement;
      launcher.focus();
      launcher.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector(
        '#floating-chat-panel'
      ) as HTMLElement;
      const closeButton = panel.querySelector(
        'button[aria-label="Close messages"]'
      ) as HTMLButtonElement;
      expect(closeButton).toBeTruthy();
      panel.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
      fixture.detectChanges();

      expect(launcher.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(launcher);
      expect(panel.hidden).toBe(true);

      launcher.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#floating-chat-panel')).toBe(
        panel
      );
      expect(panel.hidden).toBe(false);
    });

    it('retains an unsent composer draft when the panel closes and reopens', async () => {
      app.isAuthenticated.set(true);
      app.chatInitialized.set(true);
      app.selectedProfile.set({ id: 'profile-1' } as never);
      app.chatContacts = [{ id: 'draft-conversation', name: 'Contact' }];
      app.chatConversations = [
        {
          id: 'draft-conversation',
          participants: ['profile-1', 'profile-2'],
          messages: [],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
      ];
      app.showChat.set(true);
      app.chatEverOpened.set(true);
      app.conversationToOpen.set({
        id: 'draft-conversation',
        requestId: 1,
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector(
        '#floating-chat-panel'
      ) as HTMLElement;
      const textarea = panel.querySelector(
        'lib-compose-chat textarea'
      ) as HTMLTextAreaElement;
      expect(textarea).toBeTruthy();
      textarea.value = 'A message I have not sent';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();

      app.closeChat();
      fixture.detectChanges();
      expect(panel.hidden).toBe(true);

      app.toggleChat();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(panel.querySelector('lib-compose-chat textarea')).toBe(textarea);
      expect(textarea.value).toBe('A message I have not sent');
      expect(socketChatService.sendDraftMessage).not.toHaveBeenCalled();
      socketChatService.sendDraftMessage.mockRejectedValueOnce(
        new Error('offline')
      );
      const send = panel.querySelector(
        '.send-button button'
      ) as HTMLButtonElement;
      send.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(panel.querySelector('.compose-error')?.textContent).toContain(
        'Your draft is still here'
      );
      expect(textarea.value).toBe('A message I have not sent');
      send.click();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(textarea.value).toBe('');
      expect(socketChatService.sendDraftMessage).toHaveBeenCalledTimes(2);
      expect(app.chatConversations[0].messages).toHaveLength(1);
    });

    it('reloads once on reconnect and keeps one message listener', async () => {
      const connection = socketChatService.onConnectionState.mock.calls[0][0];
      app.chatEverOpened.set(true);
      connection(true);
      connection(false);
      connection(true);
      await fixture.whenStable();
      expect(chatService.getConversations).toHaveBeenCalledTimes(1);
      expect(socketChatService.onMessage).toHaveBeenCalledTimes(1);
    });

    it('loads chat data the first time the panel opens', async () => {
      app.toggleChat();
      expect(app.showChat()).toBe(true);
      await Promise.resolve();
      expect(chatService.getConversations).toHaveBeenCalledWith('profile-1');
    });

    it('closes the panel without reloading', () => {
      app.showChat.set(true);
      app.toggleChat();
      expect(app.showChat()).toBe(false);
      expect(chatService.getConversations).not.toHaveBeenCalled();
    });

    it('clears session views and rejects a chat load that completes after account invalidation', async () => {
      let resolve!: (value: any[]) => void;
      chatService.getConversations.mockReturnValue(
        new Promise<any[]>((r) => {
          resolve = r;
        })
      );
      app.chatContacts = [{ id: 'private', name: 'private' }];
      app.showChat.set(true);
      const work = app.loadChatData();
      app.clearSessionViews();
      resolve([conversation('old', [])]);
      await work;
      expect(app.chatContacts).toEqual([]);
      expect(app.chatConversations).toEqual([]);
      expect(app.selectedProfile()).toBeNull();
      expect(app.showChat()).toBe(false);
    });

    it('does nothing without a current profile', async () => {
      profileService.getCurrentUserProfile.mockReturnValue(null);
      await app.loadChatData();
      expect(chatService.getConversations).not.toHaveBeenCalled();
    });

    it('maps conversations with no participants without fetching profiles', async () => {
      chatService.getConversations.mockResolvedValue([
        { ...conversation('c1', []), participants: [] },
      ]);

      await app.loadChatData();

      expect(app.chatContacts).toEqual([]);
      expect(app.chatConversations).toHaveLength(1);
      expect(app.chatInitialized()).toBe(true);
      httpMock.verify();
    });

    it('loads saved history and merges live messages received while loading', async () => {
      chatService.getMessages.mockResolvedValueOnce([
        {
          id: 'saved',
          conversationId: 'c1',
          content: 'earlier',
          createdAt: '2026-01-01T00:00:00Z',
          type: 'chat',
          senderId: 'profile-2',
        },
      ]);
      app.selectedProfile.set(null);
      chatService.getConversations.mockResolvedValue([
        conversation('c1', ['profile-1', 'profile-2']),
        conversation('c2', ['profile-1', 'profile-3']),
      ]);

      const pending = app.loadChatData();
      await Promise.resolve();
      await Promise.resolve();

      const req = httpMock.expectOne('/api/profile/by-ids');
      expect(req.request.body.ids).toEqual(
        expect.arrayContaining(['profile-1', 'profile-2', 'profile-3'])
      );
      const live = {
        id: 'live',
        conversationId: 'c1',
        content: 'later',
        timestamp: new Date('2026-01-02'),
      };
      onMessage(live);
      req.flush([{ id: 'profile-2', profileName: 'Bob', profilePic: 'pic' }]);
      await pending;

      onMessage(live);
      expect(app.selectedProfile()?.id).toBe('profile-1');
      expect(socketChatService.getConversations).toHaveBeenCalledWith(
        'profile-1'
      );
      expect(app.chatConversations[0].messages.map((m) => m.id)).toEqual([
        'saved',
        'live',
      ]);
      expect(app.chatContacts).toEqual([
        { id: 'c1', name: 'Bob', profilePic: 'pic' },
        { id: 'c2', name: 'Conversation c2', profilePic: undefined },
      ]);
      expect(app.chatInitialized()).toBe(true);
    });

    it('logs a chat loading failure', async () => {
      chatService.getConversations.mockRejectedValue(new Error('down'));

      await app.loadChatData();

      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to load chat data:',
        expect.any(Error)
      );
      expect(app.chatInitialized()).toBe(false);
    });

    it('appends an incoming socket message to the matching conversation', () => {
      app.chatConversations = [
        {
          id: 'c1',
          participants: ['profile-1'],
          messages: [],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        {
          id: 'c2',
          participants: ['profile-1'],
          messages: [],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
      ];

      onMessage({
        id: 'm1',
        conversationId: 'c1',
        content: 'hi',
        timestamp: new Date(1),
      });

      expect(app.chatConversations[0].messages).toHaveLength(1);
      expect(app.chatConversations[1].messages).toHaveLength(0);
    });

    it('ignores a socket message it has already stored', () => {
      app.chatConversations = [
        {
          id: 'c1',
          participants: ['profile-1'],
          messages: [{ id: 'm1' } as never],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
      ];

      onMessage({ id: 'm1', conversationId: 'c1', content: 'hi' });

      expect(app.chatConversations[0].messages).toHaveLength(1);
    });

    it('ignores a floating message with no sender or unknown conversation', () => {
      const settle = jest.fn();
      app.selectedProfile.set(null);
      app.handleFloatingMessageSubmitted({
        settle,
        conversationId: 'c1',
        content: 'hi',
      });
      expect(socketChatService.sendDraftMessage).not.toHaveBeenCalled();

      app.selectedProfile.set({ id: 'profile-1' } as never);
      app.chatConversations = [];
      app.handleFloatingMessageSubmitted({
        settle,
        conversationId: 'c1',
        content: 'hi',
      });
      expect(socketChatService.sendDraftMessage).not.toHaveBeenCalled();
    });

    it('retains the draft on rejection and refuses a stale sender', async () => {
      app.selectedProfile.set({ id: 'profile-1' } as never);
      app.chatConversations = [
        { ...conversation('c1', ['profile-1', 'peer']), messages: [] },
      ];
      const event = {
        conversationId: 'c1',
        content: 'hello',
        settle: jest.fn(),
      };
      socketChatService.sendDraftMessage.mockRejectedValueOnce(
        new Error('timeout')
      );
      await app.handleFloatingMessageSubmitted(event);
      expect(event.settle).toHaveBeenCalledWith(false);
      expect(app.chatConversations[0].messages).toEqual([]);
      profileService.getCurrentUserProfile.mockReturnValue({ id: 'different' });
      await app.handleFloatingMessageSubmitted(event);
      expect(socketChatService.sendDraftMessage).toHaveBeenCalledTimes(1);
      expect(event.settle).toHaveBeenCalledTimes(2);
    });

    it('does nothing when there is no current profile to chat as', async () => {
      profileService.getCurrentUserProfile.mockReturnValue(null);

      await app.startChatWithUser('profile-2');

      expect(errorSpy).toHaveBeenCalledWith('No current profile found');
      expect(chatService.startDirectChat).not.toHaveBeenCalled();
    });

    it('reports a failure to start a direct chat', async () => {
      chatService.startDirectChat.mockRejectedValue(new Error('nope'));

      await app.startChatWithUser('profile-2');

      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to start chat:',
        expect.any(Error)
      );
    });

    it('openChat is a no-op for an unknown conversation', async () => {
      app.chatContacts = [];
      await expect(app.openChat('missing')).resolves.toBeUndefined();
    });

    it('selects a known conversation in the floating chat panel', () => {
      app.isAuthenticated.set(true);
      app.chatContacts = [
        { id: 'c1', name: 'First' },
        { id: 'c2', name: 'Second' },
      ];
      app.chatConversations = [
        {
          id: 'c1',
          participants: [],
          messages: [],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        {
          id: 'c2',
          participants: [],
          messages: [],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
      ];
      app.showChat.set(true);
      app.chatEverOpened.set(true);
      fixture.detectChanges();

      app.openChat('c2');
      fixture.detectChanges();

      const chatUi = fixture.debugElement.query(By.directive(ChatUiComponent))
        .componentInstance as ChatUiComponent;
      expect(chatUi.selectedConversationId()).toBe('c2');
    });

    it('opens an existing direct conversation from startChatWithUser', async () => {
      app.isAuthenticated.set(true);
      app.chatInitialized.set(true);
      app.chatContacts = [{ id: 'existing-conversation', name: 'Existing' }];
      app.chatConversations = [
        {
          id: 'existing-conversation',
          participants: ['profile-1', 'profile-2'],
          messages: [],
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
      ];
      chatService.startDirectChat.mockResolvedValue(
        conversation('existing-conversation', ['profile-1', 'profile-2'])
      );

      await app.startChatWithUser('profile-2');
      fixture.detectChanges();

      expect(app.chatEverOpened()).toBe(true);
      const chatUi = fixture.debugElement.query(By.directive(ChatUiComponent))
        .componentInstance as ChatUiComponent;
      expect(chatUi.selectedConversationId()).toBe('existing-conversation');
    });

    it('opens a newly created direct conversation after the floating panel mounts', async () => {
      app.isAuthenticated.set(true);
      const created = conversation('new-conversation', [
        'profile-1',
        'profile-2',
      ]);
      chatService.startDirectChat.mockResolvedValue(created);

      const pending = app.startChatWithUser('profile-2');
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      const profileRequest = httpMock.expectOne('/api/profile/by-id/profile-2');
      profileRequest.flush({ id: 'profile-2', profileName: 'New Contact' });
      await pending;
      fixture.detectChanges();

      expect(app.chatEverOpened()).toBe(true);
      const chatUi = fixture.debugElement.query(By.directive(ChatUiComponent))
        .componentInstance as ChatUiComponent;
      expect(chatUi.selectedConversationId()).toBe('new-conversation');
    });
  });

  describe('notifications', () => {
    it('does nothing without a current profile', () => {
      profileService.getCurrentUserProfile.mockReturnValue(null);
      app.loadNotifications();
      expect(notificationService.loadNotifications).not.toHaveBeenCalled();
    });

    it('mirrors the service signals onto the component signals', () => {
      notificationService.notifications.mockReturnValue([{ id: 'n1' }]);
      notificationService.unreadCount.mockReturnValue(3);

      app.loadNotifications();

      expect(app.notifications()).toEqual([{ id: 'n1' }]);
      expect(app.unreadCount()).toBe(3);
    });

    it('opens the inbox for a generic message alert', () => {
      app.onNotificationClick({
        id: 'msg',
        type: 'message',
        isRead: false,
      } as never);
      expect(navigate).toHaveBeenCalledWith(['/messages']);
      expect(notificationService.markAsRead).toHaveBeenCalledWith('msg');
    });

    it('navigates to the notification target and marks it read', () => {
      app.onNotificationClick({
        id: 'n1',
        actionUrl: '/feed/post/1',
        isRead: false,
      } as never);

      expect(navigate).toHaveBeenCalledWith(['/feed/post/1']);
      expect(notificationService.markAsRead).toHaveBeenCalledWith('n1');
    });

    it('does not re-mark an already read notification', () => {
      navigate.mockClear();
      app.onNotificationClick({ id: 'n1', isRead: true } as never);

      expect(navigate).not.toHaveBeenCalled();
      expect(notificationService.markAsRead).not.toHaveBeenCalled();
    });

    it('logs a failure to mark a notification read', () => {
      notificationService.markAsRead.mockReturnValue(
        throwError(() => new Error('nope'))
      );

      app.onNotificationClick({ id: 'n1', isRead: false } as never);

      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to mark notification as read:',
        expect.any(Error)
      );
    });

    it('marks everything read for the current profile', () => {
      app.onMarkAllRead();
      expect(notificationService.markAllAsRead).toHaveBeenCalledWith(
        'profile-1'
      );
    });

    it('does not mark everything read without a profile', () => {
      profileService.getCurrentUserProfile.mockReturnValue(null);
      app.onMarkAllRead();
      expect(notificationService.markAllAsRead).not.toHaveBeenCalled();
    });

    it('logs a failure to mark everything read', () => {
      notificationService.markAllAsRead.mockReturnValue(
        throwError(() => new Error('nope'))
      );

      app.onMarkAllRead();

      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to mark all as read:',
        expect.any(Error)
      );
    });
  });
});
