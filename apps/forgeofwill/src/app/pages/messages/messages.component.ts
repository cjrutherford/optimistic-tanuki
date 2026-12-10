import { Component, OnInit, signal, inject, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoadingStateComponent } from '@optimistic-tanuki/common-ui';
import { Router, RouterModule } from '@angular/router';
import {
  ChatUiComponent,
  ChatContact,
  ChatConversation,
  ChatMessage,
  ChatMessageSubmission,
  SocketChatService,
} from '@optimistic-tanuki/chat-ui';
import { ProfileDto } from '@optimistic-tanuki/ui-models';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/chat-ui-data-access';
import { OptomisitcTanukiAPIService as ProfileAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { AuthStateService } from '../../auth-state.service';

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [CommonModule, ChatUiComponent, RouterModule, LoadingStateComponent],
  template: `
    <div class="messages-page">
      <div class="page-header">
        <div class="header-content">
          <h1>Messages</h1>
          <p class="subtitle">Your conversations</p>
        </div>
        <a routerLink="/messages/new" class="new-message-btn">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          New Message
        </a>
      </div>

      @if (connectionStatus() === 'reconnecting') {
      <otui-loading-state
        headline="Reconnecting to messages…"
      ></otui-loading-state>
      } @if (loading()) {
      <div class="loading">Loading conversations...</div>
      } @else if (error()) {
      <div class="error">{{ error() }}</div>
      } @else {
      <lib-chat-ui
        [contacts]="chatContacts()"
        [conversations]="chatConversations()"
        [currentUserId]="currentProfileId || ''"
        [layout]="'embedded'"
        [connectionStatus]="connectionStatus()"
        (messageSubmission)="handleMessageSubmitted($event)"
      ></lib-chat-ui>
      }
    </div>
  `,
  styles: [
    `
      .messages-page {
        max-width: 1200px;
        margin: 0 auto;
        padding: 1rem;
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 2rem;

        .header-content {
          h1 {
            font-size: 2rem;
            font-weight: 700;
            margin: 0 0 0.5rem 0;
            color: var(--foreground);
          }

          .subtitle {
            color: var(--muted);
            margin: 0;
          }
        }
      }

      .new-message-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 16px;
        background: var(--primary);
        color: white;
        border: none;
        border-radius: 8px;
        font-weight: 600;
        font-size: 0.875rem;
        cursor: pointer;
        text-decoration: none;
        transition: background 0.2s;

        svg {
          width: 18px;
          height: 18px;
        }

        &:hover {
          background: var(--primary-hover);
        }
      }

      .loading,
      .error {
        text-align: center;
        padding: 2rem;
        color: var(--muted);
      }

      .error {
        color: var(--danger);
      }
    `,
  ],
})
export class MessagesComponent implements OnInit, OnDestroy {
  private authStateService = inject(AuthStateService);
  private http = inject(HttpClient);
  private chat = inject(OptomisitcTanukiAPIService);
  private profiles = inject(ProfileAPIService);
  private router = inject(Router);
  private socketChatService = inject(SocketChatService);

