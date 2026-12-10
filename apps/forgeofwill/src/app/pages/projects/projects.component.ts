import {
  SocketChatService,
  type ChatMessageSubmission,
} from '@optimistic-tanuki/chat-ui';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  GlassContainerComponent,
  EmptyStateComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  ModalComponent,
  TileComponent,
} from '@optimistic-tanuki/common-ui';
import {
  Change,
  CreateChange,
  CreateProject,
  CreateProjectJournal,
  CreateRisk,
  CreateTask,
  Project,
  ProjectJournal,
  Risk,
  ProjectAnalytics,
  TagAnalytics,
  Task,
  TaskNote,
  TaskTimeEntry,
  UpdateTask,
} from '@optimistic-tanuki/ui-models';
import {
  ProjectFormComponent,
  ProjectSelectorComponent,
  SummaryBlockComponent,
  AgTasksTableComponent,
  AgRisksTableComponent,
  AgChangesTableComponent,
  AgProjectJournalTableComponent,
  TaskCalendarComponent,
  TaskKanbanComponent,
  MindMapComponent,
  ProjectSummaryComponent,
  ProjectNarrative,
  AiChangeReviewComponent,
  AiChange,
  AiChangeDecision,
  TaskTimePanelComponent,
  TaskNotesPanelComponent,
  AnalyticsDashboardComponent,
  AssistantContextService,
  ProjectInviteFormComponent,
  ProjectInviteListComponent,
  ProjectMembersComponent,
  ProjectConversationComponent,
} from '@optimistic-tanuki/project-ui';
import {
  Component,
  computed,
  effect,
  signal,
  OnInit,
  inject,
  DestroyRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectComponent } from '@optimistic-tanuki/form-ui';
import { TaskReminderComponent } from './task-reminder/task-reminder.component';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, takeUntil } from 'rxjs';

import { ChangeService } from '../../change/change.service';

import { JournalService } from '../../journal/journal.service';
import { MessageService } from '@optimistic-tanuki/message-ui';
import {
  ProjectInvite,
  ProjectMessage,
  ProjectPerson,
  ProjectService,
} from '../../project/project.service';
import { RiskService } from '../../risk/risk.service';
import { TaskService } from '../../task/task.service';
import { TaskTimeEntryService } from '../../task-time-entry/task-time-entry.service';
import { TaskNoteService } from '../../task-note/task-note.service';
import { AssistantService } from '../../assistant/assistant.service';
import { ThemeService } from '@optimistic-tanuki/theme-lib';

@Component({
  selector: 'app-projects',
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    SelectComponent,
    TaskReminderComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    ModalComponent,
    CardComponent,
    SummaryBlockComponent,
    AgTasksTableComponent,
    AgRisksTableComponent,
    AgChangesTableComponent,
    AgProjectJournalTableComponent,
    TaskCalendarComponent,
    TaskKanbanComponent,
    MindMapComponent,
    BadgeComponent,
    ButtonComponent,
    TileComponent,
    ProjectSelectorComponent,
    ProjectInviteFormComponent,
    ProjectInviteListComponent,
    ProjectMembersComponent,
    ProjectConversationComponent,
    ProjectFormComponent,
    GlassContainerComponent,
    ProjectSummaryComponent,
    AiChangeReviewComponent,
    TaskTimePanelComponent,
    TaskNotesPanelComponent,
    AnalyticsDashboardComponent,
  ],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.scss',
  host: {
    '[style.--filter-color]': 'filterColor',
  },
})
export class ProjectsComponent implements OnInit {
  constructor(
    private readonly projectService: ProjectService,
    private readonly taskService: TaskService,
    private readonly riskService: RiskService,
    private readonly changeService: ChangeService,
    private readonly journalService: JournalService,
    private readonly taskTimeEntryService: TaskTimeEntryService,
    private readonly taskNoteService: TaskNoteService,
    private readonly assistantContext: AssistantContextService,
    private readonly assistant: AssistantService,
    private readonly messageService: MessageService,
    private readonly themeService: ThemeService
  ) {}

  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectChanged = new Subject<void>();
  private readonly socketChat = inject(SocketChatService);
  private readonly requestedProjectId = signal<string | null>(null);
  readonly requestedTaskId = signal<string | null>(null);
  readonly projectLoadError = signal(false);
  readonly projectsLoading = signal(true);
  readonly linkedProjectUnavailable = computed(
    () => !!this.requestedProjectId()
  );
  readonly pickupDismissed = signal<string[]>([]);

  readonly linkedTask = computed(() =>
    this.selectedProject()?.tasks.find(
      (task) => task.id === this.requestedTaskId()
    )
  );

  readonly pickupTask = computed(() => {
    const tasks = this.selectedProject()?.tasks ?? [];
    const open = tasks.filter(
      (task) => task.status === 'IN_PROGRESS' || task.status === 'TODO'
    );
    const active = open.filter((task) => task.status === 'IN_PROGRESS');
    return active.length === 1
      ? active[0]
      : open.length === 1
      ? open[0]
      : undefined;
  });

  readonly taskStatusOptions: { value: Task['status']; label: string }[] = [
    { value: 'TODO', label: 'To do' },
    { value: 'IN_PROGRESS', label: 'In progress' },
    { value: 'DONE', label: 'Done' },
    { value: 'ARCHIVED', label: 'Archived' },
  ];

