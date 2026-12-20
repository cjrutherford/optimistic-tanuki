import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AssistantContextService } from '@optimistic-tanuki/project-ui';

import { AssistantService } from './assistant.service';
import { ProjectService } from '../project/project.service';

/**
 * One thread per persona, and why it is not one thread with a changing name.
 *
 * The whole thread is replayed to the model on every turn. A single thread
 * carried through a switch would feed each persona words another persona said,
 * and would show one name above turns somebody else produced. Both are
 * invisible in a screenshot and obvious the moment somebody switches back.
 */
describe('AssistantService', () => {
  let service: AssistantService;
  const project = signal<{ id: string; name: string } | null>(null);
  let projects: {
    instructAssistantStreaming: jest.Mock;
    reviewAiChange: jest.Mock;
  };

  /** The last call's arguments, so a test can answer it when it chooses. */
  function lastCall() {
    const calls = projects.instructAssistantStreaming.mock.calls;
    return calls[calls.length - 1];
  }

  /** Completes the run in flight with a plain answer. */
  function answer(said: string, spokenBy?: { id: string; name: string }) {
    const [, , , onEvent] = lastCall();
    onEvent({
      type: 'done',
      result: {
        said,
        used: [],
        awaitingApproval: false,
        model: 'qwen3:8b',
        ...(spokenBy ? { spokenBy: { ...spokenBy, blurb: '' } } : {}),
      },
    });
  }

  beforeEach(() => {
    localStorage.clear();
    project.set(null);
    projects = {
      instructAssistantStreaming: jest.fn().mockResolvedValue(undefined),
      reviewAiChange: jest
        .fn()
        .mockReturnValue(of({ id: 'change-1', applied: true })),
    };

    TestBed.configureTestingModule({
      providers: [
        AssistantService,
        { provide: ProjectService, useValue: projects },
        {
          provide: AssistantContextService,
          useValue: { project },
        },
      ],
    });
    service = TestBed.inject(AssistantService);
  });

  /** A service built from scratch, so what it remembers is what is on disk. */
  function freshService(): AssistantService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AssistantService,
        { provide: ProjectService, useValue: projects },
        { provide: AssistantContextService, useValue: { project: () => null } },
      ],
    });
    return TestBed.inject(AssistantService);
  }

  it('keeps project histories separate and ignores answers from a previous session', () => {
    project.set({ id: 'one', name: 'One' });
    service.ask('First project');
    answer('First answer');
    project.set({ id: 'two', name: 'Two' });
    expect(service.turns()).toEqual([]);
    service.ask('Second project');
    expect(lastCall()[2]).toEqual([]);
    service.resetSession();
    answer('Previous session answer');
    expect(service.turns()).toEqual([]);
  });

  it('grounds coaching in the selected task and labels known IDs in visible replies', () => {
    project.set({ id: 'project-1', name: 'Garden grant' });
    const id = '24cf7145-99bd-4d42-add5-9fba1d007421';
    service.startCoaching(
      {
        id,
        title: 'Draft the grant opening',
      },
      [{ id, name: 'Draft the grant opening' }]
    );

    expect(lastCall()[5]).toBe(id);
    expect(service.turns()[0].text).toContain('Draft the grant opening');
    expect(service.turns()[0].text).not.toContain('Wait for site permission.');
    const onEvent = lastCall()[3];
    onEvent({ type: 'text', chunk: id.slice(0, 17) });
    onEvent({ type: 'text', chunk: id.slice(17) });
    expect(service.partial()).toBe('Draft the grant opening');
    answer(`Start ${id} in project-1.`);
    expect(service.turns().at(-1)?.text).toBe(
      'Start Draft the grant opening in Garden grant.'
    );
  });

  it('carries the chosen persona on every question', () => {
    service.speakTo({ id: 'p1', name: 'Patricia P. Project' });

    service.ask('how many tasks');

    expect(lastCall()[4]).toBe('p1');
  });

  it('lets the orchestrator choose when nobody has been picked', () => {
    service.ask('how many tasks');

    expect(lastCall()[4]).toBeNull();
  });

  describe('the answer as it is written', () => {
    /** Pushes one piece of the reply into the run in flight. */
    function chunk(text: string) {
      const [, , , onEvent] = lastCall();
      onEvent({ type: 'text', chunk: text });
    }

    it('grows as the pieces arrive', () => {
      service.ask('how many');

      chunk('There are ');
      chunk('12 tasks.');

      expect(service.partial()).toBe('There are 12 tasks.');
    });

    it('gives way to the turn that actually arrived', () => {
      // The two are usually the same text, and are not when composing failed
      // and the agent own words were used instead.
      service.ask('how many');
      chunk('There are ');
      answer('Something else entirely.');

      expect(service.partial()).toBe('');
      expect(service.turns()[1].text).toBe('Something else entirely.');
    });

    it('clears a failed stream and accepts another question in the same project', async () => {
      projects.instructAssistantStreaming.mockRejectedValueOnce(
        new Error('unreachable')
      );

      project.set({ id: 'one', name: 'One' });
      service.ask('how many');
      chunk('unfinished');
      await Promise.resolve();
      await Promise.resolve();

      expect(service.partial()).toBe('');
      expect(service.working()).toBe(false);
      expect(service.turns()[1].failed).toBe(true);

      service.ask('try again');
      answer('Three');
      expect(projects.instructAssistantStreaming).toHaveBeenCalledTimes(2);
      expect(service.turns()[3].text).toBe('Three');
      expect(service.working()).toBe(false);
    });

    it('starts each question from nothing', () => {
      service.ask('first');
      chunk('half an answer');
      answer('first answer');

      service.ask('second');

      expect(service.partial()).toBe('');
    });
  });

  describe('a thread each', () => {
    it('keeps a persona thread intact across a switch and back', () => {
      service.speakTo({ id: 'p1', name: 'Patricia' });
      service.ask('first question');
      answer('first answer');

      service.speakTo({ id: 'p2', name: 'Percy' });
      expect(service.turns()).toEqual([]);

      service.speakTo({ id: 'p1', name: 'Patricia' });
      expect(service.turns().map((t) => t.text)).toEqual([
        'first question',
        'first answer',
      ]);
    });

    it('never replays one persona thread to another', () => {
      // The history argument is what the model is given as the conversation
      // so far. Anything of Patricia's appearing here would be Percy reading
      // words he did not say.
      service.speakTo({ id: 'p1', name: 'Patricia' });
      service.ask('ask patricia');
      answer('patricia answered');

      service.speakTo({ id: 'p2', name: 'Percy' });
      service.ask('ask percy');

      expect(lastCall()[2]).toEqual([]);
    });

    it('starting over clears one thread and leaves the others', () => {
      service.speakTo({ id: 'p1', name: 'Patricia' });
      service.ask('to patricia');
      answer('patricia answered');
      service.speakTo({ id: 'p2', name: 'Percy' });
      service.ask('to percy');
      answer('percy answered');

      service.clear();

      expect(service.turns()).toEqual([]);
      service.speakTo({ id: 'p1', name: 'Patricia' });
      expect(service.turns()).toHaveLength(2);
    });

    it('answers into the thread it was asked in, not the one now open', () => {
      // A switch during a run is refused, but a run can still finish after
      // one, and the answer belongs to whoever was asked.
      service.speakTo({ id: 'p1', name: 'Patricia' });
      service.ask('to patricia');
      answer('patricia answered');
      service.speakTo({ id: 'p2', name: 'Percy' });

      expect(service.turns()).toEqual([]);
    });
  });

  /**
   * Answering a proposal where it was made.
   *
   * The approval panel lives on the projects page and the assistant floats on
   * every page, so it could tell somebody that something was waiting for them
   * somewhere they were not.
   */
  describe('deciding in the conversation', () => {
    it('uses the same route the projects page uses', () => {
      // One approval path, rather than two that can disagree about what
      // approving means.
      service.decide('change-1', true);

      expect(projects.reviewAiChange).toHaveBeenCalledWith({
        id: 'change-1',
        status: 'APPROVED',
      });
    });

    it('sends a rejection as a rejection', () => {
      service.decide('change-1', false);

      expect(projects.reviewAiChange).toHaveBeenCalledWith({
        id: 'change-1',
        status: 'REJECTED',
      });
    });

    it('says what happened rather than quietly dropping the buttons', () => {
      // A proposal that vanishes is indistinguishable from one that was never
      // there.
      service.speakTo({ id: 'p1', name: 'Patricia' });

      service.decide('change-1', true);

      expect(service.turns()[0].text).toMatch(/Approved/);
    });

    it('says so when the decision could not be recorded', () => {
      projects.reviewAiChange.mockReturnValue(
        throwError(() => new Error('nope'))
      );

      service.decide('change-1', true);

      expect(service.turns()[0].failed).toBe(true);
      expect(service.turns()[0].text).toMatch(/Nothing has changed/);
    });

    it('tells a page that its board is now out of date', () => {
      service.decide('change-1', true);

      expect(service.decided()).toEqual({ id: 'change-1', approved: true });
    });
  });

  describe('who is speaking', () => {
    it('adopts whoever the orchestrator answered as', () => {
      // Otherwise the next question is answered by whatever the default
      // happens to be at the time, and the panel can never name anybody.
      service.ask('how many tasks');
      answer('twelve', { id: 'p1', name: 'Patricia P. Project' });

      expect(service.persona()).toEqual({
        id: 'p1',
        name: 'Patricia P. Project',
      });
    });

    it('carries the opening thread over to whoever answered it', () => {
      service.ask('how many tasks');
      answer('twelve', { id: 'p1', name: 'Patricia P. Project' });

      expect(service.turns().map((t) => t.text)).toEqual([
        'how many tasks',
        'twelve',
      ]);
    });

    it('refuses to switch while an answer is still in flight', () => {
      service.speakTo({ id: 'p1', name: 'Patricia' });
      service.ask('to patricia');

      service.speakTo({ id: 'p2', name: 'Percy' });

      expect(service.persona()?.id).toBe('p1');
    });

    it('does not persist an unscoped choice', () => {
      service.speakTo({ id: 'p2', name: 'Percy' });

      // A genuinely new service, because injecting again returns the same one
      // and would prove nothing about what is remembered.
      expect(freshService().persona()).toBeNull();
    });

    it('opens as nobody when nothing was ever chosen', () => {
      expect(freshService().persona()).toBeNull();
    });

    it('opens as nobody rather than throwing on unreadable storage', () => {
      // This app renders on the server too, where there is no localStorage.
      localStorage.setItem('forgeofwill.assistant.persona', 'not json');

      expect(freshService().persona()).toBeNull();
    });
  });
  describe('main coach and specialists', () => {
    const coach = {
      id: 'coach',
      name: 'Patricia',
      description: 'Small steps together',
    };
    const specialist = {
      id: 'specialist',
      name: 'Percy',
      description: 'Risk review',
    };

    it('shares only an explicit handoff and returns findings to the coach', () => {
      service.chooseCoach(coach);
      service.ask('Private coaching detail');
      answer('Private coach answer');
      service.consultSpecialist(specialist, 'Review the watering risk');
      expect(service.mainCoach()).toEqual(coach);
      expect(service.persona()?.id).toBe('specialist');
      expect(lastCall()[1]).toContain('Review the watering risk');
      expect(lastCall()[2]).toEqual([]);
      expect(lastCall()[1]).not.toContain('Private coaching detail');
      answer('Keep a watering can beside the containers');
      service.returnToCoach('Keep a watering can beside the containers');
      expect(service.persona()?.id).toBe('coach');
      expect(service.turns().at(-1)?.text).toContain('Percy');
      expect(service.turns().at(-1)?.text).toContain('watering can');
      expect(service.turns()[0].text).toBe('Private coaching detail');
    });

    it('refuses a handoff without a coach, a brief, or while working', () => {
      service.consultSpecialist(specialist, 'Brief');
      expect(projects.instructAssistantStreaming).not.toHaveBeenCalled();
      service.chooseCoach(coach);
      service.consultSpecialist(specialist, ' ');
      expect(service.persona()?.id).toBe('coach');
      service.ask('Working');
      service.chooseCoach(specialist);
      service.consultSpecialist(specialist, 'Brief');
      service.returnToCoach('Premature finding');
      expect(service.persona()?.id).toBe('coach');
      expect(service.mainCoach()?.id).toBe('coach');
    });

    it('persists only opted-in, profile-scoped history and can forget it', () => {
      service.setIdentity('alex');
      service.chooseCoach(coach);
      service.ask('One small step');
      answer('Open the supply list');
      expect(localStorage.getItem('forgeofwill.coaching.alex')).toBeNull();
      service.setRemembering(true);
      service.setIdentity('sam');
      expect(service.turns()).toEqual([]);
      expect(service.mainCoach()).toBeNull();
      service.setIdentity('alex');
      expect(service.mainCoach()?.id).toBe('coach');
      expect(service.turns().at(-1)?.text).toBe('Open the supply list');
      service.setRemembering(false);
      expect(localStorage.getItem('forgeofwill.coaching.alex')).toBeNull();
      service.resetSession();
      expect(service.turns()).toEqual([]);
      expect(service.mainCoach()).toBeNull();
    });

    it('isolates specialist findings between projects', () => {
      service.chooseCoach(coach);
      project.set({ id: 'one', name: 'One' });
      service.consultSpecialist(specialist, 'Project one risk');
      answer('Project one finding');
      project.set({ id: 'two', name: 'Two' });
      expect(service.latestFinding()).toBe('');
      service.returnToCoach();
      expect(service.turns()).toEqual([]);
    });
  });
});
