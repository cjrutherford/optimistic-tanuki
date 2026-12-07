import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { STATOCYST_APP_SCOPE } from '@optimistic-tanuki/constants';

/**
 * PermissionsGuard only requires that the app scope header names a real scope;
 * it does not pin it. Statocyst routes are meaningful only inside the
 * `statocyst` scope, so a request carrying another scope is refused rather
 * than being checked against that scope's permissions.
 */
@Injectable()
export class StatocystScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (request.headers['x-ot-appscope'] !== STATOCYST_APP_SCOPE) {
      throw new ForbiddenException(
        `x-ot-appscope must be ${STATOCYST_APP_SCOPE}`
      );
    }
    return true;
  }
}