  taskStatusLabel(status: Task['status']): string {
    return (
      this.taskStatusOptions.find((option) => option.value === status)?.label ??
      status
    );
  }

  changeLinkedTaskStatus(task: Task, status: Task['status']): void {
    if (
      status !== task.status &&
      this.taskStatusOptions.some((option) => option.value === status)
    ) {
      this.onEditTask({ id: task.id, status });
    }
  }

  readonly taskLinks = computed(() => [
    { value: '', label: 'Choose a task' },
    ...(this.selectedProject()?.tasks ?? []).map(({ id, title }) => ({
      value: id,
      label: title,
    })),
  ]);

  selectTaskLink(taskId: string): void {
    const project = this.selectedProject();
    if (
      !project ||
      (taskId && !project.tasks.some((task) => task.id === taskId))
    )
      return;
    void this.router?.navigate(['/projects'], {
      queryParams: { project: project.id, task: taskId || null },
      queryParamsHandling: 'merge',
    });
  }

  dismissPickup(projectId: string): void {
    this.pickupDismissed.update((ids) => [...ids, projectId]);
  }

  readonly assistantWorking = computed(() => this.assistant.working());

  coachTask(task?: Task): void {
    const project = this.selectedProject();
    const references = (project?.tasks ?? []).map(({ id, title }) => ({
      id,
      name: title,
    }));
    this.assistant.startCoaching(task, references);
  }

  private restoreProjectSelection(): void {
    const requested = this.requestedProjectId();
    const available = this.projects();
    const project = requested
      ? available.find((entry) => entry.id === requested) ?? null
      : available[0] ?? null;
    if (this.selectedProject()?.id !== project?.id) this.chooseProject(project);
  }

  filterColor = 'rgba(255,255,255,0.4)';

  projects = signal<Project[]>([]);

  /**
   * The model's read of the selected project.
   *
   * Null until the reader asks. It takes roughly 25 seconds and occupies a
   * model, so running it on every project selection would spend that on
   * people who never looked at the panel.
   */
  projectAnalytics = signal<ProjectAnalytics | null>(null);
  tagAnalytics = signal<TagAnalytics[]>([]);
  taskNotes = signal<TaskNote[]>([]);
  noteSavingTaskId = signal<string | null>(null);
  timeEntries = signal<TaskTimeEntry[]>([]);
  timerBusyTaskId = signal<string | null>(null);
  aiChanges = signal<AiChange[]>([]);
  aiChangeBusyId = signal<string | null>(null);
  askingForSuggestions = signal<boolean>(false);
  narrative = signal<ProjectNarrative | null>(null);
  narrativeLoading = signal<boolean>(false);

  showCreateModal = signal<boolean>(false);
  showEditModal = signal<boolean>(false);
  showDeleteModal = signal<boolean>(false);
  selectedProjectIndex = signal<number | null>(null);
  selectedProject = signal<Project | null>(null);

  /**
   * Who is on the project, and what invitations are outstanding.
   *
   * Loaded together whenever the project changes. Invitations are the owner's
   * to see and the request is refused for anybody else, so a member simply
   * ends up with an empty list rather than an error worth showing.
   */
  conversationId = signal<string | null>(null);
  conversationMessages = signal<ProjectMessage[]>([]);
  conversationUnavailable = signal<string | null>(null);
  people = signal<ProjectPerson[]>([]);
  readonly assigneeOptions = computed(() => [
    { value: '', label: 'Unassigned' },
    ...this.people().map(({ profileId, name }) => ({
      value: profileId,
      label: name || 'Project member',
    })),
  ]);

  changeLinkedTaskAssignee(task: Task, assignee: string): void {
    if ((task.assignee ?? '') === assignee) return;
    if (
      assignee &&
      !this.people().some(({ profileId }) => profileId === assignee)
    )
      return;
    this.onEditTask({ id: task.id, assignee: assignee || null });
  }

  invites = signal<ProjectInvite[]>([]);
  inviting = signal(false);
  inviteError = signal<string | null>(null);

  /** Whether the reader owns the project they are looking at. */
  viewerIsOwner = computed(
    () =>
      !!this.people().find(
        (p) => p.isOwner && p.profileId === this.viewerProfileId()
      )
  );

  viewerProfileId = signal('');
  detailsShown = signal<boolean>(false); // Whether to show the details section
  shownDetails = signal<'tasks' | 'risks' | 'changes' | 'journal' | 'mindmap'>(
    'tasks'
  ); // Details to show
  taskViewMode = signal<'list' | 'calendar' | 'kanban'>('list'); // Task view mode

  showDetails(
    details: 'tasks' | 'risks' | 'changes' | 'journal' | 'mindmap'
  ): void {
    this.selectedProjectIndex.set(
      this.projects().findIndex((p) => p.id === this.selectedProject()?.id)
    );
    this.shownDetails.set(details);
    this.detailsShown.set(true);
  }

  hideDetails(): void {
    console.log('Hiding details');
    this.detailsShown.set(false);
    this.shownDetails.set('tasks'); // Reset to tasks view
  }

  setTaskViewMode(mode: 'list' | 'calendar' | 'kanban'): void {
    this.taskViewMode.set(mode);
  }

