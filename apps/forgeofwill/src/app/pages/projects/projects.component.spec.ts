import { SocketChatService } from '@optimistic-tanuki/chat-ui';
import { provideRouter } from '@angular/router';
import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NEVER, of, Subject, throwError } from 'rxjs';

import { ProjectsComponent } from './projects.component';
import { ProjectService } from '../../project/project.service';
import { TaskService } from '../../task/task.service';
import { RiskService } from '../../risk/risk.service';
import { ChangeService } from '../../change/change.service';
import { JournalService } from '../../journal/journal.service';
import { MessageService } from '@optimistic-tanuki/message-ui';
import { ProjectSelectorComponent } from '@optimistic-tanuki/project-ui';
import { TaskTimeEntryService } from '../../task-time-entry/task-time-entry.service';
import { TaskNoteService } from '../../task-note/task-note.service';
import { ThemeService } from '@optimistic-tanuki/theme-lib';
import {
  Project,
  Task,
  Risk,
  Change,
  ProjectJournal,
  CreateTask,
  CreateRisk,
  CreateChange,
  CreateProjectJournal,
  CreateProject,
} from '@optimistic-tanuki/ui-models';

describe('ProjectsComponent', () => {
  let component: ProjectsComponent;
  let fixture: ComponentFixture<ProjectsComponent>;
  let projectService: jest.Mocked<ProjectService>;
  let taskService: jest.Mocked<TaskService>;
  let riskService: jest.Mocked<RiskService>;
  let changeService: jest.Mocked<ChangeService>;
  let journalService: jest.Mocked<JournalService>;
  let messageService: jest.Mocked<MessageService>;
  let taskTimeEntryService: jest.Mocked<TaskTimeEntryService>;
  let themeService: jest.Mocked<ThemeService>;

  const mockProject: Project = {
    id: '1',
    name: 'Test Project',
    description: '',
    owner: 'owner1',
    createdBy: 'creator1',
    createdAt: new Date(),
    updatedAt: new Date(),
    members: [],
    startDate: new Date(),
    endDate: new Date(),
    status: 'IN_PROGRESS',
    tasks: [],
    risks: [],
    changes: [],
    journalEntries: [],
  };

  const mockTask: Task = {
    id: 'task1',
    title: 'Task 1',
    description: '',
    projectId: '1',
    status: 'TODO',
    priority: 'MEDIUM',
    createdBy: 'creator1',
    createdAt: new Date(),
    updatedAt: new Date(),
    assignee: 'assignee1',
    dueDate: new Date(),
  };
  const mockRisk: Risk = {
    id: 'risk1',
    description: 'Risk 1',
    projectId: '1',
    impact: 'LOW',
    likelihood: 'UNLIKELY',
    status: 'OPEN',
    riskOwner: 'owner1',
    createdBy: 'creator1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const mockChange: Change = {
    id: 'change1',
    changeDate: new Date(),
    projectId: '1',
    changeType: 'ADDITION',
    changeStatus: 'PENDING',
    changeDescription: '',
    requestor: '',
    resolution: 'PENDING',
    updatedAt: new Date(),
  };
  const mockJournal: ProjectJournal = {
    id: 'journal1',
    content: 'Journal 1',
    projectId: '1',
    profileId: 'profile1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const projectServiceMock = {
      getProjects: jest.fn().mockReturnValue(of([mockProject])),
      // Who is on the project and what invitations are outstanding. The panel
      // asks for both whenever a project is chosen, and asks for invitations
      // even as a member, where the server refuses and an empty list is the
      // right answer rather than an error.
      getProjectPeople: jest.fn().mockReturnValue(of([])),
      getProjectInvites: jest.fn().mockReturnValue(of([])),
      inviteToProject: jest.fn().mockReturnValue(of({})),
      revokeProjectInvite: jest.fn().mockReturnValue(of({})),
      removeProjectMember: jest.fn().mockReturnValue(of({})),
      leaveProject: jest.fn().mockReturnValue(of({})),
      currentProfileId: jest.fn().mockReturnValue('me'),
      getProjectConversation: jest
        .fn()
        .mockReturnValue(of({ id: 'c1', participants: [] })),
      getConversationMessages: jest.fn().mockReturnValue(of([])),
      sendConversationMessage: jest.fn().mockReturnValue(of({})),
      createProject: jest.fn().mockReturnValue(of(mockProject)),
      updateProject: jest.fn().mockReturnValue(of(mockProject)),
      getProjectById: jest.fn().mockReturnValue(of(mockProject)),
      deleteProject: jest.fn().mockReturnValue(of(undefined)),
      getProjectSummary: jest.fn().mockReturnValue(
        of({
          summary: {
            headline: 'Behind on the crane',
            concerns: [
              { about: 'unassigned', why: 'nobody on it', evidenceId: '1' },
            ],
          },
          model: 'test-model',
          discarded: 0,
        })
      ),
      // Selecting a project reads its pending proposals and its recorded time
      // as well as the project itself. A mock that does not know about a call
      // the component makes fails every test that selects anything.
      getAiChanges: jest.fn().mockReturnValue(of([])),
      reviewAiChange: jest.fn().mockReturnValue(of({})),
      requestAiProposals: jest.fn().mockReturnValue(of({ changes: [] })),
      instructAssistant: jest
        .fn()
        .mockReturnValue(of({ said: '', used: [], awaitingApproval: false })),
      getProjectAnalytics: jest
        .fn()
        .mockReturnValue(of({ project: null, tags: [] })),
    };
    const taskServiceMock = {
      createTask: jest.fn().mockReturnValue(of(mockTask)),
      updateTask: jest.fn().mockReturnValue(of(mockTask)),
      deleteTask: jest.fn().mockReturnValue(of(undefined)),
      getTaskById: jest.fn().mockReturnValue(of(mockTask)),
    };
    const riskServiceMock = {
      createRisk: jest.fn().mockReturnValue(of(mockRisk)),
      updateRisk: jest.fn().mockReturnValue(of(mockRisk)),
      deleteRisk: jest.fn().mockReturnValue(of(undefined)),
    };
    const changeServiceMock = {
      createChange: jest.fn().mockReturnValue(of(mockChange)),
      updateChange: jest.fn().mockReturnValue(of(mockChange)),
      deleteChange: jest.fn().mockReturnValue(of(undefined)),
    };
    const journalServiceMock = {
      createJournalEntry: jest.fn().mockReturnValue(of(mockJournal)),
      updateJournalEntry: jest.fn().mockReturnValue(of(mockJournal)),
      deleteJournalEntry: jest.fn().mockReturnValue(of(undefined)),
    };
    const messageServiceMock = { addMessage: jest.fn() };
    const taskNoteServiceMock = {
      getTaskNotesForProject: jest.fn().mockReturnValue(of([])),
      createTaskNote: jest.fn().mockReturnValue(of({ id: 'note1' })),
    };
    const taskTimeEntryServiceMock = {
      startTimer: jest
        .fn()
        .mockReturnValue(of({ id: 'time1', taskId: 'task1' })),
      stopTimer: jest
        .fn()
        .mockReturnValue(of({ id: 'time1', taskId: 'task1' })),
      getTaskTimeEntriesForProject: jest.fn().mockReturnValue(of([])),
    };
    const themeServiceMock = {
      getTheme: jest.fn().mockReturnValue('light'),
      themeColors$: of({
        background: '#fff',
        foreground: '#000',
        accent: '#00f',
      }),
      getCurrentPersonality: jest.fn().mockReturnValue(undefined),
      personality$: of(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        {
          provide: SocketChatService,
          useValue: { onMessage: () => () => undefined },
        },
        provideRouter([{ path: 'projects', component: ProjectsComponent }]),
        { provide: ProjectService, useValue: projectServiceMock },
        { provide: TaskService, useValue: taskServiceMock },
        { provide: RiskService, useValue: riskServiceMock },
        { provide: ChangeService, useValue: changeServiceMock },
        { provide: JournalService, useValue: journalServiceMock },
        { provide: MessageService, useValue: messageServiceMock },
        { provide: TaskTimeEntryService, useValue: taskTimeEntryServiceMock },
        { provide: TaskNoteService, useValue: taskNoteServiceMock },
        { provide: ThemeService, useValue: themeServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectsComponent);
    component = fixture.componentInstance;
    projectService = TestBed.inject(
      ProjectService
    ) as jest.Mocked<ProjectService>;
    taskService = TestBed.inject(TaskService) as jest.Mocked<TaskService>;
    riskService = TestBed.inject(RiskService) as jest.Mocked<RiskService>;
    changeService = TestBed.inject(ChangeService) as jest.Mocked<ChangeService>;
    journalService = TestBed.inject(
      JournalService
    ) as jest.Mocked<JournalService>;
    messageService = TestBed.inject(
      MessageService
    ) as jest.Mocked<MessageService>;
    taskTimeEntryService = TestBed.inject(
      TaskTimeEntryService
    ) as jest.Mocked<TaskTimeEntryService>;
    themeService = TestBed.inject(ThemeService) as jest.Mocked<ThemeService>;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  /**
   * This tile once claimed to be an "AI Project Summary" written by "your AI
   * Project Manager" and was static markup saying neither. It was replaced
   * with honest static text, and this test was added so the claim could not
   * come back.
   *
   * The static text has since been replaced again, this time by a component
   * that really does read the project: open tasks, overdue ones, unresolved
   * risks, pending changes. So the sentence it used to assert is gone on
   * purpose, and asserting it again would only pin wording. What the test is
   * actually for survives untouched below. Nothing may claim to be AI here,
   * because nothing here is.
   */
  it('summarises the project without attributing any of it to AI', () => {
    component.selectedProject.set(mockProject);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('AI Project Summary');
    expect(compiled.textContent).not.toContain('AI Project Manager');
    // Real content, so an empty tile cannot pass this by saying nothing.
    expect(compiled.textContent).toContain('Project health');
    expect(compiled.querySelector('lib-project-summary')).toBeTruthy();
  });

  it('should load projects on init', fakeAsync(() => {
    component.ngOnInit();
    tick();
    expect(projectService.getProjects).toHaveBeenCalled();
    expect(component.projects().length).toBe(1);
    expect(component.selectedProject()).toEqual(mockProject);
  }));

  it('should handle project loading error', fakeAsync(() => {
    projectService.getProjects.mockReturnValue(
      throwError(() => new Error('Failed'))
    );
    (component as any).loadProjects();
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('waits for message persistence and lets the shared composer retain a failed draft', () => {
    const pending = new Subject<never>();
    const settle = jest.fn();
    component.conversationId.set('garden-conversation');
    projectService.sendConversationMessage.mockReturnValueOnce(pending);
    component.onSendMessage({ content: 'I can review the sketch.', settle });

    expect(settle).not.toHaveBeenCalled();
    pending.error(new Error('Connection lost'));
    expect(settle).toHaveBeenCalledWith(false);
  });

  it('should handle project selection', () => {
    const newProject = { ...mockProject, id: '2' };
    component.projects.set([mockProject, newProject]);
    component.onProjectSelected('2');
    expect(component.selectedProject()).toEqual(newProject);
  });

  it('should handle setTaskViewMode', () => {
    component.setTaskViewMode('calendar');
    expect(component.taskViewMode()).toBe('calendar');
  });

  it('should open modals', () => {
    component.onCreateProject();
    expect(component.showCreateModal()).toBe(true);
    component.onEditProject(mockProject);
    expect(component.showEditModal()).toBe(true);
    component.onDeleteProject();
    expect(component.showDeleteModal()).toBe(true);
  });

  it('opens the edit UI for the project emitted by the selector', () => {
    const selector = fixture.debugElement.query(
      By.directive(ProjectSelectorComponent)
    ).componentInstance as ProjectSelectorComponent;

    selector.editProject.emit(mockProject);
    fixture.detectChanges();

    expect(component.selectedProject()).toEqual(mockProject);
    expect(component.showEditModal()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Edit Project');
  });

  it('offers project deletion only to the owner', () => {
    component.selectedProject.set(mockProject);
    const selector = fixture.nativeElement.querySelector(
      'lib-project-selector'
    );
    fixture.detectChanges();
    expect(selector.textContent).not.toContain('Delete');
    component.people.set([
      { profileId: component.viewerProfileId(), isOwner: true },
    ]);
    fixture.detectChanges();
    expect(selector.textContent).toContain('Delete');
  });

  it('renders a confirmation before deleting the selected project', () => {
    component.selectedProject.set(mockProject);
    component.onDeleteProject();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Delete Project?');
  });

  it('deletes only after confirmation and selects the next remaining project', fakeAsync(() => {
    const remainingProject = { ...mockProject, id: '2', name: 'Remaining' };
    component.projects.set([mockProject, remainingProject]);
    component.selectedProject.set(mockProject);
    component.onDeleteProject();

    const confirmDelete = (
      component as unknown as { confirmDeleteProject?: () => void }
    ).confirmDeleteProject;
    expect(confirmDelete).toEqual(expect.any(Function));

    confirmDelete?.call(component);
    tick();

    expect(projectService.deleteProject).toHaveBeenCalledWith(mockProject.id);
    expect(component.projects()).toEqual([remainingProject]);
    expect(component.selectedProject()).toEqual(remainingProject);
    expect(component.showDeleteModal()).toBe(false);
  }));

  it('should handle project creation', fakeAsync(() => {
    const createProjectDto: CreateProject = {
      name: 'New',
      description: '',
      owner: '',
      createdBy: '',
      members: [],
      status: 'IN_PROGRESS',
      startDate: new Date(),
    };
    component.onProjectCreated(createProjectDto);
    tick();
    expect(projectService.createProject).toHaveBeenCalled();
    expect(component.showCreateModal()).toBe(false);
    expect(component.projects()).toContainEqual(mockProject);
  }));

  it('should handle project update', fakeAsync(() => {
    const refreshedProject = { id: mockProject.id, name: 'Updated' } as Project;
    projectService.updateProject.mockReturnValue(of(refreshedProject));
    component.selectedProject.set(mockProject);
    component.onProjectUpdated({ name: 'Updated' } as any);
    tick();
    expect(projectService.updateProject).toHaveBeenCalledWith({
      id: mockProject.id,
      name: 'Updated',
      description: mockProject.description,
      startDate: mockProject.startDate,
      endDate: mockProject.endDate,
      status: mockProject.status,
    });
    expect(component.showEditModal()).toBe(false);
    expect(component.selectedProject()).toEqual({
      ...mockProject,
      ...refreshedProject,
    });
  }));

  it('keeps a newly selected project visible when an earlier edit response arrives', () => {
    const projectA = mockProject;
    const projectB = { ...mockProject, id: '2', name: 'Project B' };
    const refreshedProjectA = { id: projectA.id, name: 'Updated A' } as Project;
    const updateResponse = new Subject<Project>();
    projectService.updateProject.mockReturnValue(updateResponse);
    component.projects.set([projectA, projectB]);
    component.selectedProject.set(projectA);

    component.onProjectUpdated({ name: 'Updated A' } as any);
    component.onProjectSelected(projectB.id);
    updateResponse.next(refreshedProjectA);

    expect(component.projects()).toEqual([
      { ...projectA, ...refreshedProjectA },
      projectB,
    ]);
    expect(component.selectedProject()).toEqual(projectB);
  });

  it('discards pending project reads and suggestions when the selection changes', () => {
    const projectB = { ...mockProject, id: '2', name: 'Project B' };
    const notes = new Subject<any[]>();
    const timeEntries = new Subject<any[]>();
    const analytics = new Subject<any>();
    const proposals = new Subject<any[]>();
    const suggestions = new Subject<any>();
    const narrative = new Subject<any>();
    const noteService = TestBed.inject(TaskNoteService);
    jest.mocked(noteService.getTaskNotesForProject).mockReturnValueOnce(notes);
    taskTimeEntryService.getTaskTimeEntriesForProject.mockReturnValueOnce(
      timeEntries
    );
    projectService.getProjectAnalytics.mockReturnValueOnce(analytics);
    projectService.getAiChanges.mockReturnValueOnce(proposals);
    projectService.requestAiProposals.mockReturnValueOnce(suggestions);
    projectService.getProjectSummary.mockReturnValueOnce(narrative);
    component.projects.set([mockProject, projectB]);
    component.onProjectSelected(mockProject.id);
    component.onSuggestionsRequested();
    component.onNarrativeRequested();

    component.onProjectSelected(projectB.id);
    notes.next([{ id: 'old-note' }]);
    timeEntries.next([{ id: 'old-timer' }]);
    analytics.next({ project: { name: 'Old analytics' }, tags: [] });
    proposals.next([{ id: 'old-proposal' }]);
    suggestions.next({ changes: [{ id: 'old-suggestion' }] });
    narrative.next({ summary: { headline: 'Old summary' } });

    expect(component.selectedProject()?.id).toBe(projectB.id);
    expect(component.taskNotes()).toEqual([]);
    expect(component.timeEntries()).toEqual([]);
    expect(component.aiChanges()).toEqual([]);
    expect(component.narrative()).toBeNull();
    expect(component.askingForSuggestions()).toBe(false);
    expect(component.narrativeLoading()).toBe(false);
  });

  it('should handle creating a task', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    component.onCreateTask({ title: 'New' } as any);
    tick();
    expect(taskService.createTask).toHaveBeenCalled();
    expect(component.selectedProject()?.tasks).toContainEqual(mockTask);
  }));

  it('should handle creating a risk', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    component.onCreateRisk({ description: 'New' } as any);
    tick();
    expect(riskService.createRisk).toHaveBeenCalled();
    expect(component.selectedProject()?.risks).toContainEqual(mockRisk);
  }));

  it('should handle editing a risk', fakeAsync(() => {
    component.selectedProject.set({ ...mockProject, risks: [mockRisk] });
    const updatedRisk = { ...mockRisk, description: 'Updated' };
    riskService.updateRisk.mockReturnValue(of(updatedRisk));
    component.onEditRisk(updatedRisk);
    tick();
    expect(riskService.updateRisk).toHaveBeenCalled();
    expect(component.selectedProject()?.risks).toContainEqual(updatedRisk);
  }));

  it('should handle creating a change', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    component.onCreateChange({ changeDescription: 'New' } as any);
    tick();
    expect(changeService.createChange).toHaveBeenCalled();
    expect(component.selectedProject()?.changes).toContainEqual(mockChange);
  }));

  it('should handle editing a change', fakeAsync(() => {
    component.selectedProject.set({ ...mockProject, changes: [mockChange] });
    const updatedChange = { ...mockChange, changeDescription: 'Updated' };
    changeService.updateChange.mockReturnValue(of(updatedChange));
    component.onEditChange(updatedChange);
    tick();
    expect(changeService.updateChange).toHaveBeenCalled();
    expect(component.selectedProject()?.changes).toContainEqual(updatedChange);
  }));

  it('should handle deleting a change', fakeAsync(() => {
    component.selectedProject.set({ ...mockProject, changes: [mockChange] });
    component.onDeleteChange('change1');
    tick();
    expect(changeService.deleteChange).toHaveBeenCalled();
    expect(component.selectedProject()?.changes.length).toBe(0);
  }));

  it('should handle creating a journal entry', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    component.onCreateJournalEntry({ content: 'New' } as any);
    tick();
    expect(journalService.createJournalEntry).toHaveBeenCalled();
    expect(component.selectedProject()?.journalEntries).toContainEqual(
      mockJournal
    );
  }));

  it('should handle updating a journal entry', fakeAsync(() => {
    component.selectedProject.set({
      ...mockProject,
      journalEntries: [mockJournal],
    });
    const updatedJournal = { ...mockJournal, content: 'Updated' };
    journalService.updateJournalEntry.mockReturnValue(of(updatedJournal));
    component.onUpdateJournalEntry(updatedJournal);
    tick();
    expect(journalService.updateJournalEntry).toHaveBeenCalled();
    expect(component.selectedProject()?.journalEntries).toContainEqual(
      updatedJournal
    );
  }));

  it('should handle deleting a journal entry', fakeAsync(() => {
    component.selectedProject.set({
      ...mockProject,
      journalEntries: [mockJournal],
    });
    component.onDeleteJournalEntry('journal1');
    tick();
    expect(journalService.deleteJournalEntry).toHaveBeenCalled();
    expect(component.selectedProject()?.journalEntries.length).toBe(0);
  }));

  it('should handle showDetails and hideDetails', () => {
    component.projects.set([mockProject]);
    component.selectedProject.set(mockProject);
    component.showDetails('risks');
    expect(component.detailsShown()).toBe(true);
    expect(component.shownDetails()).toBe('risks');
    component.hideDetails();
    expect(component.detailsShown()).toBe(false);
  });

  it('should calculate counts', () => {
    component.selectedProject.set({
      ...mockProject,
      tasks: [mockTask],
      risks: [mockRisk],
      changes: [mockChange],
    });
    expect(component.taskCount()).toBe(1);
    expect(component.riskCount()).toBe(1);
    expect(component.changeCount()).toBe(1);
  });

  it('should handle task creation error', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    taskService.createTask.mockReturnValue(throwError(() => new Error('Fail')));
    component.onCreateTask({} as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle editing a task', fakeAsync(() => {
    component.selectedProject.set({ ...mockProject, tasks: [mockTask] });
    component.onEditTask({ id: mockTask.id, title: 'Updated' } as any);
    tick();
    expect(taskService.updateTask).toHaveBeenCalled();
  }));

  it('should handle task edit error', fakeAsync(() => {
    taskService.updateTask.mockReturnValue(throwError(() => new Error('Fail')));
    component.onEditTask({ id: '1' } as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('keeps a changed due date after switching to the project again', () => {
    const source = { ...mockProject, tasks: [mockTask] };
    const another = { ...mockProject, id: 'another-project', tasks: [] };
    component.projects.set([source, another]);
    component.selectedProject.set(source);
    const dueDate = new Date('2030-05-05');
    const update = new Subject<Task>();
    taskService.updateTask.mockReturnValueOnce(update);

    component.onTaskDateChanged({ taskId: mockTask.id, dueDate });
    component.onProjectSelected(another.id);
    update.next({ ...mockTask, dueDate });

    expect(component.selectedProject()).toEqual(another);
    expect(component.projects()[0].tasks[0].dueDate).toEqual(dueDate);
  });

  it('should handle deleting a task', fakeAsync(() => {
    component.selectedProject.set({ ...mockProject, tasks: [mockTask] });
    component.projects.set([component.selectedProject()!]);
    component.onDeleteTask(mockTask.id);
    tick();
    expect(taskService.deleteTask).toHaveBeenCalledWith(mockTask.id);
    expect(component.selectedProject()?.tasks.length).toBe(0);
    expect(component.projects()[0].tasks).toEqual([]);
  }));

  it('should handle task deletion error', fakeAsync(() => {
    taskService.deleteTask.mockReturnValue(throwError(() => new Error('Fail')));
    component.onDeleteTask('1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle startTimer', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    component.onStartTimer('task1');
    tick();
    expect(taskTimeEntryService.startTimer).toHaveBeenCalledWith('task1');
    expect(taskService.getTaskById).toHaveBeenCalledWith('task1');
  }));

  it('should handle startTimer error', fakeAsync(() => {
    taskTimeEntryService.startTimer.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onStartTimer('task1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle stopTimer', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    const mockTimeEntry = {
      id: 'time1',
      taskId: 'task1',
      task: { id: 'task1' },
    };
    taskTimeEntryService.stopTimer.mockReturnValue(of(mockTimeEntry as any));
    component.onStopTimer('time1');
    tick();
    expect(taskTimeEntryService.stopTimer).toHaveBeenCalledWith('time1');
    expect(taskService.getTaskById).toHaveBeenCalledWith('task1');
  }));

  it('should handle stopTimer error', fakeAsync(() => {
    taskTimeEntryService.stopTimer.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onStopTimer('time1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle journal entry creation error', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    journalService.createJournalEntry.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onCreateJournalEntry({} as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle journal entry update error', fakeAsync(() => {
    journalService.updateJournalEntry.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onUpdateJournalEntry({ id: '1' } as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle journal entry deletion error', fakeAsync(() => {
    journalService.deleteJournalEntry.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onDeleteJournalEntry('1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle risk creation error', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    riskService.createRisk.mockReturnValue(throwError(() => new Error('Fail')));
    component.onCreateRisk({} as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle risk update error', fakeAsync(() => {
    riskService.updateRisk.mockReturnValue(throwError(() => new Error('Fail')));
    component.onEditRisk({ id: '1' } as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle risk deletion error', fakeAsync(() => {
    riskService.deleteRisk.mockReturnValue(throwError(() => new Error('Fail')));
    component.onDeleteRisk('1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle change creation error', fakeAsync(() => {
    component.selectedProject.set(mockProject);
    changeService.createChange.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onCreateChange({} as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle change update error', fakeAsync(() => {
    changeService.updateChange.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onEditChange({ id: '1' } as any);
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle change deletion error', fakeAsync(() => {
    changeService.deleteChange.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    component.onDeleteChange('1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  it('should handle loadProject', fakeAsync(() => {
    (component as any).loadProject('1');
    tick();
    expect(projectService.getProjectById).toHaveBeenCalledWith('1');
    expect(component.selectedProject()).toEqual(mockProject);
  }));

  it('should handle loadProject error', fakeAsync(() => {
    projectService.getProjectById.mockReturnValue(
      throwError(() => new Error('Fail'))
    );
    (component as any).loadProject('1');
    tick();
    expect(messageService.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  }));

  /**
   * The model read is opt-in and must never outlive the project it describes.
   */
  describe('the model read of a project', () => {
    it('asks for nothing until the reader asks', () => {
      expect(projectService.getProjectSummary).not.toHaveBeenCalled();
      expect(component.narrative()).toBeNull();
    });

    it('fetches for the selected project and keeps what came back', () => {
      component.selectedProject.set(mockProject);

      component.onNarrativeRequested();

      expect(projectService.getProjectSummary).toHaveBeenCalledWith(
        mockProject.id
      );
      expect(component.narrative()?.model).toBe('test-model');
      expect(component.narrativeLoading()).toBe(false);
    });

    it('says so when the read fails, and keeps the page up', () => {
      projectService.getProjectSummary.mockReturnValue(
        throwError(() => new Error('gateway down'))
      );
      component.selectedProject.set(mockProject);

      component.onNarrativeRequested();

      expect(component.narrative()?.summary).toBeNull();
      expect(component.narrative()?.unavailable).toBeTruthy();
      expect(component.narrativeLoading()).toBe(false);
    });

    it('does not ask twice while one read is in flight', () => {
      projectService.getProjectSummary.mockReturnValue(NEVER);
      component.selectedProject.set(mockProject);

      component.onNarrativeRequested();
      component.onNarrativeRequested();

      expect(projectService.getProjectSummary).toHaveBeenCalledTimes(1);
    });

    it('drops the read when a different project is selected', () => {
      // Otherwise it sits under the new project's name reading as though it
      // were about that one, which is worse than showing nothing.
      component.selectedProject.set(mockProject);
      component.onNarrativeRequested();
      expect(component.narrative()).not.toBeNull();

      (
        component as never as { chooseProject: (p: unknown) => void }
      ).chooseProject({ ...mockProject, id: 'a-different-project' });

      expect(component.narrative()).toBeNull();
    });
  });
});
