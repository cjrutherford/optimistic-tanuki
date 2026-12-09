import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '@optimistic-tanuki/common-ui';
import { TextAreaComponent } from '@optimistic-tanuki/form-ui';
import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  SimpleChanges,
  Output,
  ViewChild,
} from '@angular/core';
import {
  ChatContact,
  ChatConversation,
  ChatWindowComponent,
} from '@optimistic-tanuki/chat-ui';
import { PersonaSelectionMenuComponent } from '@optimistic-tanuki/persona-ui';
import { avatarFor } from '@optimistic-tanuki/profile-ui';
import { PersonaTelosDto } from '@optimistic-tanuki/ui-models';

import {
  AssistantTurn,
  NOBODY_IN_PARTICULAR,
  READER,
  asConversation,
  describeTool,
} from '../ai-assistant/assistant-conversation';

/**
 * The assistant, reachable from anywhere rather than from one page.
 *
 * What stood here before was a placeholder that always read "AI assistant
 * unavailable". It was replaced by a real assistant on the projects page,
 * which was honest but meant it appeared nowhere else, and somebody who
 * remembered the old bubble would reasonably think the feature had gone.
 *
 * The conversation itself is now the shared chat window rather than a second
 * implementation of one. That library already had a message list, a composer,
 * a popout state and an animated thinking indicator, and the panel built here
 * had reimplemented the first two and gone without the last. What stays here
 * is what is specific to this assistant: who is speaking, what project it is
 * on, and the handle, which shows work in progress and answers waiting behind
 * a closed bubble.
 */