  /**
   * Changing project clears any model read along with it.
   *
   * Both places that set the selection go through here. A narrative left in
   * place would sit under a different project's name and read as though it
   * were about that one, which is worse than showing nothing.
   */
  private chooseProject(project: Project | null): void {
    const changed = this.selectedProject()?.id !== project?.id;
    if (changed) this.projectChanged.next();
    this.selectedProject.set(project);
    if (changed) {
      this.askingForSuggestions.set(false);
      this.successorId.set('');
      this.conversationId.set(null);
      this.conversationMessages.set([]);
      this.narrative.set(null);
      this.narrativeLoading.set(false);
      this.aiChanges.set([]);
      this.aiChangeBusyId.set(null);
      this.timeEntries.set([]);
      this.timerBusyTaskId.set(null);
      this.taskNotes.set([]);
      this.noteSavingTaskId.set(null);
      this.projectAnalytics.set(null);
      this.tagAnalytics.set([]);
    }
    // Choosing nothing is a real state here, and asking who is on no project
    // would answer with somebody else's people.
    if (project) {
      this.loadCollaboration(project.id);
    } else {
      this.people.set([]);
      this.invites.set([]);
    }
    // The assistant follows whatever is selected, so it can act on this
    // project without being told which one twice.
    this.assistantContext.working(
      project ? { id: project.id, name: project.name } : null
    );

    if (project) {
      this.loadAiChanges(project.id);
      this.loadTimeEntries(project.id);
      this.loadTaskNotes(project.id);
      this.loadAnalytics(project.id);
    }
  }