  chatContacts = signal<ChatContact[]>([]);
  chatConversations = signal<ChatConversation[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  currentProfileId: string | null = null;

  readonly connectionStatus = signal<
    'connecting' | 'connected' | 'reconnecting'
  >('connecting');
  private connectedBefore = false;
  private listenerDisposers: (() => void)[] = [];
  private historyVersion = 0;

  async ngOnInit() {
    this.listenerDisposers = [
      this.socketChatService.onConversations((conversations) => {
        void this.handleConversationsLoaded(
          conversations as unknown as ChatConversation[]
        );
      }),
      this.socketChatService.onMessage((message) =>
        this.handleIncomingMessage(message)
      ),
      this.socketChatService.onConnectionState((connected) => {
        if (connected) {
          const reconnected = this.connectedBefore;
          this.connectedBefore = true;
          this.connectionStatus.set('connected');
          if (reconnected && this.currentProfileId) {
            this.socketChatService.getConversations(this.currentProfileId);
          }
        } else {
          this.connectionStatus.set(
            this.connectedBefore ? 'reconnecting' : 'connecting'
          );
        }
      }),
    ];
    await this.loadConversations();
  }

  ngOnDestroy() {
    this.historyVersion++;
    for (const dispose of this.listenerDisposers) dispose();
  }

  private async loadConversations() {
    const userData = this.authStateService.getDecodedTokenValue();
    if (!userData?.profileId) {
      this.router.navigate(['/login']);
      return;
    }

    this.currentProfileId = userData.profileId;
    this.socketChatService.getConversations(userData.profileId);
  }

  async handleMessageSubmitted(
    event: ChatMessageSubmission & { conversationId: string }
  ) {
    const conversation = this.chatConversations().find(
      (item) => item.id === event.conversationId
    );
    const senderId = this.currentProfileId;
    if (!senderId || !conversation) {
      event.settle(false);
      return;
    }

    try {
      await this.socketChatService.sendDraftMessage({
        conversationId: event.conversationId,
        content: event.content,
        senderId,
        recipientId: conversation.participants.filter((id) => id !== senderId),
        type: 'chat',
      });
      event.settle(true);
    } catch {
      event.settle(false);
    }
  }

  handleIncomingMessage(message: ChatMessage) {
    this.chatConversations.update((conversations) =>
      conversations.map((conversation) => {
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
      })
    );

    this.chatContacts.update((contacts) =>
      contacts.map((contact) =>
        contact.id === message.conversationId
          ? {
              ...contact,
              lastMessage: message.content,
              lastMessageTime: message.timestamp.toISOString(),
            }
          : contact
      )
    );
  }

  private async handleConversationsLoaded(conversations: ChatConversation[]) {
    const version = ++this.historyVersion;
    try {
      const userData = this.authStateService.getDecodedTokenValue();
      if (!userData?.profileId) return;

      const allParticipantIds = new Set<string>();
      conversations.forEach((c) => {
        c.participants.forEach((p) => allParticipantIds.add(p));
      });

      const participantIds = Array.from(allParticipantIds);

      let profiles: ProfileDto[] = [];

      if (participantIds.length > 0) {
        const profilesResponse = await firstValueFrom(
          this.profiles.profileControllerGetProfilesByIds<ProfileDto[]>({
            ids: participantIds,
          })
        );
        profiles = profilesResponse;
      }

      const profileMap = new Map(profiles.map((p) => [p.id, p]));

      const conversationMessagesPromises = conversations.map(async (conv) => {
        try {
          const messages = await this.getMessages(conv.id);
          const transformedMessages: ChatMessage[] = messages.map((m: any) => ({
            id: m.id,
            conversationId: m.conversationId,
            senderId: m.senderId,
            content: m.content,
            type: (m.type as 'chat' | 'info' | 'warning' | 'system') || 'chat',
            recipientId: m.recipients || [],
            timestamp: new Date(m.createdAt),
          }));
          return { id: conv.id, messages: transformedMessages };
        } catch (err) {
          console.error(
            'Failed to load messages for conversation:',
            conv.id,
            err
          );
          return { id: conv.id, messages: [] as ChatMessage[] };
        }
      });

      const conversationMessages = await Promise.all(
        conversationMessagesPromises
      );
      if (version !== this.historyVersion) return;
      const messagesMap = new Map(
        conversationMessages.map((cm) => [cm.id, cm.messages])
      );

      this.chatContacts.set(
        conversations.map((conv) => {
          const otherParticipantId = conv.participants.find(
            (p) => p !== this.currentProfileId
          );
          const otherProfile = otherParticipantId
            ? profileMap.get(otherParticipantId)
            : null;

          return {
            id: conv.id,
            name: otherProfile?.profileName || 'Unknown',
            profilePic: otherProfile?.profilePic,
            presence: 'offline' as const,
          };
        })
      );

      this.chatConversations.set(
        conversations.map((c) => ({
          id: c.id,
          participants: c.participants,
          messages: messagesMap.get(c.id) || [],
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          participantProfiles: c.participants
            .map((participantId) => profileMap.get(participantId))
            .filter((participant): participant is ProfileDto => !!participant)
            .map((participant) => ({
              id: participant.id,
              name: participant.profileName,
              profilePic: participant.profilePic,
            })),
        }))
      );

      this.loading.set(false);
    } catch (err) {
      if (version !== this.historyVersion) return;
      console.error('Failed to load conversations:', err);
      this.error.set('Failed to load conversations. Please try again later.');
      this.loading.set(false);
    }
  }

  private async getMessages(conversationId: string): Promise<any[]> {
    return firstValueFrom(
      this.chat.chatControllerGetMessages(conversationId)
    ) as Promise<any[]>;
  }
}
