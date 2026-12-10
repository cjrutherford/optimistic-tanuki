/**
 * These owner-service fixtures do not provision project ownership RPCs.
 * Command-aware stubs supply an empty external ownership lookup to the real
 * preflight. Profile rows inside individual owner fixtures remain covered by
 * those suites; project successor enforcement and profile lookup integration
 * are outside this helper and covered by dedicated preflight/browser tests.
 */
import { ClientProxy } from '@nestjs/microservices';
import { ProfileCommands, ProjectCommands } from '@optimistic-tanuki/constants';
import { of } from 'rxjs';
import { DataSource } from 'typeorm';
import { AccountDeletionAuthorityService } from '../../../authentication/src/account-deletion/account-deletion-authority.service';
import { AccountDeletionOperationEntity } from '../../../authentication/src/account-deletion/account-deletion-operation.entity';
import { AccountDeletionProjectPreflightService } from '../../../authentication/src/account-deletion/account-deletion-project-preflight.service';

function isolatedEmptyClient(
  command: string,
  response: unknown[]
): ClientProxy {
  return {
    send: (pattern: { cmd?: string }) => {
      if (pattern?.cmd !== command)
        throw new Error(`UNEXPECTED_ISOLATED_FIXTURE_COMMAND:${pattern?.cmd}`);
      return of(response);
    },
  } as unknown as ClientProxy;
}

export function createIsolatedAccountDeletionAuthority(authDb: DataSource) {
  const preflight = new AccountDeletionProjectPreflightService(
    isolatedEmptyClient(ProfileCommands.GetAll, []),
    isolatedEmptyClient(ProjectCommands.CHECK_ACCOUNT_DELETION, [])
  );
  return new AccountDeletionAuthorityService(
    authDb.getRepository(AccountDeletionOperationEntity),
    authDb,
    preflight
  );
}
