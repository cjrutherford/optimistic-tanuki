import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  ProfileCommands,
  ProjectCommands,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import { firstValueFrom, timeout } from 'rxjs';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ProjectSuccessorRequiredError extends Error {
  constructor(readonly projectTitles: string[]) {
    super('PROJECT_SUCCESSOR_REQUIRED');
  }
}

@Injectable()
export class AccountDeletionProjectPreflightService {
  constructor(
    @Inject(ServiceTokens.PROFILE_SERVICE)
    private readonly profiles: ClientProxy,
    @Inject(ServiceTokens.PROJECT_PLANNING_SERVICE)
    private readonly projects: ClientProxy
  ) {}

  async assertReady(accountId: string): Promise<void> {
    if (!UUID.test(accountId))
      throw new Error('PROJECT_DELETION_ACCOUNT_INVALID');
    const profiles: unknown = await firstValueFrom(
      this.profiles
        .send(
          { cmd: ProfileCommands.GetAll },
          {
            where: { userId: accountId },
            select: { id: true, userId: true },
            take: 1000,
          }
        )
        .pipe(timeout(3000))
    );
    if (
      !Array.isArray(profiles) ||
      profiles.length >= 1000 ||
      profiles.some(
        (profile) =>
          !profile ||
          typeof profile.id !== 'string' ||
          !UUID.test(profile.id) ||
          profile.userId !== accountId
      )
    )
      throw new Error('PROJECT_DELETION_PROFILE_BINDING_INVALID');
    // Include the account UUID for records created by older callers that used it as the owner.
    const profileIds = [
      ...new Set([
        accountId,
        ...profiles.map((profile) => profile.id.toLowerCase()),
      ]),
    ];
    const projects: unknown = await firstValueFrom(
      this.projects
        .send({ cmd: ProjectCommands.CHECK_ACCOUNT_DELETION }, { profileIds })
        .pipe(timeout(3000))
    );
    if (
      !Array.isArray(projects) ||
      projects.length > 25 ||
      projects.some(
        (project) =>
          !project ||
          typeof project.id !== 'string' ||
          !UUID.test(project.id) ||
          typeof project.name !== 'string' ||
          !project.name.trim() ||
          project.name.length > 5000
      )
    )
      throw new Error('PROJECT_DELETION_CHECK_INVALID');
    if (projects.length)
      throw new ProjectSuccessorRequiredError(
        projects.map((project) => project.name)
      );
  }
}
