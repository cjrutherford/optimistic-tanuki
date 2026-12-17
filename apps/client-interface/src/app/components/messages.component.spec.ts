import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { By } from '@angular/platform-browser';
import { HttpClient } from '@angular/common/http';
import { MessagesComponent } from './messages.component';
import { ProfileService } from '../profile.service';
import { ChatService } from '../chat.service';
import { PresenceService } from '../presence.service';
import {
  ChatMessage,
  ChatUiComponent,
  SocketChatService,
} from '@optimistic-tanuki/chat-ui';

describe('MessagesComponent', () => {
  let fixture: ComponentFixture<MessagesComponent>;
  let component: MessagesComponent;
  let chatService: {
    sendMessage: jest.Mock;
    getMessages: jest.Mock;
    getOrCreateDirectChat: jest.Mock;
  };
  let socketChatService: {
    onConversations: jest.Mock;
    onMessage: jest.Mock;
    getConversations: jest.Mock;
    sendMessage: jest.Mock;
    sendDraftMessage: jest.Mock;
    onConnectionState: jest.Mock;
    destroy: jest.Mock;
  };

  beforeEach(async () => {
    chatService = {
      sendMessage: jest.fn(),
      getMessages: jest.fn(),
      getOrCreateDirectChat: jest
        .fn()
        .mockResolvedValue({ id: 'conversation-2' }),
    };

    socketChatService = {
      onConversations: jest.fn(() => jest.fn()),
      onMessage: jest.fn(() => jest.fn()),
      getConversations: jest.fn(),
      sendMessage: jest.fn(),
      sendDraftMessage: jest.fn(),
      onConnectionState: jest.fn(() => jest.fn()),
      destroy: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [MessagesComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            getCurrentUserProfile: jest
              .fn()
              .mockReturnValue({ id: 'profile-1' }),
            allProfiles: jest.fn(() => [
              { id: 'profile-1', profileName: 'Alice' },
              { id: 'profile-2', profileName: 'Bob' },
            ]),
            discoverableProfiles: jest.fn(() => [
              { id: 'profile-2', profileName: 'Bob' },
            ]),
            getDiscoverableProfiles: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: ChatService,
          useValue: chatService,
        },
        {
          provide: PresenceService,
          useValue: {
            getConversationPresence: jest.fn().mockReturnValue(of([])),
          },
        },
        {
          provide: HttpClient,
          useValue: {
            post: jest.fn().mockReturnValue(of([])),
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: jest.fn(),
          },
        },
        {
          provide: SocketChatService,
          useValue: socketChatService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MessagesComponent);
    component = fixture.componentInstance;
    component.currentProfileId = 'profile-1';
  });

  it('renders the route chat surface with the embedded layout', () => {
    component.loading.set(false);
    component.chatContacts.set([{ id: 'room-1', name: 'General' }]);
    component.chatConversations.set([
      {
        id: 'room-1',
        participants: ['profile-1', 'profile-2'],
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    fixture.detectChanges();

    const chatUi = fixture.debugElement.query(By.directive(ChatUiComponent))
      .componentInstance as ChatUiComponent;

    expect(chatUi.layout).toBe('embedded');
  });

  it('retains the submitted draft after a failed send and accepts a deliberate retry', async () => {
    component.chatConversations.set([
      {
        id: 'conversation-1',
        participants: ['profile-1', 'other-profile'],
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    socketChatService.sendDraftMessage
      .mockRejectedValueOnce(new Error('disconnected'))
      .mockResolvedValueOnce({ success: true });
    const firstSettle = jest.fn();
    await component.handleMessageSubmitted({
      conversationId: 'conversation-1',
      content: 'hello world',
      settle: firstSettle,
    });
    expect(firstSettle).toHaveBeenCalledWith(false);

    const secondSettle = jest.fn();
    await component.handleMessageSubmitted({
      conversationId: 'conversation-1',
      content: 'hello world',
      settle: secondSettle,
    });

    expect(socketChatService.sendDraftMessage).toHaveBeenNthCalledWith(1, {
      conversationId: 'conversation-1',
      content: 'hello world',
      senderId: 'profile-1',
      recipientId: ['other-profile'],
      type: 'chat',
    });
    expect(socketChatService.sendDraftMessage).toHaveBeenNthCalledWith(2, {
      conversationId: 'conversation-1',
      content: 'hello world',
      senderId: 'profile-1',
      recipientId: ['other-profile'],
      type: 'chat',
    });
    expect(secondSettle).toHaveBeenCalledWith(true);
    expect(chatService.sendMessage).not.toHaveBeenCalled();
  });

  it('creates or reuses a direct conversation with the selected profile', async () => {
    await component.startDirectConversation('profile-2');
    expect(component.conversationToOpen()?.id).toBe('conversation-2');

    expect(chatService.getOrCreateDirectChat).toHaveBeenCalledWith('profile-2');
    expect(socketChatService.getConversations).toHaveBeenCalledWith(
      'profile-1'
    );
  });

  it('reloads authorized conversation history when the socket reconnects', async () => {
    let connectionListener: ((connected: boolean) => void) | undefined;
    const dispose = jest.fn();
    socketChatService.onConnectionState.mockImplementation((callback) => {
      connectionListener = callback;
      return dispose;
    });

    await component.ngOnInit();
    expect(socketChatService.getConversations).toHaveBeenCalledTimes(1);
    connectionListener?.(true);
    connectionListener?.(false);
    expect(component.connectionStatus()).toBe('reconnecting');
    connectionListener?.(true);
    expect(component.connectionStatus()).toBe('connected');
    expect(socketChatService.getConversations).toHaveBeenCalledTimes(2);

    component.ngOnDestroy();
    expect(dispose).toHaveBeenCalled();
    expect(socketChatService.destroy).toHaveBeenCalled();
  });

  it('attaches fetched participant profiles to rehydrated conversations', async () => {
    const http = TestBed.inject(HttpClient) as unknown as { post: jest.Mock };
    http.post.mockReturnValue(
      of([
        { id: 'profile-1', profileName: 'Alice', profilePic: 'alice.png' },
        { id: 'other-profile', profileName: 'Bob', profilePic: 'bob.png' },
      ])
    );
    chatService.getMessages.mockResolvedValue([]);

    await (component as any).handleConversationsLoaded([
      {
        id: 'conversation-1',
        participants: ['profile-1', 'other-profile'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    expect(component.chatConversations()[0].participantProfiles).toEqual([
      { id: 'profile-1', name: 'Alice', profilePic: 'alice.png' },
      { id: 'other-profile', name: 'Bob', profilePic: 'bob.png' },
    ]);
  });

  it('hydrates own and departed history authors and retains history on lookup failure', async () => {
    const http = TestBed.inject(HttpClient) as unknown as { post: jest.Mock };
    http.post.mockReturnValue(
      of(['profile-1', 'other', 'left'].map((id) => ({ id, profileName: id })))
    );
    chatService.getMessages.mockResolvedValue(
      ['profile-1', 'other', 'left'].map((senderId, i) => ({
        id: `${i}`,
        conversationId: 'room',
        senderId,
        content: 'hello',
        createdAt: new Date(),
      }))
    );
    const rooms = [
      {
        id: 'room',
        participants: ['other'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    await (component as any).handleConversationsLoaded(rooms);
    expect(
      component.chatConversations()[0].participantProfiles?.map((p) => p.name)
    ).toEqual(['other', 'profile-1', 'left']);
    http.post.mockReturnValue(throwError(() => new Error('unavailable')));
    await (component as any).handleConversationsLoaded(rooms);
    expect(component.chatConversations()[0].messages).toHaveLength(3);
  });

  it('loads presence per conversation and keeps messages available when presence fails', async () => {
    const http = TestBed.inject(HttpClient) as unknown as { post: jest.Mock };
    http.post.mockReturnValue(
      of([
        { id: 'profile-1', profileName: 'Alice' },
        { id: 'other-profile', profileName: 'Bob' },
      ])
    );
    const presence = TestBed.inject(PresenceService) as unknown as {
      getConversationPresence: jest.Mock;
    };
    presence.getConversationPresence.mockReturnValue(
      throwError(() => new Error('presence unavailable'))
    );
    chatService.getMessages.mockResolvedValue([]);

    await (component as any).handleConversationsLoaded([
      {
        id: 'conversation-1',
        participants: ['profile-1', 'other-profile'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    expect(presence.getConversationPresence).toHaveBeenCalledWith(
      'conversation-1',
      ['other-profile']
    );
    expect(component.chatContacts()[0].presence).toBeUndefined();
    expect(component.chatConversations()).toHaveLength(1);
  });

  it('does not carry presence from one authorized conversation into another', async () => {
    const http = TestBed.inject(HttpClient) as unknown as { post: jest.Mock };
    http.post.mockReturnValue(
      of([
        { id: 'profile-1', profileName: 'Alice' },
        { id: 'other-profile', profileName: 'Bob' },
      ])
    );
    const presence = TestBed.inject(PresenceService) as unknown as {
      getConversationPresence: jest.Mock;
    };
    presence.getConversationPresence
      .mockReturnValueOnce(
        of([{ profileId: 'other-profile', status: 'online' }])
      )
      .mockReturnValueOnce(of([]));
    chatService.getMessages.mockResolvedValue([]);
    const conversations = ['conversation-a', 'conversation-b'].map((id) => ({
      id,
      participants: ['profile-1', 'other-profile'],
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    await (component as any).handleConversationsLoaded(conversations);

    expect(component.chatContacts().map((contact) => contact.presence)).toEqual(
      ['online', undefined]
    );
  });

  it('keeps socket arrivals that race an authorized history refresh', async () => {
    component.chatConversations.set([
      {
        id: 'conversation-1',
        participants: ['profile-1', 'other-profile'],
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    let resolveMessages!: (messages: any[]) => void;
    chatService.getMessages.mockReturnValue(
      new Promise((resolve) => (resolveMessages = resolve))
    );
    const history = (component as any).handleConversationsLoaded([
      {
        id: 'conversation-1',
        participants: ['profile-1', 'other-profile'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    component.handleIncomingMessage({
      id: 'live-message',
      conversationId: 'conversation-1',
      senderId: 'other-profile',
      content: 'arrived during reload',
      type: 'chat',
      recipientId: ['profile-1'],
      timestamp: new Date('2026-07-05T18:21:00.000Z'),
    });
    resolveMessages([]);
    await history;

    expect(component.chatConversations()[0].messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'live-message',
          content: 'arrived during reload',
        }),
      ])
    );
  });

  it('appends incoming socket messages to the matching conversation', () => {
    component.chatConversations.set([
      {
        id: 'conversation-1',
        participants: ['profile-1', 'other-profile'],
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    component.handleIncomingMessage({
      id: 'message-2',
      conversationId: 'conversation-1',
      senderId: 'other-profile',
      content: 'reply message',
      type: 'chat',
      recipientId: ['profile-1'],
      timestamp: new Date('2026-07-05T18:21:00.000Z'),
    });

    component.handleIncomingMessage({
      id: 'message-2',
      conversationId: 'conversation-1',
      senderId: 'other-profile',
      content: 'reply message',
      type: 'chat',
      recipientId: ['profile-1'],
      timestamp: new Date('2026-07-05T18:21:00.000Z'),
    });

    expect(component.chatConversations()[0].messages).toHaveLength(1);
    expect(component.chatConversations()[0].messages[0].content).toBe(
      'reply message'
    );
  });

  it('destroys the socket chat service on teardown', () => {
    fixture.destroy();

    expect(socketChatService.destroy).toHaveBeenCalled();
  });
});
