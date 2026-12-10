import { of, throwError } from 'rxjs';
import { ProjectCommands } from '@optimistic-tanuki/constants';
import {
  AccountDeletionProjectPreflightService,
  ProjectSuccessorRequiredError,
} from './account-deletion-project-preflight.service';

const account = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const profile = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const project = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('Account deletion project preflight', () => {
  function fixture() {
    const profiles = {
      send: jest.fn(() => of([{ id: profile, userId: account }])),
    };
    const projects = { send: jest.fn(() => of([] as unknown[])) };
    return {
      profiles,
      projects,
      service: new AccountDeletionProjectPreflightService(
        profiles as never,
        projects as never
      ),
    };
  }

  it('checks profiles across every app plus legacy account ownership', async () => {
    const { service, projects } = fixture();
    await service.assertReady(account);
    expect(projects.send).toHaveBeenCalledWith(
      { cmd: ProjectCommands.CHECK_ACCOUNT_DELETION },
      { profileIds: [account, profile] }
    );
  });

  it('requires a successor and identifies projects by title', async () => {
    const { service, projects } = fixture();
    projects.send.mockReturnValue(
      of([{ id: project, name: 'Community garden' }])
    );
    await expect(service.assertReady(account)).rejects.toMatchObject({
      message: 'PROJECT_SUCCESSOR_REQUIRED',
      projectTitles: ['Community garden'],
    });
    await expect(service.assertReady(account)).rejects.toBeInstanceOf(
      ProjectSuccessorRequiredError
    );
  });

  it('fails closed if profile ownership cannot be established', async () => {
    const { service, profiles, projects } = fixture();
    profiles.send.mockReturnValue(of([{ id: profile, userId: project }]));
    await expect(service.assertReady(account)).rejects.toThrow(
      'PROFILE_BINDING_INVALID'
    );
    expect(projects.send).not.toHaveBeenCalled();
  });

  it('fails closed if the project service is unavailable', async () => {
    const { service, projects } = fixture();
    projects.send.mockReturnValue(throwError(() => new Error('Offline')));
    await expect(service.assertReady(account)).rejects.toThrow('Offline');
  });

  it('rejects an unverifiable project response', async () => {
    const { service, projects } = fixture();
    projects.send.mockReturnValue(of([{ name: 'Missing identity' }]));
    await expect(service.assertReady(account)).rejects.toThrow('CHECK_INVALID');
  });
});
