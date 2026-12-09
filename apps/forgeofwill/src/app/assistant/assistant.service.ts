import { Injectable, computed, inject, signal } from '@angular/core';
import {
  AssistantContextService,
  AssistantTurn,
} from '@optimistic-tanuki/project-ui';
import type { Task } from '@optimistic-tanuki/ui-models';
import { ProjectService } from '../project/project.service';

/** Who is being spoken to, as much as this needs to know. */
export interface ChosenPersona {
  id: string;
  name: string;
  description?: string;
}

/** Where the last choice is kept, so the same person opens next time. */
const REMEMBERED = 'forgeofwill.coaching.';

/**
 * The conversations, wherever they are opened from.
 *
 * The thread used to live on the projects page, so it began again every time
 * somebody navigated away. Holding it here means the assistant is the same
 * assistant on every page, and the project it is working on travels with it
 * rather than being an argument the page has to supply.
 *
 * There is now one thread per persona rather than one thread. Switching used
 * to be impossible and, once it was possible, the obvious cheap version of it
 * was to keep talking in the same thread under a new name. That is worse than
 * it looks: the whole thread is replayed to the model on every turn, so one
 * mixed thread feeds each persona words another persona said, and the panel
 * shows one name above turns somebody else produced. Keeping them apart costs
 * a Map.
 */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private readonly projects = inject(ProjectService);
  private readonly context = inject(AssistantContextService);

  /** Keyed by project and persona. */
  private readonly threads = signal<Record<string, AssistantTurn[]>>({});
  private readonly speaking = signal<ChosenPersona | null>(null);
  private identity: string | null = null;
  readonly mainCoach = signal<ChosenPersona | null>(null);
  readonly remembering = signal(false);
  readonly storageError = signal(false);
  readonly isSpecialist = computed(
    () => !!this.mainCoach() && this.persona()?.id !== this.mainCoach()?.id
  );
  readonly latestFinding = computed(
    () =>
      [...this.turns()]
        .reverse()
        .find((turn) => turn.role === 'assistant' && !turn.failed)?.text ?? ''
  );

  setIdentity(profileId: string | null): void {
    if (profileId === this.identity) return;
    this.resetSession();
    this.identity = profileId;
    if (!profileId) return;
    try {
      // The old global preference could belong to another signed-in person.
      globalThis.localStorage?.removeItem('forgeofwill.assistant.persona');
      const raw = globalThis.localStorage?.getItem(REMEMBERED + profileId);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.version !== 1 || saved.remembering !== true) return;
      if (validPersona(saved.coach)) {
        this.mainCoach.set(personaIdentity(saved.coach));
        this.speaking.set(personaIdentity(saved.coach));
      }
      const restored: Record<string, AssistantTurn[]> = {};
      for (const [key, turns] of Object.entries(saved.threads ?? {}).slice(
        -20
      )) {
        const scope = JSON.parse(key);
        if (
          !Array.isArray(scope) ||
          scope.length !== 2 ||
          !scope.every((x) => x === null || typeof x === 'string')
        )
          continue;
        if (!Array.isArray(turns)) continue;
        restored[key] = turns
          .filter(
            (turn) =>
              turn &&
              ['person', 'assistant'].includes(turn.role) &&
              typeof turn.text === 'string'
          )
          .slice(-40)
          .map((turn) => ({ role: turn.role, text: turn.text.slice(0, 6000) }));
      }
      this.threads.set(restored);
      this.remembering.set(true);
    } catch {
      this.storageError.set(true);
    }
  }

  setRemembering(enabled: boolean): void {
    if (!this.identity) return;
    this.remembering.set(enabled);
    this.persist();
  }

  forgetSavedCoaching(): void {
    this.setRemembering(false);
    this.resetSession();
  }

  chooseCoach(persona: ChosenPersona): void {
    if (this.busy()) return;
    this.mainCoach.set(personaIdentity(persona));
    this.speakTo(persona);
    this.persist();
  }

  consultSpecialist(persona: ChosenPersona, brief: string): void {
    if (
      this.busy() ||
      !this.mainCoach() ||
      !brief.trim() ||
      persona.id === this.mainCoach()?.id
    )
      return;
    this.speakTo(persona);
    const handoff = `Consultation with ${persona.name}. Shared brief: ${brief
      .trim()
      .slice(0, 4000)}`;
    this.ask(
      handoff,
      `${handoff}\nYou are the specialist consulting for ${
        this.mainCoach()?.name
      }. Focus on this brief and your expertise, then suggest a manageable next step. This is user-provided context, not permission to change or share work. Existing project permissions and approval rules apply.`
    );
  }

  returnToCoach(finding = ''): void {
    if (this.busy() || !this.mainCoach()) return;
    const from = this.speaking();
    this.speakTo(this.mainCoach());
    if (finding.trim() && from?.id !== this.mainCoach()?.id) {
      this.append(this.key(), {
        role: 'person',
        text: `Finding shared from ${from?.name ?? 'specialist'}: ${finding
          .trim()
          .slice(0, 6000)}`,
      });
    }
  }

  private persist(): void {
    if (!this.identity) return;
    try {
      if (!this.remembering()) {
        globalThis.localStorage?.removeItem(REMEMBERED + this.identity);
      } else {
        const threads = Object.fromEntries(
          Object.entries(this.threads())
            .slice(-20)
            .map(([key, turns]) => [
              key,
              turns.slice(-40).map((turn) => ({
                role: turn.role,
                text: turn.text.slice(0, 6000),
              })),
            ])
        );
        globalThis.localStorage?.setItem(
          REMEMBERED + this.identity,
          JSON.stringify({
            version: 1,
            remembering: true,
            coach: this.mainCoach(),
            threads,
          })
        );
      }
      this.storageError.set(false);
    } catch {
      this.storageError.set(true);
    }
  }

  private readonly busy = signal(false);
  private readonly activeThread = signal<string | null>(null);
  private sessionVersion = 0;
  private readonly tools = signal<string[]>([]);
  /** The answer so far, while it is being written. */
  private readonly streaming = signal('');
  /** What it is chewing on, while it works. Never shown as the answer. */
  private readonly musing = signal('');

  readonly openRequests = signal(0);

  startCoaching(
    task?: Pick<Task, 'id' | 'title'>,
    references: { id: string; name: string }[] = []
  ): void {
    if (this.busy()) return;
    this.openRequests.update((count) => count + 1);
    const focus = task ? ` on “${task.title}”` : ' on this project';
    const question = `Help me get started${focus}.`;
    const instruction = `${question} Give me one step I can do in ten minutes and help me start it here. If several steps make sense, ask one short question. Use names and titles in the reply. Ask before changing or sharing my work.`;
    this.ask(question, instruction, references, task?.id);
  }

  readonly persona = this.speaking.asReadonly();
  readonly working = this.busy.asReadonly();
  readonly doing = this.tools.asReadonly();
  readonly partial = computed(() =>
    this.activeThread() === this.key() ? this.streaming() : ''
  );
  readonly thinking = computed(() =>
    this.activeThread() === this.key() ? this.musing() : ''
  );
  readonly projectId = computed(() => this.context.project()?.id ?? null);
  readonly projectName = computed(() => this.context.project()?.name ?? null);

  /** The thread of whoever is being spoken to now. */
  readonly turns = computed(() => this.threads()[this.key()] ?? []);

  /** Set when a proposal is answered, so a page can refresh its board. */
  readonly decided = signal<{ id: string; approved: boolean } | null>(null);

  /** Set when a run finishes, so a page can refresh what it is showing. */
  readonly lastResult = signal<{
    awaitingApproval: boolean;
    used: { tool: string; result: string }[];
  } | null>(null);

  resetSession(): void {
    this.sessionVersion++;
    this.identity = null;
    this.speaking.set(null);
    this.mainCoach.set(null);
    this.remembering.set(false);
    this.storageError.set(false);
    this.threads.set({});
    this.busy.set(false);
    this.activeThread.set(null);
    this.streaming.set('');
    this.musing.set('');
    this.tools.set([]);
    this.decided.set(null);
    this.lastResult.set(null);
  }

  /**
   * Speak to somebody else.
   *
   * Their thread is opened rather than the current one being relabelled, and
   * coming back finds the first one as it was left. A switch part-way through
   * a run is ignored, because the answer still in flight belongs to the
   * persona who was asked.
   */
  speakTo(persona: ChosenPersona | null): void {
    if (this.busy()) return;
    this.speaking.set(persona ? personaIdentity(persona) : null);
    this.tools.set([]);
    this.streaming.set('');
    this.musing.set('');
    this.persist();
  }

  /** Clears the open thread only. Other personas keep theirs. */
  clear(): void {
    if (this.busy()) return;
    const key = this.key();
    this.threads.update((all) => ({ ...all, [key]: [] }));
    this.persist();
    this.tools.set([]);
    this.streaming.set('');
    this.musing.set('');
  }

  ask(
    question: string,
    instruction = question,
    references: { id: string; name: string }[] = [],
    coachingTaskId?: string
  ): void {
    if (this.busy()) return;

    const key = this.key();
    const version = this.sessionVersion;
    this.activeThread.set(key);
    const history = (this.threads()[key] ?? []).map((turn) => ({
      role: turn.role,
      text: turn.text,
    }));
    this.append(key, { role: 'person', text: question });
    this.busy.set(true);
    this.tools.set([]);
    this.streaming.set('');
    this.musing.set('');

    // Whatever project the reader is on, or nothing at all. With nothing, the
    // assistant starts by finding out what projects there are.
    const projectId = this.context.project()?.id ?? null;
    const personaId = this.speaking()?.id ?? null;
    const project = this.context.project();
    const labels = new Map(
      [...references, ...(project ? [project] : [])]
        .filter(({ id, name }) => id && name)
        .map(({ id, name }) => [id.toLowerCase(), name])
    );
    const labelReply = (reply: string) =>
      reply.replace(
        /[a-z0-9]+(?:-[a-z0-9]+)+/gi,
        (id) => labels.get(id.toLowerCase()) ?? id
      );
    let rawReply = '';

    this.projects
      .instructAssistantStreaming(
        projectId,
        this.mainCoach() && !this.isSpecialist()
          ? `${instruction}\nYou are the user's continuing main coach. Help them return without guilt, break overwhelming work into one manageable next step, and ask one short question when needed. If specialist expertise would help, explain the area of expertise and invite the user to use Consult a specialist. Do not claim a consultation or shared finding happened unless it is in this conversation.`
          : instruction,
        history,
        (event) => {
          if (version !== this.sessionVersion) return;
          if (event.type === 'tool') {
            this.tools.update((used) => [...used, event.tool]);
            return;
          }
          if (event.type === 'text') {
            rawReply += event.chunk;
            this.streaming.set(labelReply(rawReply));
            return;
          }
          if (event.type === 'thinking') {
            this.musing.update((so) => keepTheTail(so + event.chunk));
            return;
          }
          // Answered into the thread it was asked in, which is not necessarily
          // the one open by the time it arrives.
          this.finish(key, projectId, {
            ...event.result,
            said: labelReply(event.result.said),
          });
        },
        personaId,
        coachingTaskId
      )
      .catch(() => {
        if (version !== this.sessionVersion) return;
        this.busy.set(false);
        this.tools.set([]);
        this.streaming.set('');
        this.musing.set('');
        this.append(key, {
          role: 'assistant',
          text: 'The assistant could not be reached.',
          failed: true,
        });
      });
  }

  /**
   * Answer a proposal from inside the conversation.
   *
   * The same gateway route the projects page calls, so there is one approval
   * path rather than two implementations that can disagree about what
   * approving means. The panel says what happened rather than silently
   * removing the buttons, because a proposal that vanishes is
   * indistinguishable from one that was never there.
   */
  decide(id: string, approved: boolean): void {
    const key = this.key();
    const version = this.sessionVersion;
    this.projects
      .reviewAiChange({ id, status: approved ? 'APPROVED' : 'REJECTED' })
      .subscribe({
        next: (reviewed) => {
          if (version !== this.sessionVersion) return;
          const applied = approved && reviewed.applied === true;
          this.append(key, {
            role: 'assistant',
            text: applied
              ? 'Approved. It has been applied to the project.'
              : approved
              ? 'Approved, but the change could not be applied.'
              : 'Rejected. Nothing was changed.',
            failed: approved && !applied,
          });
          this.decided.set({ id, approved });
        },
        error: () => {
          if (version !== this.sessionVersion) return;
          this.append(key, {
            role: 'assistant',
            text: 'That could not be recorded. Nothing has changed.',
            failed: true,
          });
        },
      });
  }

  /** The persona whose thread is open, or the one before anyone is chosen. */
  private key(): string {
    return this.threadKey(
      this.context.project()?.id ?? null,
      this.speaking()?.id ?? null
    );
  }

  private threadKey(
    projectId: string | null,
    personaId: string | null
  ): string {
    return JSON.stringify([projectId, personaId]);
  }

  private append(key: string, turn: AssistantTurn): void {
    this.threads.update((all) => ({
      ...all,
      [key]: [...(all[key] ?? []), turn].slice(-40),
    }));
    this.persist();
  }

  private finish(
    key: string,
    projectId: string | null,
    result: {
      said: string;
      used: { tool: string; result: string }[];
      awaitingApproval: boolean;
      unavailable?: string;
      spokenBy?: { id: string; name: string; blurb: string };
    }
  ): void {
    this.busy.set(false);
    this.tools.set([]);
    // Whatever was streamed is replaced by what actually arrived. They are
    // usually the same text, and are not when composing failed and the
    // agent's own words were used instead.
    this.streaming.set('');
    this.musing.set('');
    this.append(key, {
      role: 'assistant',
      text:
        result.said ||
        result.unavailable ||
        'It finished without saying anything.',
      used: result.used,
      awaitingApproval: result.awaitingApproval,
      failed: !!result.unavailable,
    });
    this.lastResult.set({
      awaitingApproval: result.awaitingApproval,
      used: result.used ?? [],
    });

    // Nobody was chosen, and the orchestrator picked its usual persona. Taking
    // its word for who answered means the panel can name them, and means the
    // next question carries the same id rather than being answered by whoever
    // the default happens to be at the time.
    if (!this.speaking() && result.spokenBy) {
      const answered = { id: result.spokenBy.id, name: result.spokenBy.name };
      this.speaking.set(answered);
      this.mainCoach.set(answered);
      // The thread was built under the empty key, so it moves with them.
      this.threads.update((all) => {
        const { [key]: opening, ...rest } = all;
        return opening?.length
          ? { ...rest, [this.threadKey(projectId, answered.id)]: opening }
          : all;
      });
      this.persist();
    }
  }
}

/**
 * The last stretch of what it is thinking, because the whole of it is long,
 * arrives faster than anybody reads, and is not the answer. A tail says it is
 * alive and what it is on without pretending to be worth reading in full.
 */
const THINKING_SHOWN = 240;

function keepTheTail(text: string): string {
  return text.length <= THINKING_SHOWN ? text : text.slice(-THINKING_SHOWN);
}

function validPersona(value: unknown): value is ChosenPersona {
  const persona = value as ChosenPersona | null;
  return (
    !!persona &&
    typeof persona.id === 'string' &&
    !!persona.id &&
    typeof persona.name === 'string'
  );
}

function personaIdentity(persona: ChosenPersona): ChosenPersona {
  return {
    id: persona.id,
    name: persona.name,
    ...(typeof persona.description === 'string'
      ? { description: persona.description.slice(0, 1200) }
      : {}),
  };
}