  /**
   * Everything recorded against this project, so the panel can show time per
   * task and a total.
   */
  /** Every note on the project, so the panel can show them under their tasks. */
  private loadTaskNotes(projectId: string): void {
    this.taskNoteService
      .getTaskNotesForProject(projectId)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (notes) => this.taskNotes.set(notes ?? []),
        error: () => this.taskNotes.set([]),
      });
  }

  /**
   * Where the time went. Quiet on failure: a project with no analytics is a
   * missing panel, not a reason to interrupt somebody working.
   */
  private loadAnalytics(projectId: string): void {
    this.projectService
      .getProjectAnalytics(projectId)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.projectAnalytics.set(result?.project ?? null);
          this.tagAnalytics.set(result?.tags ?? []);
        },
        error: () => {
          this.projectAnalytics.set(null);
          this.tagAnalytics.set([]);
        },
      });
  }

  onNoteAdded({ taskId, content }: { taskId: string; content: string }): void {
    if (this.noteSavingTaskId()) return;
    this.noteSavingTaskId.set(taskId);

    this.taskNoteService.createTaskNote({ taskId, content }).subscribe({
      next: () => {
        this.noteSavingTaskId.set(null);
        const project = this.selectedProject();
        if (project) this.loadTaskNotes(project.id);
      },
      error: () => {
        this.noteSavingTaskId.set(null);
        this.messageService.addMessage({
          content: 'That note could not be saved.',
          type: 'error',
        });
      },
    });
  }

  private refreshTimeEntries(): void {
    const project = this.selectedProject();
    if (project) this.loadTimeEntries(project.id);
  }

  private loadTimeEntries(projectId: string): void {
    this.taskTimeEntryService
      .getTaskTimeEntriesForProject(projectId)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (entries) => this.timeEntries.set(entries ?? []),
        error: () => this.timeEntries.set([]),
      });
  }

  private loadAiChanges(projectId: string): void {
    this.projectService
      .getAiChanges(projectId)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (changes) => this.aiChanges.set(changes ?? []),
        // A project with nothing proposed and a project whose proposals could
        // not be fetched look the same on screen, so say which happened.
        error: () => {
          this.aiChanges.set([]);
          this.messageService.addMessage({
            content: 'Proposed changes could not be loaded for this project.',
            type: 'error',
          });
        },
      });
  }

  /**
   * Asks a model what the project is missing.
   *
   * Slow, roughly the same as a summary, because a model is reading the whole
   * project. Nothing it says is applied: every suggestion lands in the list
   * above waiting for a decision.
   */
  onSuggestionsRequested(): void {
    const project = this.selectedProject();
    if (!project || this.askingForSuggestions()) return;

    this.askingForSuggestions.set(true);
    this.projectService
      .requestAiProposals(project.id)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.askingForSuggestions.set(false);
          if (result.changes?.length) {
            this.aiChanges.update((changes) => [
              ...(result.changes ?? []),
              ...changes,
            ]);
            return;
          }
          this.messageService.addMessage({
            content:
              result.unavailable ??
              'Nothing was suggested for this project just now.',
            type: 'info',
          });
        },
        error: () => {
          this.askingForSuggestions.set(false);
          this.messageService.addMessage({
            content: 'Suggestions could not be fetched.',
            type: 'error',
          });
        },
      });
  }

  /**
   * Hands an instruction to the assistant.
   *
   * Whatever it does goes through the same tools and the same gate, so on a
   * project that requires approval the result is a proposal in the list rather
   * than a change on the board. The pending list is re-read either way,
   * because that is where its work lands.
   */
  /**
   * A turn of the conversation.
   *
   * The thread is held here and sent back with each question, so the assistant
   * can follow "now assign it to me" instead of asking what "it" is. Whatever
   * it does goes through the same tools and the same gate, so on a project
   * that requires approval its work lands in the list below rather than on the
   * board.
   */
  /**
   * The human half of the approval gate.
   *
   * Approving does the work rather than only recording a decision, so the
   * project has to be re-read afterwards: the board now has a row on it that
   * the page has never seen.
   */
  onAiChangeDecided(decision: AiChangeDecision): void {
    if (this.aiChangeBusyId()) return;
    this.aiChangeBusyId.set(decision.id);

    this.projectService
      .reviewAiChange(decision)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reviewed) => {
          this.aiChanges.update((changes) =>
            changes.map((change) =>
              change.id === reviewed.id ? reviewed : change
            )
          );
          this.aiChangeBusyId.set(null);

          if (reviewed.status === 'REJECTED') {
            this.messageService.addMessage({
              content: 'Rejected. Nothing was changed.',
              type: 'info',
            });
            return;
          }

          if (reviewed.applied) {
            this.messageService.addMessage({
              content: 'Approved and done.',
              type: 'success',
            });
            this.refreshSelectedProject();
          } else {
            // Approved but not carried out. Saying "approved" here would tell
            // the reviewer the board changed when it did not.
            this.messageService.addMessage({
              content: `Approved, but it did not go through: ${
                reviewed.applyError ?? 'no reason was given'
              }`,
              type: 'error',
            });
          }
        },
        error: () => {
          this.aiChangeBusyId.set(null);
          this.messageService.addMessage({
            content: 'That decision could not be recorded.',
            type: 'error',
          });
        },
      });
  }

  private refreshSelectedProject(): void {
    const current = this.selectedProject();
    if (!current) return;
    this.projectService
      .getProjectById(current.id)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (project) => {
          this.selectedProject.set(project);
          this.loadCollaboration(project.id);
        },
      });
  }

  onNarrativeRequested(): void {
    const project = this.selectedProject();
    if (!project || this.narrativeLoading()) return;

    this.narrativeLoading.set(true);
    this.projectService
      .getProjectSummary(project.id)
      .pipe(takeUntil(this.projectChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (narrative) => {
          this.narrative.set(narrative);
          this.narrativeLoading.set(false);
        },
        error: () => {
          // The panel says so and the computed figures stay. A failed read is
          // not a reason to take the rest of the page down with it.
          this.narrative.set({
            summary: null,
            model: null,
            discarded: 0,
            unavailable: 'The summary could not be reached just now.',
          });
          this.narrativeLoading.set(false);
        },
      });
  }

  onSummaryEntitySelected(entity: 'tasks' | 'risks' | 'changes' | 'journal') {
    this.showDetails(entity);
  }

  onMindMapNodeSelected(node: {
    type: 'task' | 'risk' | 'change' | 'project';
  }) {
    if (node.type !== 'project') {
      this.showDetails(`${node.type}s` as 'tasks' | 'risks' | 'changes');
    }
  }

  taskCount = computed(() => {
    const selectedProject = this.selectedProject();
    if (!selectedProject) return 0;
    if (!selectedProject.tasks) return 0;
    return (
      selectedProject.tasks.filter(
        (t) => !['DONE', 'ARCHIVED'].includes(t.status)
      )?.length || 0
    );
  });

  riskCount = computed(() => {
    const selectedProject = this.selectedProject();
    if (!selectedProject) return 0;
    if (!selectedProject.risks) return 0;
    return (
      selectedProject.risks.filter((r) => r.status !== 'CLOSED')?.length || 0
    );
  });

  changeCount = computed(() => {
    const selectedProject = this.selectedProject();
    if (!selectedProject) return 0;
    if (!selectedProject.changes) return 0;
    return (
      selectedProject.changes.filter(
        (c) => !['COMPLETE', 'DISCARDED'].includes(c.changeStatus)
      )?.length || 0
    );
  });

  /**
   * The assistant lives outside this page now, so what it does has to find its
   * way back. Its work lands as proposals, which is why the list is re-read
   * whether the run succeeded or not.
   */
  private readonly refreshAfterAssistant = effect(() => {
    const result = this.assistant.lastResult();
    const project = this.selectedProject();
    if (!result || !project) return;

    this.loadAiChanges(project.id);
    if (!result.awaitingApproval && result.used.length) {
      this.refreshSelectedProject();
    }
  });

  /**
   * Everything about who is on this project.
   *
   * The invitation list is asked for even by a member, and refused. Treating
   * that refusal as an empty list rather than an error keeps the page honest
   * for both readers without asking it who it is first.
   */
  private loadCollaboration(projectId: string): void {
    this.projectService.getProjectPeople(projectId).subscribe({
      next: (people) => {
        if (this.selectedProject()?.id === projectId) this.people.set(people);
      },
      error: () => {
        if (this.selectedProject()?.id === projectId) this.people.set([]);
      },
    });
    this.projectService.getProjectInvites(projectId).subscribe({
      next: (invites) => {
        if (this.selectedProject()?.id === projectId) this.invites.set(invites);
      },
      error: () => {
        if (this.selectedProject()?.id === projectId) this.invites.set([]);
      },
    });
    this.loadConversation(projectId);
  }

  /**
   * The project's conversation and what has been said in it.
   *
   * Asking for the conversation is what creates it the first time, and it
   * writes the current membership into it, so somebody removed from the
   * project stops being a participant on the next visit by anybody.
   */
  retryConversation(): void {
    const project = this.selectedProject();
    if (project) this.loadConversation(project.id);
  }

  private loadConversation(projectId: string): void {
    this.conversationUnavailable.set(null);
    this.projectService.getProjectConversation(projectId).subscribe({
      next: (conversation) => {
        if (this.selectedProject()?.id !== projectId) return;
        this.conversationId.set(conversation.id);
        this.refreshConversationMessages(conversation.id);
      },
      error: () => {
        if (this.selectedProject()?.id !== projectId) return;
        this.conversationId.set(null);
        this.conversationMessages.set([]);
        this.conversationUnavailable.set(
          'The conversation for this project could not be opened.'
        );
      },
    });
  }

  private refreshConversationMessages(conversationId: string): void {
    this.projectService
      .getConversationMessages(conversationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (messages) => {
          if (this.conversationId() === conversationId)
            this.conversationMessages.set(messages);
        },
        error: () => {
          if (this.conversationId() !== conversationId) return;
          this.conversationId.set(null);
          this.conversationMessages.set([]);
          this.conversationUnavailable.set(
            'Project messages could not be loaded.'
          );
        },
      });
  }

  onSendMessage({ content, settle }: ChatMessageSubmission): void {
    const conversationId = this.conversationId();
    if (!conversationId || !content.trim()) {
      settle(false);
      return;
    }

    this.projectService
      .sendConversationMessage(conversationId, content)
      .subscribe({
        // Reloaded rather than appended locally, so what is on screen is what
        // the server actually kept.
        next: () => {
          settle(true);
          if (this.conversationId() !== conversationId) return;
          this.projectService
            .getConversationMessages(conversationId)
            .subscribe({
              next: (messages) => {
                if (this.conversationId() === conversationId)
                  this.conversationMessages.set(messages);
              },
              error: () => {
                if (this.conversationId() === conversationId) {
                  this.messageService.addMessage({
                    content:
                      'Message sent. Reopen the project to refresh the conversation.',
                    type: 'error',
                  });
                }
              },
            });
        },
        error: () => {
          settle(false);
          if (this.conversationId() === conversationId) {
            this.messageService.addMessage({
              content: 'The message could not be sent. Please try again.',
              type: 'error',
            });
          }
        },
      });
  }

  onInvite(email: string): void {
    const project = this.selectedProject();
    if (!project) return;

    this.inviting.set(true);
    this.inviteError.set(null);
    this.projectService.inviteToProject(project.id, email).subscribe({
      next: () => {
        this.inviting.set(false);
        this.loadCollaboration(project.id);
      },
      error: (failure) => {
        this.inviting.set(false);
        // Said rather than swallowed. The two that happen are inviting
        // somebody twice and inviting somebody already here, and a reader who
        // sees nothing assumes it worked.
        this.inviteError.set(
          failure?.error?.message ?? 'That invitation could not be sent.'
        );
      },
    });
  }

  onRevokeInvite(inviteId: string): void {
    const project = this.selectedProject();
    if (!project) return;
    this.projectService
      .revokeProjectInvite(inviteId)
      .subscribe({ next: () => this.loadCollaboration(project.id) });
  }

  readonly successorId = signal('');
  readonly transferringOwnership = signal(false);
  readonly successorOptions = computed(() => [
    { value: '', label: 'Choose a successor' },
    ...this.people()
      .filter((person) => !person.isOwner)
      .map((person) => ({
        value: person.profileId,
        label: person.name || 'Project member',
      })),
  ]);

  transferOwnership(): void {
    const project = this.selectedProject();
    const successorId = this.successorId();
    if (
      !project ||
      !successorId ||
      !this.viewerIsOwner() ||
      this.transferringOwnership()
    )
      return;
    this.transferringOwnership.set(true);
    this.projectService
      .transferProjectOwnership(project.id, successorId)
      .subscribe({
        next: ({ owner }) => {
          this.successorId.set('');
          this.transferringOwnership.set(false);
          this.projects.update((projects) =>
            projects.map((item) =>
              item.id === project.id ? { ...item, owner } : item
            )
          );
          if (this.selectedProject()?.id === project.id)
            this.refreshSelectedProject();
          this.messageService.addMessage({
            content: 'Project ownership transferred.',
            type: 'success',
          });
        },
        error: () => {
          this.transferringOwnership.set(false);
          this.messageService.addMessage({
            content:
              'Ownership could not be transferred. Reload the project and try again.',
            type: 'error',
          });
        },
      });
  }

  onRemovePerson(profileId: string): void {
    const project = this.selectedProject();
    if (!project) return;
    this.projectService
      .removeProjectMember(project.id, profileId)
      .subscribe({ next: () => this.loadCollaboration(project.id) });
  }

  onLeaveProject(): void {
    const project = this.selectedProject();
    if (!project) return;
    // The project goes away for them entirely, so the page reloads its list
    // rather than showing one they can no longer read.
    this.projectService
      .leaveProject(project.id)
      .subscribe({ next: () => window.location.reload() });
  }

  ngOnInit() {
    // Who the reader is, so the panel can tell an owner from a member without
    // asking the server a second time.
    this.viewerProfileId.set(this.projectService.currentProfileId());

    console.log('ProjectsComponent initialized');
    this.destroyRef.onDestroy(
      this.socketChat.onMessage(({ conversationId }) => {
        if (this.conversationId() === conversationId)
          this.refreshConversationMessages(conversationId);
      })
    );
    this.destroyRef.onDestroy(() => this.assistantContext.clear());
    this.route?.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.requestedProjectId.set(params.get('project'));
        this.requestedTaskId.set(params.get('task'));
        this.restoreProjectSelection();
      });
    this.loadProjects();
    const theme = this.themeService.getTheme();
    this.filterColor =
      theme === 'dark' ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.4)';
  }

  loadProjects() {
    this.projectsLoading.set(true);
    this.projectLoadError.set(false);
    this.projectService.getProjects().subscribe({
      next: (projects) => {
        this.projects.set(projects);
        this.projectsLoading.set(false);
        this.restoreProjectSelection();
      },
      error: (error) => {
        this.projectsLoading.set(false);
        this.projectLoadError.set(true);
        console.error('Error loading projects:', error);
        this.messageService.addMessage({
          content:
            'Error loading projects: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  private loadProject(projectId: string) {
    if (!projectId) return;
    this.projectService.getProjectById(projectId).subscribe({
      next: (project) => {
        if (this.selectedProject()?.id === projectId)
          this.chooseProject(project);
        // Also update in the projects list
        this.projects.update((projects) =>
          projects.map((p) => (p.id === projectId ? project : p))
        );
      },
      error: (error) => {
        console.error('Error loading project:', error);
        this.messageService.addMessage({
          content:
            'Error loading project: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onProjectSelected(projectId: string) {
    const project = this.projects().find((p) => p.id === projectId);
    if (project) {
      this.chooseProject(project);
      if (this.route) {
        void this.router?.navigate(['/projects'], {
          relativeTo: this.route,
          queryParams: { project: project.id, task: null },
          queryParamsHandling: 'merge',
        });
      }
    }
  }

  onCreateProject() {
    console.log('Create project clicked');
    this.showCreateModal.set(true);
  }

  onEditProject(project: Project) {
    console.log('Edit project clicked');
    this.selectedProject.set(project);
    this.loadCollaboration(project.id);
    this.showEditModal.set(true);
  }

  onDeleteProject() {
    console.log('Delete project clicked');
    if (this.selectedProject()) {
      this.showDeleteModal.set(true);
    }
  }

  cancelDeleteProject(): void {
    this.showDeleteModal.set(false);
  }

  confirmDeleteProject(): void {
    const project = this.selectedProject();
    if (!project) return;

    this.projectService.deleteProject(project.id).subscribe({
      next: () => {
        const remainingProjects = this.projects().filter(
          (currentProject) => currentProject.id !== project.id
        );
        this.projects.set(remainingProjects);
        if (this.selectedProject()?.id === project.id) {
          if (remainingProjects[0]) {
            this.onProjectSelected(remainingProjects[0].id);
          } else {
            this.chooseProject(null);
            if (this.route) {
              void this.router?.navigate(['/projects'], {
                relativeTo: this.route,
                queryParams: { project: null, task: null },
                queryParamsHandling: 'merge',
              });
            }
          }
        }
        this.showDeleteModal.set(false);
        this.messageService.addMessage({
          content: 'Project deleted successfully',
          type: 'success',
        });
      },
      error: (error) => {
        console.error('Error deleting project:', error);
        this.messageService.addMessage({
          content:
            'Error deleting project: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  private updateKnownTask(
    taskId: string,
    update: (tasks: Task[]) => Task[]
  ): void {
    const apply = (project: Project) =>
      project.tasks.some((task) => task.id === taskId)
        ? { ...project, tasks: update(project.tasks) }
        : project;
    this.projects.update((projects) => projects.map(apply));
    this.selectedProject.update((project) =>
      project ? apply(project) : project
    );
  }

  onDeleteTask(taskId: string) {
    this.taskService.deleteTask(taskId).subscribe({
      next: () => {
        this.updateKnownTask(taskId, (tasks) =>
          tasks.filter(({ id }) => id !== taskId)
        );
        this.messageService.addMessage({
          content: 'Task deleted successfully',
          type: 'success',
        });
      },
      error: (error) => {
        console.error('Error deleting task:', error);
        this.messageService.addMessage({
          content: 'Error deleting task: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onCreateTask(task: CreateTask) {
    const currentProject = this.selectedProject();
    if (!currentProject) {
      console.error('No project selected for task creation');
      return;
    }
    task.projectId = currentProject.id;
    this.taskService.createTask(task).subscribe({
      next: (createdTask) => {
        const addTask = (project: Project) =>
          project.id === currentProject.id
            ? { ...project, tasks: [...project.tasks, createdTask] }
            : project;
        this.projects.update((projects) => projects.map(addTask));
        this.selectedProject.update((project) =>
          project ? addTask(project) : project
        );
        this.messageService.addMessage({
          content: 'Task created successfully',
          type: 'success',
        });
      },
      error: (error) => {
        console.error('Error creating task:', error);
        this.messageService.addMessage({
          content: 'Error creating task: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onEditTask(task: UpdateTask) {
    this.taskService.updateTask(task).subscribe({
      next: (updatedTask) => {
        this.messageService.addMessage({
          content: 'Task updated successfully',
          type: 'success',
        });
        this.updateKnownTask(updatedTask.id, (tasks) =>
          tasks.map((task) => (task.id === updatedTask.id ? updatedTask : task))
        );
      },
      error: (error) => {
        console.error('Error updating task:', error);
        this.messageService.addMessage({
          content: 'Task changes could not be saved. Try again.',
          type: 'error',
        });
        this.messageService.addMessage({
          content: 'Error updating task: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onTaskDateChanged(event: { taskId: string; dueDate: Date }): void {
    const projectId = this.selectedProject()?.id;
    this.taskService
      .updateTask({ id: event.taskId, dueDate: event.dueDate })
      .subscribe({
        next: (updatedTask) => {
          this.updateKnownTask(updatedTask.id, (tasks) =>
            tasks.map((task) =>
              task.id === updatedTask.id ? updatedTask : task
            )
          );
          this.messageService.addMessage({
            content: 'Task due date updated successfully',
            type: 'success',
          });
        },
        error: () => {
          if (projectId) this.loadProject(projectId);
          this.messageService.addMessage({
            content:
              'Unable to update the task due date. The calendar was reset.',
            type: 'error',
          });
        },
      });
  }

  onCreateRisk(risk: CreateRisk) {
    const currentProject = this.selectedProject();
    if (!currentProject) {
      console.error('No project selected for risk creation');
      return;
    }
    risk.projectId = currentProject.id;
    this.riskService.createRisk(risk).subscribe({
      next: (createdRisk) => {
        this.messageService.addMessage({
          content: 'Risk created successfully',
          type: 'success',
        });
        currentProject.risks = [...(currentProject.risks || []), createdRisk];
        this.selectedProject.set(currentProject);
      },
      error: (error) => {
        console.error('Error creating risk:', error);
        this.messageService.addMessage({
          content: 'Error creating risk: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onEditRisk(risk: Risk) {
    this.riskService.updateRisk(risk.id, risk).subscribe({
      next: (updatedRisk) => {
        this.messageService.addMessage({
          content: 'Risk updated successfully',
          type: 'success',
        });
        this.selectedProject.update((project) => {
          if (!project) return project;
          return {
            ...project,
            risks: project.risks.map((r) =>
              r.id === updatedRisk.id ? updatedRisk : r
            ),
          };
        });
      },
      error: (error) => {
        this.messageService.addMessage({
          content: 'Error updating risk: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
        console.error('Error updating risk:', error);
      },
    });
  }

  onDeleteRisk(riskId: string) {
    this.riskService.deleteRisk(riskId).subscribe({
      next: () => {
        this.messageService.addMessage({
          content: 'Risk deleted successfully',
          type: 'success',
        });
        console.log('Risk deleted successfully');
        this.selectedProject.update((project) => {
          if (!project) return project;
          return {
            ...project,
            risks: project.risks.filter((r) => r.id !== riskId),
          };
        });
      },
      error: (error) => {
        console.error('Error deleting risk:', error);
        this.messageService.addMessage({
          content: 'Error deleting risk: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onProjectCreated(project: CreateProject) {
    const newProject: CreateProject = project;
    this.projectService.createProject(newProject).subscribe({
      next: (createdProject) => {
        this.messageService.addMessage({
          content: 'New project created successfully',
          type: 'success',
        });
        this.projects.update((currentProjects) => [
          ...currentProjects,
          {
            ...createdProject,
            tasks: createdProject.tasks ?? [],
            risks: createdProject.risks ?? [],
            changes: createdProject.changes ?? [],
            journalEntries: createdProject.journalEntries ?? [],
          },
        ]);
        this.onProjectSelected(createdProject.id);
        this.showCreateModal.set(false);
      },
      error: (error) => {
        console.error('Error creating project:', error);
        this.messageService.addMessage({
          content:
            'Error creating project: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
        this.showCreateModal.set(false);
      },
    });
  }

  onProjectUpdated(project: CreateProject) {
    const updatedProject: Project = {
      ...this.selectedProject(),
      ...project,
    } as Project;
    const updateRequest = {
      id: updatedProject.id,
      name: updatedProject.name,
      description: updatedProject.description,
      startDate: updatedProject.startDate,
      ...(updatedProject.endDate !== undefined
        ? { endDate: updatedProject.endDate }
        : {}),
      status: updatedProject.status,
    };

    this.projectService.updateProject(updateRequest as Project).subscribe({
      next: (systemUpdatedProject) => {
        this.messageService.addMessage({
          content: 'Project updated successfully',
          type: 'success',
        });
        this.projects.update((currentProjects) =>
          currentProjects.map((p) =>
            p.id === systemUpdatedProject.id
              ? { ...p, ...systemUpdatedProject }
              : p
          )
        );
        this.selectedProject.update((selectedProject) =>
          selectedProject?.id === systemUpdatedProject.id
            ? { ...selectedProject, ...systemUpdatedProject }
            : selectedProject
        );
        this.showEditModal.set(false);
      },
      error: (error) => {
        console.error('Error updating project:', error);
        this.messageService.addMessage({
          content:
            'Error updating project: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onCreateChange(change: CreateChange) {
    const currentProject = this.selectedProject();
    if (!currentProject) {
      console.error('No project selected for change creation');
      return;
    }
    change.projectId = currentProject.id;
    this.changeService.createChange(change).subscribe({
      next: (createdChange) => {
        this.messageService.addMessage({
          content: 'Change created successfully',
          type: 'success',
        });
        currentProject.changes = [
          ...(currentProject.changes || []),
          createdChange,
        ];
        this.selectedProject.set(currentProject);
      },
      error: (error) => {
        console.error('Error creating change:', error);
        this.messageService.addMessage({
          content:
            'Error creating change: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onEditChange(change: Change) {
    this.changeService.updateChange(change).subscribe({
      next: (updatedChange) => {
        this.messageService.addMessage({
          content: 'Change updated successfully',
          type: 'success',
        });
        this.selectedProject.update((project) => {
          if (!project) return project;
          return {
            ...project,
            changes: project.changes.map((c) =>
              c.id === updatedChange.id ? updatedChange : c
            ),
          };
        });
      },
      error: (error) => {
        console.error('Error updating change:', error);
        this.messageService.addMessage({
          content:
            'Error updating change: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onDeleteChange(changeId: string) {
    this.changeService.deleteChange(changeId).subscribe({
      next: () => {
        console.log('Change deleted successfully');
        this.messageService.addMessage({
          content: 'Change deleted successfully',
          type: 'success',
        });
        this.selectedProject.update((project) => {
          if (!project) return project;
          return {
            ...project,
            changes: project.changes.filter((c) => c.id !== changeId),
          };
        });
      },
      error: (error) => {
        console.error('Error deleting change:', error);
        this.messageService.addMessage({
          content:
            'Error deleting change: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onCreateJournalEntry(entry: CreateProjectJournal) {
    const currentProject = this.selectedProject();
    if (!currentProject) {
      console.error('No project selected for journal entry creation');
      return;
    }
    entry.projectId = currentProject.id;
    entry.profileId = currentProject.owner;
    this.journalService.createJournalEntry(entry).subscribe({
      next: (createdEntry) => {
        this.messageService.addMessage({
          content: 'Journal entry created successfully',
          type: 'success',
        });
        currentProject.journalEntries = [
          ...(currentProject.journalEntries || []),
          createdEntry,
        ];
        this.selectedProject.set(currentProject);
      },
      error: (error) => {
        console.error('Error creating journal entry:', error);
        this.messageService.addMessage({
          content:
            'Error creating journal entry: ' +
            (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onUpdateJournalEntry(entry: ProjectJournal) {
    this.journalService.updateJournalEntry(entry).subscribe({
      next: (updatedEntry) => {
        this.messageService.addMessage({
          content: 'Journal entry updated successfully',
          type: 'success',
        });
        this.selectedProject.update((project) => {
          if (!project) return project;
          return {
            ...project,
            journalEntries: project.journalEntries.map((e) =>
              e.id === updatedEntry.id ? updatedEntry : e
            ),
          };
        });
      },
      error: (error) => {
        console.error('Error updating journal entry:', error);
        this.messageService.addMessage({
          content:
            'Error updating journal entry: ' +
            (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onDeleteJournalEntry(entryId: string) {
    this.journalService.deleteJournalEntry(entryId).subscribe({
      next: () => {
        console.log('Journal entry deleted successfully');
        this.messageService.addMessage({
          content: 'Journal entry deleted successfully',
          type: 'success',
        });
        this.selectedProject.update((project) => {
          if (!project) return project;
          return {
            ...project,
            journalEntries: project.journalEntries.filter(
              (e) => e.id !== entryId
            ),
          };
        });
      },
      error: (error) => {
        console.error('Error deleting journal entry:', error);
        this.messageService.addMessage({
          content:
            'Error deleting journal entry: ' +
            (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onStartTimer(taskId: string) {
    if (this.timerBusyTaskId()) return;
    this.timerBusyTaskId.set(taskId);
    this.taskTimeEntryService.startTimer(taskId).subscribe({
      next: (timeEntry) => {
        this.timerBusyTaskId.set(null);
        this.refreshTimeEntries();
        this.messageService.addMessage({
          content: 'Timer started successfully',
          type: 'success',
        });
        // Fetch the updated task to get all time entries
        this.taskService.getTaskById(taskId).subscribe({
          next: (updatedTask) => {
            // Update the task in the current project without reloading everything
            this.selectedProject.update((project) => {
              if (!project) return project;
              return {
                ...project,
                tasks: project.tasks.map((t) =>
                  t.id === taskId ? updatedTask : t
                ),
              };
            });
          },
          error: (error) => {
            console.error('Error fetching updated task:', error);
            // Fallback to reloading the project
            this.loadProject(this.selectedProject()?.id || '');
          },
        });
      },
      error: (error) => {
        this.timerBusyTaskId.set(null);
        this.messageService.addMessage({
          content:
            'Error starting timer: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }

  onStopTimer(timeEntryId: string) {
    if (this.timerBusyTaskId()) return;
    const owning = this.timeEntries().find((one) => one.id === timeEntryId);
    this.timerBusyTaskId.set(owning?.task?.id ?? owning?.taskId ?? null);
    this.taskTimeEntryService.stopTimer(timeEntryId).subscribe({
      next: (timeEntry) => {
        this.timerBusyTaskId.set(null);
        this.refreshTimeEntries();
        this.messageService.addMessage({
          content: 'Timer stopped successfully',
          type: 'success',
        });
        // Get the task ID from the time entry (use taskId if task relation not populated)
        const taskIdToUpdate = timeEntry.task?.id || timeEntry.taskId;
        if (taskIdToUpdate) {
          this.taskService.getTaskById(taskIdToUpdate).subscribe({
            next: (updatedTask) => {
              // Update the task in the current project without reloading everything
              this.selectedProject.update((project) => {
                if (!project) return project;
                return {
                  ...project,
                  tasks: project.tasks.map((t) =>
                    t.id === taskIdToUpdate ? updatedTask : t
                  ),
                };
              });
            },
            error: (error) => {
              console.error('Error fetching updated task:', error);
              // Fallback to reloading the project
              this.loadProject(this.selectedProject()?.id || '');
            },
          });
        }
      },
      error: (error) => {
        this.timerBusyTaskId.set(null);
        console.error('Error stopping timer:', error);
        this.messageService.addMessage({
          content:
            'Error stopping timer: ' + (error.message || 'Unknown error'),
          type: 'error',
        });
      },
    });
  }
}