@Component({
  selector: 'lib-ai-assistant-bubble',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonComponent,
    TextAreaComponent,
    ChatWindowComponent,
    PersonaSelectionMenuComponent,
  ],
  templateUrl: './ai-assistant-bubble.component.html',
  styleUrl: './ai-assistant-bubble.component.scss',
})
export class AiAssistantBubbleComponent implements OnChanges {
  @Input() contextKey: string | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['contextKey']) {
      this.pendingSpecialist = null;
      this.reviewingReturn = false;
      this.handoffText = '';
      this.choosing = false;
    }
  }
  @Input() turns: AssistantTurn[] = [];
  @Input() working = false;
  @Input() doing: string[] = [];
  /** The answer so far, while it is being written. */
  @Input() partial = '';
  /** What it is chewing on. Shown as thinking, never as the answer. */
  @Input() thinking = '';
  @Input() unavailable: string | null = null;
  /** The project it is on, when a page has said which. */
  @Input() projectName: string | null = null;
  /** Who is answering now, shown in the panel and marked in the menu. */
  @Input() personaName: string | null = null;
  @Input() personaId: string | null = null;
  @Input() coachingEnabled = false;
  @Input() coachName: string | null = null;
  @Input() coachId: string | null = null;
  @Input() personaDescription: string | null = null;
  @Input() specialistActive = false;
  @Input() remembering = false;
  @Input() storageError = false;
  @Input() latestFinding = '';
  @Output() coachChosen = new EventEmitter<PersonaTelosDto>();
  @Output() specialistConsulted = new EventEmitter<{
    persona: PersonaTelosDto;
    brief: string;
  }>();
  @Output() coachReturned = new EventEmitter<string>();
  @Output() rememberingChanged = new EventEmitter<boolean>();
  choiceMode: 'coach' | 'specialist' = 'coach';
  pendingSpecialist: PersonaTelosDto | null = null;
  reviewingReturn = false;
  handoffText = '';

  consult(): void {
    if (this.working || !this.pendingSpecialist || !this.handoffText.trim())
      return;
    this.specialistConsulted.emit({
      persona: this.pendingSpecialist,
      brief: this.handoffText.trim(),
    });
    this.pendingSpecialist = null;
    this.handoffText = '';
  }

  reviewReturn(): void {
    if (this.working) return;
    this.handoffText = this.latestFinding;
    this.reviewingReturn = true;
  }

  returnToCoach(share: boolean): void {
    if (this.working) return;
    this.coachReturned.emit(share ? this.handoffText.trim() : '');
    this.reviewingReturn = false;
    this.handoffText = '';
  }

  @Output() asked = new EventEmitter<string>();
  @Output() cleared = new EventEmitter<void>();
  /** Somebody else was chosen to talk to. */
  @Output() personaChosen = new EventEmitter<PersonaTelosDto>();
  /** A proposal in the thread was approved or rejected. */
  @Output() decided = new EventEmitter<{ id: string; approved: boolean }>();

  @ViewChild('assistantHandle') private handle?: ElementRef<HTMLButtonElement>;
  @ViewChild('assistantPanel') set panel(
    panel: ElementRef<HTMLElement> | undefined
  ) {
    panel?.nativeElement.focus?.();
  }

  closeFromKeyboard(): void {
    this.open = false;
    this.handle?.nativeElement.focus();
  }

  open = false;

  @Input() set openRequest(request: number) {
    if (request) this.open = true;
  }

  /** Whether the persona menu is up. It covers the panel while it is. */
  choosing = false;

  readonly reader = READER;

  /**
   * Who the reader is talking to, for the window's own header.
   *
   * Without this the header read "No Participants", which is what a chat
   * window says when nobody is in the conversation. The name lives there
   * rather than being repeated in the chrome above it.
   *
   * There is no avatar because a persona telos has no image on it. The window
   * falls back to a placeholder, and giving personas a face is a schema change
   * of its own.
   */
  get speakingWith(): ChatContact[] {
    const name = this.personaName ?? 'Assistant';
    return [
      {
        id: this.personaId ?? NOBODY_IN_PARTICULAR,
        name,
        // Drawn from the name rather than left empty. A persona telos has no
        // field for a photograph, and an empty one showed a broken external
        // placeholder.
        avatarUrl: avatarFor(name),
        presence: 'online',
      },
    ];
  }

  private built: ChatConversation | null = null;
  private builtFrom = '';

  /**
   * The thread as the chat window wants it, built only when it has changed.
   *
   * This was a plain getter, so every change detection pass produced a new
   * conversation holding new message objects with new timestamps. The window
   * compares the input by reference, so it scrolled to the bottom on every
   * pass, and the message list tracked messages by identity, so it tore down
   * and rebuilt every message in the DOM on every pass. That is the flashing:
   * not a render that looks wrong, a render happening over and over.
   *
   * The key is what the conversation is made of. While a run is in flight the
   * streamed text changes constantly and rebuilding then is correct, because
   * the content genuinely changed.
   */
  get conversation(): ChatConversation {
    const from = [
      this.turns.length,
      this.personaId ?? '',
      this.personaName ?? '',
      this.partial,
      // Turn contents, so an answer replacing a streamed draft is noticed.
      this.turns.map((turn) => `${turn.role}:${turn.text.length}`).join('|'),
    ].join('~');

    if (!this.built || from !== this.builtFrom) {
      this.built = asConversation(
        this.turns,
        this.personaId && this.personaName
          ? { id: this.personaId, name: this.personaName }
          : null,
        this.partial
      );
      this.builtFrom = from;
    }
    return this.built;
  }

  /**
   * What to say while it works, given what it has done so far.
   *
   * A run takes a minute or more and the first stretch of it is genuinely
   * silent: the agent is deciding what to call before it calls anything. Once
   * tools start arriving there is something true to report, and reporting it
   * is the difference between waiting and watching.
   */
  get thinkingMessage(): string | null {
    if (!this.working) return null;
    // Once the answer is arriving it says more than any status line could, so
    // the indicator gets out of its way.
    if (this.partial) return null;

    // Named once each. A loop that searches the tasks three times reads as
    // "searched the tasks, searched the tasks, searched the tasks", which
    // tells a reader nothing the first one did not.
    const each = [...new Set(this.doing.map(describeTool))];
    const sofar = each.length
      ? `So far: ${each.join(', ')}.`
      : 'Working on it. This takes a minute.';

    // Its own words while it reads and decides. Not the answer, and shown
    // where a status line goes rather than where an answer goes, because this
    // model reads its tool output back field by field.
    return this.thinking ? `${sofar} ${this.thinking}` : sofar;
  }

  showPersonas(mode: 'coach' | 'specialist' = 'coach'): void {
    if (this.working) return;
    this.choiceMode = mode;
    this.pendingSpecialist = null;
    this.reviewingReturn = false;
    this.handoffText = '';
    this.choosing = true;
  }

  hidePersonas(): void {
    this.choosing = false;
  }

  choosePersona(persona: PersonaTelosDto): void {
    if (this.working) return;
    this.choosing = false;
    if (!this.coachingEnabled) this.personaChosen.emit(persona);
    else if (this.choiceMode === 'coach') this.coachChosen.emit(persona);
    else if (persona.id !== this.coachId) {
      this.pendingSpecialist = persona;
      this.handoffText = '';
    }
  }

  toggle(): void {
    this.open = !this.open;
  }

  /** Answers waiting behind a closed bubble, so the count is worth showing. */
  get unread(): number {
    if (this.open) return 0;
    return this.turns.filter((turn) => turn.role === 'assistant').length;
  }
}
